using System.Globalization;
using BishreltHelpdesk.API.Authorization;
using BishreltHelpdesk.API.Services;
using BishreltHelpdesk.Application.DTOs.Common;
using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Interfaces;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Controllers;

/// <summary>
/// Серверийн өрөөний хяналт (агааржуулагч). Зөвхөн удирдлагад.
/// </summary>
[ApiController]
[Route("api/monitoring")]
[Authorize(Policy = Policies.AdminOrAbove)]
public class MonitoringController : ControllerBase
{
    /// <summary>Мэдэгдэл унтраах дээд хугацаа (30 хоног)</summary>
    private const int MaxMuteHours = 24 * 30;

    private readonly IAcStatusStore _store;
    private readonly IAcReader _reader;
    private readonly AppDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IRealtimeNotifier _realtime;
    private readonly IConfiguration _config;
    private readonly IAcReportService _reports;
    private readonly AcPollTrigger? _pollTrigger;

    public MonitoringController(
        IAcStatusStore store,
        IAcReader reader,
        AppDbContext db,
        ICurrentUserService currentUser,
        IRealtimeNotifier realtime,
        IConfiguration config,
        IAcReportService reports,
        AcPollTrigger? pollTrigger = null)
    {
        _store = store;
        _reader = reader;
        _db = db;
        _currentUser = currentUser;
        _realtime = realtime;
        _config = config;
        _reports = reports;
        _pollTrigger = pollTrigger;
    }

    // ── Температур/чийгшлийн тайлан ─────────────────────────────────

    /// <summary>
    /// Сонгосон хугацааны температур/чийгшлийн тайлан (график, доод/дундаж/дээд,
    /// өдөр тутмын нэгтгэл). from/to — орон нутгийн өдөр (yyyy-MM-dd); хоосон бол
    /// сүүлийн 7 хоног.
    /// </summary>
    [HttpGet("ac-report")]
    public async Task<IActionResult> GetAcReport(
        [FromQuery] string? from, [FromQuery] string? to, CancellationToken ct)
    {
        if (!TryParseDate(from, out var fromDate) || !TryParseDate(to, out var toDate))
            return BadRequest(ApiResponse<object>.Fail("Огноо буруу байна (yyyy-MM-dd)"));

        var report = await _reports.GetReportAsync(fromDate, toDate, _store.Current.Thresholds, ct);
        return Ok(ApiResponse<AcReportResponse>.Ok(report));
    }

    /// <summary>Тайланг Excel файлаар (Тойм / Өдрөөр / Цагаар хуудастай) татна</summary>
    [HttpGet("ac-report/export")]
    public async Task<IActionResult> ExportAcReport(
        [FromQuery] string? from, [FromQuery] string? to, CancellationToken ct)
    {
        if (!TryParseDate(from, out var fromDate) || !TryParseDate(to, out var toDate))
            return BadRequest(ApiResponse<object>.Fail("Огноо буруу байна (yyyy-MM-dd)"));

        var bytes = await _reports.ExportExcelAsync(fromDate, toDate, _store.Current.Thresholds, ct);
        var fileName = $"Серверийн_өрөө_{DateTime.UtcNow:yyyyMMdd_HHmmss}.xlsx";

        return File(
            bytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            fileName);
    }

