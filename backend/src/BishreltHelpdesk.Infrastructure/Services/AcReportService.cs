using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Exceptions;
using BishreltHelpdesk.Infrastructure.Data;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>SQL-ээр нэгтгэсэн нэг хугацааны хэсэг (EF-ийн SqlQuery-д зориулсан мөр)</summary>
public class AcReadingBucketRow
{
    public DateTime Time { get; set; }
    public int Samples { get; set; }
    public double? TempMin { get; set; }
    public double? TempAvg { get; set; }
    public double? TempMax { get; set; }
    public double? HumidityMin { get; set; }
    public double? HumidityAvg { get; set; }
    public double? HumidityMax { get; set; }
    public int OkSamples { get; set; }
    public int AlertSamples { get; set; }
    public int SensorFaultSamples { get; set; }
    public int OfflineSamples { get; set; }
    public DateTime? FirstReadAt { get; set; }
    public DateTime? LastReadAt { get; set; }
}

/// <summary>
/// Серверийн өрөөний температур/чийгшлийн тайлан. Түүхийг (ac_readings)
/// PostgreSQL талд хугацааны хэсгүүдээр нэгтгэж (date_bin) авна — жилийн
/// хэдэн зуун мянган мөрийг апп руу татахгүй.
/// </summary>
public class AcReportService : IAcReportService
{
    /// <summary>Нэг тайлангийн дээд хугацаа</summary>
    public const int MaxRangeDays = 366;

    /// <summary>Огноо заагаагүй үед харуулах хугацаа</summary>
    public const int DefaultRangeDays = 7;

    private const string DefaultTimeZone = "Asia/Ulaanbaatar";

    private readonly AppDbContext _db;
    private readonly IConfiguration _config;

    public AcReportService(AppDbContext db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    /// <summary>
    /// "Өдөр"-ийг тооцох цагийн бүс (сервер UTC дээр ажиллаж болох тул тодорхой заана).
    /// Олдохгүй бол Улаанбаатарын тогтмол зөрүү (UTC+8) — Монголд зуны цаг хэрэглэдэггүй.
    /// </summary>
    private TimeZoneInfo Zone
    {
        get
        {
            var id = _config["AirConditioner:ReportTimeZone"];
            if (string.IsNullOrWhiteSpace(id)) id = DefaultTimeZone;
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException)
            {
                return TimeZoneInfo.CreateCustomTimeZone(
                    DefaultTimeZone, TimeSpan.FromHours(8), DefaultTimeZone, DefaultTimeZone);
            }
        }
    }

    private sealed record ReportRange(DateOnly From, DateOnly To, DateTime FromUtc, DateTime ToUtc, TimeZoneInfo Zone)
    {
        public int Days => To.DayNumber - From.DayNumber + 1;
    }