    /// <summary>Хоосон утга зөвшөөрөгдөнө (date = null); буруу хэлбэр бол false</summary>
    private static bool TryParseDate(string? value, out DateOnly? date)
    {
        date = null;
        if (string.IsNullOrWhiteSpace(value)) return true;

        if (!DateOnly.TryParseExact(
                value.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            return false;

        date = parsed;
        return true;
    }

    /// <summary>
    /// Температур/чийгшлийн хязгаарыг гараар тохируулна (appsettings-ийг давна).
    /// Хадгалмагц мониторинг шууд дахин уншиж, төлөв/сэрэмжлэл шинэ хязгаараар тооцогдоно.
    /// </summary>
    [HttpPut("ac-thresholds")]
    [Authorize(Policy = Policies.SuperAdminOnly)]
    public async Task<IActionResult> UpdateAcThresholds(
        [FromBody] UpdateAcThresholdsRequest request, CancellationToken ct)
    {
        var error = AcThresholdsConfig.Validate(
            request.TempMin, request.TempMax, request.HumidityMin, request.HumidityMax);
        if (error != null)
            return BadRequest(ApiResponse<object>.Fail(error));

        var now = DateTime.UtcNow;
        var custom = new AcThresholdsOverride
        {
            TempMin = Math.Round(request.TempMin!.Value, 1),
            TempMax = Math.Round(request.TempMax!.Value, 1),
            HumidityMin = Math.Round(request.HumidityMin!.Value, 1),
            HumidityMax = Math.Round(request.HumidityMax!.Value, 1),
            By = await CurrentUserNameAsync(ct),
            At = now,
        };

        await AcThresholdsConfig.WriteAsync(_db, custom, ct);
        var status = await PublishThresholdsAsync(custom);

        return Ok(ApiResponse<AcStatusResponse>.Ok(status, "Хязгаар хадгалагдлаа"));
    }

    /// <summary>Гараар тохируулсан хязгаарыг арилгаж appsettings-ийн анхдагч руу буцаана</summary>
    [HttpDelete("ac-thresholds")]
    [Authorize(Policy = Policies.SuperAdminOnly)]
    public async Task<IActionResult> ResetAcThresholds(CancellationToken ct)
    {
        await AcThresholdsConfig.WriteAsync(_db, null, ct);
        var status = await PublishThresholdsAsync(null);

        return Ok(ApiResponse<AcStatusResponse>.Ok(status, "Хязгаар анхдагч утга руу буцлаа"));
    }

    /// <summary>
    /// Шинэ хязгаарыг store-д тусгаж бүх клиентэд push хийгээд мониторингийг шууд
    /// дахин уншуулна (төлөв, асуудлууд шинэ хязгаараар тэр дор тооцогдоно).
    /// </summary>
    private async Task<AcStatusResponse> PublishThresholdsAsync(AcThresholdsOverride? custom)
    {
        var status = _store.Current.ShallowCopy();
        AcThresholdsConfig.Apply(status, custom, AcThresholdsConfig.FromConfiguration(_config));
        _store.Set(status);
        await _realtime.AcStatusChangedAsync();
        _pollTrigger?.Request();
        return status;
    }

    /// <summary>Агааржуулагчийн одоогийн төлөв (background service-ийн сүүлийн уншилт)</summary>
    [HttpGet("ac-status")]
    public IActionResult GetAcStatus()
    {
        var current = _store.Current;

        // Унтраалтын хугацаа polls-ын хооронд дууссан бол шууд "асаалттай" гэж харуулна
        if (current.AlertsMuted && current.AlertsMutedUntil is DateTime until
            && until <= DateTime.UtcNow)
        {
            current = current.ShallowCopy();
            AcAlertMuteConfig.Apply(current, null, DateTime.UtcNow);
        }

        return Ok(ApiResponse<AcStatusResponse>.Ok(current));
    }

    /// <summary>
    /// Агааржуулагчийн мэдэгдлийг (бүх админд) түр унтраана. Hours хоосон бол
    /// гараар асаах хүртэл. Хяналт, UI хэвээр ажиллана — зөвхөн мэдэгдэл явахгүй.
    /// </summary>
    [HttpPost("ac-alerts/mute")]
    [Authorize(Policy = Policies.SuperAdminOnly)]
    public async Task<IActionResult> MuteAcAlerts(
        [FromBody] MuteAcAlertsRequest request, CancellationToken ct)
    {
        if (request.Hours is int h && (h < 1 || h > MaxMuteHours))
            return BadRequest(ApiResponse<object>.Fail(
                $"Хугацаа 1-{MaxMuteHours} цагийн хооронд байх ёстой"));

        var now = DateTime.UtcNow;
        var by = await CurrentUserNameAsync(ct);
        var mute = new AcAlertMute
        {
            Until = request.Hours is int hours ? now.AddHours(hours) : null,
            By = by,
            At = now,
        };

        await AcAlertMuteConfig.WriteAsync(_db, mute, ct);
        var status = await PublishMuteAsync(mute, now);

        return Ok(ApiResponse<AcStatusResponse>.Ok(status, "Агааржуулагчийн мэдэгдэл унтарлаа"));
    }

    /// <summary>Агааржуулагчийн мэдэгдлийг дахин асаана</summary>
    [HttpDelete("ac-alerts/mute")]
    [Authorize(Policy = Policies.SuperAdminOnly)]
    public async Task<IActionResult> UnmuteAcAlerts(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        await AcAlertMuteConfig.WriteAsync(_db, null, ct);
        var status = await PublishMuteAsync(null, now);

        return Ok(ApiResponse<AcStatusResponse>.Ok(status, "Агааржуулагчийн мэдэгдэл асаалттай боллоо"));
    }

    private async Task<string?> CurrentUserNameAsync(CancellationToken ct)
    {
        string? name = null;
        if (_currentUser.UserId is Guid id)
            name = await _db.Users.AsNoTracking()
                .Where(u => u.Id == id)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync(ct);

        name = string.IsNullOrWhiteSpace(name) ? _currentUser.Email : name;
        // app_configs.Value нь 500 тэмдэгтээр хязгаарлагдсан
        return name is { Length: > 100 } ? name[..100] : name;
    }

    /// <summary>
    /// UI шууд шинэчлэгдэхийн тулд store-д тусгаж, бүх клиентэд push хийнэ
    /// (background service дараагийн уншилтаар мөн өөрөө уншина).
    /// </summary>
    private async Task<AcStatusResponse> PublishMuteAsync(AcAlertMute? mute, DateTime now)
    {
        var status = _store.Current.ShallowCopy();
        AcAlertMuteConfig.Apply(status, mute, now);
        _store.Set(status);
        await _realtime.AcStatusChangedAsync();
        return status;
    }

    /// <summary>
    /// Шууд дахин унших (хүлээхгүйгээр шалгах). Оношилгоонд зориулав —
    /// gateway-г дарамтлахгүйн тулд UI автоматаар дуудахгүй.
    /// </summary>
    [HttpPost("ac-status/refresh")]
    [Authorize(Policy = Policies.SuperAdminOnly)]
    public async Task<IActionResult> RefreshAcStatus(CancellationToken ct)
    {
        if (!_reader.IsConfigured)
            return Ok(ApiResponse<object>.Ok(null, "Мониторинг тохируулаагүй байна"));

        try
        {
            var reading = await _reader.ReadAsync(ct);
            var sensorFault = reading.TemperatureFault != null || reading.HumidityFault != null;
            return Ok(ApiResponse<object>.Ok(new
            {
                temperatureC = RoundOrNull(reading.TemperatureC),
                humidityPercent = RoundOrNull(reading.HumidityPercent),
                temperatureFault = reading.TemperatureFault,
                humidityFault = reading.HumidityFault,
                registers = reading.Registers,
            }, sensorFault ? "Уншлаа, гэхдээ мэдрэгч алдаа заалаа" : "Амжилттай уншлаа"));
        }
        catch (Exception ex)
        {
            return Ok(ApiResponse<object>.Fail($"Уншиж чадсангүй: {ex.Message}"));
        }
    }

    private static double? RoundOrNull(double? value) =>
        value is double v ? Math.Round(v, 1) : null;
}