    private ReportRange ResolveRange(DateOnly? from, DateOnly? to)
    {
        var zone = Zone;
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone));

        var end = to ?? today;
        var start = from ?? end.AddDays(-(DefaultRangeDays - 1));

        if (start > end)
            throw new BadRequestException("Эхлэх огноо дуусах огнооноос хойш байж болохгүй");
        if (end.DayNumber - start.DayNumber + 1 > MaxRangeDays)
            throw new BadRequestException($"Тайлангийн хугацаа {MaxRangeDays} хоногоос хэтрэхгүй байх ёстой");

        var fromUtc = TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(start.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified), zone);
        var toUtc = TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(end.AddDays(1).ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified), zone);

        return new ReportRange(start, end, fromUtc, toUtc, zone);
    }

    /// <summary>Графикт 300-400 орчим цэг гарахаар нэгтгэх хугацааг сонгоно</summary>
    private static TimeSpan ChartBucket(int days) => days switch
    {
        <= 1 => TimeSpan.FromMinutes(5),
        <= 3 => TimeSpan.FromMinutes(15),
        <= 7 => TimeSpan.FromMinutes(30),
        <= 14 => TimeSpan.FromHours(1),
        <= 31 => TimeSpan.FromHours(2),
        <= 92 => TimeSpan.FromHours(6),
        _ => TimeSpan.FromDays(1),
    };

    /// <summary>
    /// Хугацааны хэсгүүдээр нэгтгэнэ. Хэсгүүд нь орон нутгийн шөнө дундаас
    /// (range.FromUtc) эхэлж тоологдох тул 1 хоногийн хэсэг = орон нутгийн өдөр.
    /// </summary>
    private Task<List<AcReadingBucketRow>> QueryBucketsAsync(ReportRange range, TimeSpan bucket, CancellationToken ct)
    {
        var fromUtc = range.FromUtc;
        var toUtc = range.ToUtc;

        return _db.Database
            .SqlQuery<AcReadingBucketRow>($"""
                SELECT date_bin({bucket}, "ReadAt", {fromUtc}) AS "Time",
                       COUNT(*)::int AS "Samples",
                       MIN("TemperatureC") AS "TempMin",
                       AVG("TemperatureC") AS "TempAvg",
                       MAX("TemperatureC") AS "TempMax",
                       MIN("HumidityPercent") AS "HumidityMin",
                       AVG("HumidityPercent") AS "HumidityAvg",
                       MAX("HumidityPercent") AS "HumidityMax",
                       (COUNT(*) FILTER (WHERE "State" = 'Ok'))::int AS "OkSamples",
                       (COUNT(*) FILTER (WHERE "State" = 'Alert'))::int AS "AlertSamples",
                       (COUNT(*) FILTER (WHERE "State" = 'SensorFault'))::int AS "SensorFaultSamples",
                       (COUNT(*) FILTER (WHERE "State" IN ('Offline', 'NoData')))::int AS "OfflineSamples",
                       MIN("ReadAt") AS "FirstReadAt",
                       MAX("ReadAt") AS "LastReadAt"
                FROM ac_readings
                WHERE "ReadAt" >= {fromUtc} AND "ReadAt" < {toUtc}
                GROUP BY 1
                ORDER BY 1
                """)
            .ToListAsync(ct);
    }

    public async Task<AcReportResponse> GetReportAsync(
        DateOnly? from, DateOnly? to, AcThresholds thresholds, CancellationToken ct = default)
    {
        var range = ResolveRange(from, to);
        var chartBucket = ChartBucket(range.Days);

        var series = await QueryBucketsAsync(range, chartBucket, ct);
        var daily = chartBucket == TimeSpan.FromDays(1)
            ? series
            : await QueryBucketsAsync(range, TimeSpan.FromDays(1), ct);
        var summary = await QuerySummaryAsync(range, ct);

        return new AcReportResponse
        {
            From = range.From.ToString("yyyy-MM-dd"),
            To = range.To.ToString("yyyy-MM-dd"),
            TimeZone = range.Zone.Id,
            BucketMinutes = (int)chartBucket.TotalMinutes,
            Summary = summary,
            Thresholds = thresholds,
            Series = series.Select(r => Fill(new AcReportPoint { Time = r.Time }, r)).ToList(),
            Daily = daily.Select(r => Fill(new AcReportDay { Date = LocalDate(r.Time, range.Zone) }, r)).ToList(),
        };
    }

    /// <summary>Бүх хугацааг нэг хэсэг болгон нэгтгэнэ (нийт доод/дундаж/дээд, төлөвийн тоо)</summary>
    private async Task<AcReportSummary> QuerySummaryAsync(ReportRange range, CancellationToken ct)
    {
        // Хугацаанаас урт хэсэг → бүх мөр нэг хэсэгт орно
        var all = await QueryBucketsAsync(range, TimeSpan.FromDays(MaxRangeDays * 10), ct);
        var row = all.FirstOrDefault();
        if (row == null) return new AcReportSummary();

        var summary = Fill(new AcReportSummary(), row);
        summary.FirstReadAt = row.FirstReadAt;
        summary.LastReadAt = row.LastReadAt;
        return summary;
    }

    private static T Fill<T>(T target, AcReadingBucketRow r) where T : AcReportStats
    {
        target.Samples = r.Samples;
        target.TempMin = Round(r.TempMin);
        target.TempAvg = Round(r.TempAvg);
        target.TempMax = Round(r.TempMax);
        target.HumidityMin = Round(r.HumidityMin);
        target.HumidityAvg = Round(r.HumidityAvg);
        target.HumidityMax = Round(r.HumidityMax);
        target.OkSamples = r.OkSamples;
        target.AlertSamples = r.AlertSamples;
        target.SensorFaultSamples = r.SensorFaultSamples;
        target.OfflineSamples = r.OfflineSamples;
        return target;
    }

    private static double? Round(double? v) => v is double d ? Math.Round(d, 1) : null;

    private static DateTime ToLocal(DateTime utc, TimeZoneInfo zone) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), zone);

    private static string LocalDate(DateTime utc, TimeZoneInfo zone) =>
        ToLocal(utc, zone).ToString("yyyy-MM-dd");

    // ── Excel ───────────────────────────────────────────────────────

    public async Task<byte[]> ExportExcelAsync(
        DateOnly? from, DateOnly? to, AcThresholds thresholds, CancellationToken ct = default)
    {
        var range = ResolveRange(from, to);
        var summary = await QuerySummaryAsync(range, ct);
        var daily = await QueryBucketsAsync(range, TimeSpan.FromDays(1), ct);
        var hourly = await QueryBucketsAsync(range, TimeSpan.FromHours(1), ct);

        using var workbook = new XLWorkbook();

        // ── Тойм ──
        var ws = workbook.Worksheets.Add("Тойм");
        ws.Cell(1, 1).Value = "Серверийн өрөөний температур, чийгшлийн тайлан";
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 14;

        ws.Cell(3, 1).Value = "Хугацаа";
        ws.Cell(3, 2).Value = $"{range.From:yyyy-MM-dd} – {range.To:yyyy-MM-dd}";
        ws.Cell(4, 1).Value = "Цагийн бүс";
        ws.Cell(4, 2).Value = range.Zone.Id;
        ws.Cell(5, 1).Value = "Уншилтын тоо";
        ws.Cell(5, 2).Value = summary.Samples;
        ws.Cell(6, 1).Value = "Эхний уншилт";
        ws.Cell(6, 2).Value = summary.FirstReadAt is DateTime f ? ToLocal(f, range.Zone).ToString("yyyy-MM-dd HH:mm") : "—";
        ws.Cell(7, 1).Value = "Сүүлийн уншилт";
        ws.Cell(7, 2).Value = summary.LastReadAt is DateTime l ? ToLocal(l, range.Zone).ToString("yyyy-MM-dd HH:mm") : "—";
        ws.Range(3, 1, 7, 1).Style.Font.Bold = true;

        WriteHeader(ws, 9, "Үзүүлэлт", "Доод", "Дундаж", "Дээд", "Зөвшөөрөгдөх хязгаар");
        ws.Cell(10, 1).Value = "Температур (°C)";
        SetNumber(ws.Cell(10, 2), summary.TempMin);
        SetNumber(ws.Cell(10, 3), summary.TempAvg);
        SetNumber(ws.Cell(10, 4), summary.TempMax);
        ws.Cell(10, 5).Value = $"{thresholds.TempMin:0.#} – {thresholds.TempMax:0.#}";
        ws.Cell(11, 1).Value = "Чийгшил (%RH)";
        SetNumber(ws.Cell(11, 2), summary.HumidityMin);
        SetNumber(ws.Cell(11, 3), summary.HumidityAvg);
        SetNumber(ws.Cell(11, 4), summary.HumidityMax);
        ws.Cell(11, 5).Value = $"{thresholds.HumidityMin:0.#} – {thresholds.HumidityMax:0.#}";

        WriteHeader(ws, 13, "Төлөв", "Уншилт", "Хувь");
        WriteStateRow(ws, 14, "Хэвийн", summary.OkSamples, summary.Samples);
        WriteStateRow(ws, 15, "Хязгаараас давсан", summary.AlertSamples, summary.Samples);
        WriteStateRow(ws, 16, "Мэдрэгчийн алдаа", summary.SensorFaultSamples, summary.Samples);
        WriteStateRow(ws, 17, "Холбогдоогүй", summary.OfflineSamples, summary.Samples);
        ws.Columns().AdjustToContents();

        // ── Өдрөөр ──
        var wd = workbook.Worksheets.Add("Өдрөөр");
        WriteHeader(wd, 1,
            "Огноо", "Уншилт",
            "Темп. доод (°C)", "Темп. дундаж (°C)", "Темп. дээд (°C)",
            "Чийг. доод (%RH)", "Чийг. дундаж (%RH)", "Чийг. дээд (%RH)",
            "Хэвийн (%)", "Хязгаараас давсан", "Мэдрэгчийн алдаа", "Холбогдоогүй");
        for (var i = 0; i < daily.Count; i++)
        {
            var d = daily[i];
            var r = i + 2;
            wd.Cell(r, 1).Value = LocalDate(d.Time, range.Zone);
            wd.Cell(r, 2).Value = d.Samples;
            SetNumber(wd.Cell(r, 3), d.TempMin);
            SetNumber(wd.Cell(r, 4), d.TempAvg);
            SetNumber(wd.Cell(r, 5), d.TempMax);
            SetNumber(wd.Cell(r, 6), d.HumidityMin);
            SetNumber(wd.Cell(r, 7), d.HumidityAvg);
            SetNumber(wd.Cell(r, 8), d.HumidityMax);
            SetNumber(wd.Cell(r, 9), d.Samples > 0 ? 100.0 * d.OkSamples / d.Samples : null);
            wd.Cell(r, 10).Value = d.AlertSamples;
            wd.Cell(r, 11).Value = d.SensorFaultSamples;
            wd.Cell(r, 12).Value = d.OfflineSamples;
        }
        wd.SheetView.FreezeRows(1);
        wd.Columns().AdjustToContents();

        // ── Цагаар ──
        var wh = workbook.Worksheets.Add("Цагаар");
        WriteHeader(wh, 1,
            "Огноо, цаг", "Уншилт",
            "Темп. доод (°C)", "Темп. дундаж (°C)", "Темп. дээд (°C)",
            "Чийг. доод (%RH)", "Чийг. дундаж (%RH)", "Чийг. дээд (%RH)");
        for (var i = 0; i < hourly.Count; i++)
        {
            var h = hourly[i];
            var r = i + 2;
            wh.Cell(r, 1).Value = ToLocal(h.Time, range.Zone).ToString("yyyy-MM-dd HH:mm");
            wh.Cell(r, 2).Value = h.Samples;
            SetNumber(wh.Cell(r, 3), h.TempMin);
            SetNumber(wh.Cell(r, 4), h.TempAvg);
            SetNumber(wh.Cell(r, 5), h.TempMax);
            SetNumber(wh.Cell(r, 6), h.HumidityMin);
            SetNumber(wh.Cell(r, 7), h.HumidityAvg);
            SetNumber(wh.Cell(r, 8), h.HumidityMax);
        }
        wh.SheetView.FreezeRows(1);
        wh.Columns().AdjustToContents();

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    private static void WriteHeader(IXLWorksheet ws, int row, params string[] headers)
    {
        for (var i = 0; i < headers.Length; i++)
        {
            var cell = ws.Cell(row, i + 1);
            cell.Value = headers[i];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#2D2C70");
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        }
    }

    private static void WriteStateRow(IXLWorksheet ws, int row, string label, int count, int total)
    {
        ws.Cell(row, 1).Value = label;
        ws.Cell(row, 2).Value = count;
        SetNumber(ws.Cell(row, 3), total > 0 ? 100.0 * count / total : null);
    }

    private static void SetNumber(IXLCell cell, double? value)
    {
        if (value is not double v) return;
        cell.Value = Math.Round(v, 1);
        cell.Style.NumberFormat.Format = "0.0";
    }
}
