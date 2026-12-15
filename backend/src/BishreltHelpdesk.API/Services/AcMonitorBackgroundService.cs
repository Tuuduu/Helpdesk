using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Серверийн өрөөний агааржуулагчийг тогтмол уншиж, төлөвийг санах ойд
/// шинэчилж, хязгаараас давсан эсвэл холбогдохгүй болсон үед админуудад
/// систем дотор мэдэгдэж, Teams-ийн групп чат / жагсаалтын имэйл рүү НЭГ удаа
/// зарлана (Тохиргоо → Мэдэгдэл). Уншилт бүрийг түүхэнд (ac_readings) бичнэ —
/// температур/чийгшлийн тайланд зориулав.
///
/// Спам болохоос сэргийлж:
///  - нөхцөл ШИНЭЭР үүсэх үед л мэдэгдэнэ,
///  - үргэлжилсээр байвал cooldown хугацаа өнгөрсний дараа л сануулна,
///  - хэвийн болоход "сэргэлээ" мэдэгдэл нэг удаа явна,
///  - hysteresis-ээр хилийн ойролцоо чичрэхээс сэргийлнэ.
/// </summary>
public class AcMonitorBackgroundService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IAcReader _reader;
    private readonly IAcStatusStore _store;
    private readonly IConfiguration _config;
    private readonly ILogger<AcMonitorBackgroundService> _logger;
    private readonly AcPollTrigger? _trigger;

    /// <summary>Идэвхтэй сэрэмжлэл бүрийг хамгийн сүүлд хэзээ мэдэгдснийг хөтөлнө</summary>
    private readonly Dictionary<AlertKind, DateTime> _notifiedAt = new();

    /// <summary>Хэвийн болсон боловч хараахан "сэргэлээ" гэж зарлаагүй нөхцөлүүд</summary>
    private readonly Dictionary<AlertKind, DateTime> _clearedSince = new();

    private int _consecutiveFailures;

    /// <summary>
    /// Сүүлийн амжилттай уншилтууд мэдрэгчийн алдаатай байсан эсэх (гулсах цонх).
    /// Ганц удаагийн -999-д мэдэгдэхгүй, гэхдээ уншилт бүрт ээлжилж савлах
    /// (сул кабель) алдааг ч илрүүлнэ.
    /// </summary>
    private readonly Queue<bool> _recentFaultReads = new();

    /// <summary>Мэдэгдэл унтраалттай үед дарагдсан төрлүүд (төрөл бүрийг нэг удаа логлох)</summary>
    private readonly HashSet<AlertKind> _mutedLogged = new();

    /// <summary>Сүүлийн realtime push (хугацаа хуучрахаас сэргийлэх heartbeat-д)</summary>
    private DateTime _lastPushAt = DateTime.MinValue;

    /// <summary>Түүхийн хуучин мөрүүдийг сүүлд цэвэрлэсэн хугацаа (өдөрт нэг удаа)</summary>
    private DateTime _lastHistoryCleanupAt = DateTime.MinValue;

    /// <summary>Түүх бичихэд сүүлд алдаа логлосон хугацаа (45 сек тутам давтахгүй)</summary>
    private DateTime _lastHistoryErrorLogAt = DateTime.MinValue;

    private enum AlertKind { Offline, TempHigh, TempLow, HumidityHigh, HumidityLow, SensorFault }

    public AcMonitorBackgroundService(
        IServiceScopeFactory scopeFactory,
        IAcReader reader,
        IAcStatusStore store,
        IConfiguration config,
        ILogger<AcMonitorBackgroundService> logger,
        AcPollTrigger? trigger = null)
    {
        _scopeFactory = scopeFactory;
        _reader = reader;
        _store = store;
        _config = config;
        _logger = logger;
        _trigger = trigger;
    }

    private int PollSeconds =>
        Math.Clamp(_config.GetValue<int?>("AirConditioner:PollSeconds") ?? 45, 10, 3600);

    private int OfflineAfterFailures =>
        Math.Max(1, _config.GetValue<int?>("AirConditioner:OfflineAfterFailures") ?? 3);

    private TimeSpan AlertCooldown =>
        TimeSpan.FromMinutes(
            Math.Max(1, _config.GetValue<int?>("AirConditioner:AlertCooldownMinutes") ?? 30));

    /// <summary>
    /// Мэдрэгчийн алдаа нь хүн очиж засах хүртэл өөрөө арилдаггүй тоног
    /// төхөөрөмжийн асуудал тул 30 минут тутам сануулах нь спам болно.
    /// </summary>
    private TimeSpan SensorFaultCooldown =>
        TimeSpan.FromMinutes(
            Math.Max(1, _config.GetValue<int?>("AirConditioner:SensorFaultCooldownMinutes") ?? 360));

    private TimeSpan CooldownFor(AlertKind kind) =>
        kind == AlertKind.SensorFault ? SensorFaultCooldown : AlertCooldown;

    /// <summary>
    /// Сүүлийн SensorFaultWindowReads уншилтын дор хаяж хэд нь алдаатай байвал
    /// "мэдрэгч алдаатай" гэж мэдэгдэх (хянагч дахин ачаалах зэрэг ганц удаагийн
    /// -999-д мэдэгдэл явуулахгүй). UI-ийн төлөв шууд шинэчлэгдэнэ — зөвхөн мэдэгдэл хойшилно.
    /// </summary>
    private int SensorFaultAfterReads =>
        Math.Max(1, _config.GetValue<int?>("AirConditioner:SensorFaultAfterReads") ?? 2);

    private int SensorFaultWindowReads =>
        Math.Max(SensorFaultAfterReads,
            _config.GetValue<int?>("AirConditioner:SensorFaultWindowReads") ?? SensorFaultAfterReads + 2);

    /// <summary>
    /// "Сэргэлээ" гэж зарлахаас өмнө хэдий хугацаанд тогтвортой хэвийн байх ёстой.
    /// Хилийн ойролцоо савлахад мэдэгдлийн үер үүсэхээс сэргийлнэ.
    /// </summary>
    private TimeSpan RecoveryHold =>
        TimeSpan.FromMinutes(
            Math.Max(0, _config.GetValue<double?>("AirConditioner:RecoveryHoldMinutes") ?? 5));

    /// <summary>
    /// Мэдрэгч "сэргэлээ" гэж зарлахаас өмнөх тогтвортой хугацаа. Сул кабель зэргээр
    /// мэдрэгч савлахад "алдаа/сэргэлээ" мэдэгдэл ээлжлэн спам болохоос сэргийлж урт.
    /// </summary>
    private TimeSpan SensorFaultRecoveryHold =>
        TimeSpan.FromMinutes(
            Math.Max(0, _config.GetValue<double?>("AirConditioner:SensorFaultRecoveryHoldMinutes") ?? 30));

    private TimeSpan RecoveryHoldFor(AlertKind kind) =>
        kind == AlertKind.SensorFault ? SensorFaultRecoveryHold : RecoveryHold;

    /// <summary>Хилийн ойролцоо чичрэхээс сэргийлэх зай</summary>
    private double Hysteresis =>
        _config.GetValue<double?>("AirConditioner:Hysteresis") ?? 0.5;

    /// <summary>Уншилтын түүхийг (ac_readings) хэдэн хоног хадгалах</summary>
    private int HistoryRetentionDays =>
        Math.Max(7, _config.GetValue<int?>("AirConditioner:HistoryRetentionDays") ?? 400);


    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_reader.IsConfigured)
        {
            _logger.LogInformation(
                "Агааржуулагчийн мониторинг унтраалттай (AirConditioner:Host тохируулаагүй)");
            _store.Set(new AcStatusResponse { Configured = false, State = AcState.Unknown });
            return;
        }

        _logger.LogInformation(
            "Агааржуулагчийн мониторинг эхэллээ ({Seconds} сек тутам)", PollSeconds);

        // Апп асаад шууд нэг уншина (UI хоосон харагдахгүйн тулд)
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await PollOnceAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Мониторинг унтарч болохгүй — алдааг залгиад үргэлжлүүлнэ
                _logger.LogError(ex, "Агааржуулагчийн сарвалтын мөчлөгт гэнэтийн алдаа");
            }

            try
            {
                // Дараагийн ээлж хүртэл хүлээнэ — хязгаар өөрчлөгдөх зэрэгт шууд сэрнэ
                var wait = TimeSpan.FromSeconds(PollSeconds);
                if (_trigger != null)
                    await _trigger.WaitAsync(wait, stoppingToken);
                else
                    await Task.Delay(wait, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task PollOnceAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var previous = _store.Current;

        // IRealtimeNotifier / INotificationService / AppDbContext нь scoped тул нэг scope дотор
        using var scope = _scopeFactory.CreateScope();

        // Хязгаар: SuperAdmin гараар тохируулсан бол түүнийг, эс бөгөөс appsettings.
        // Уншиж чадахгүй бол appsettings-ийн анхдагч — хяналт зогсохгүй.
        var defaults = AcThresholdsConfig.FromConfiguration(_config);
        AcThresholdsOverride? customThresholds = null;
        try
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            customThresholds = await AcThresholdsConfig.ReadAsync(db, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Агааржуулагчийн гараар тохируулсан хязгаарыг уншиж чадсангүй — анхдагчийг хэрэглэв");
        }
        var thresholds = customThresholds?.ToThresholds() ?? defaults;

        AcStatusResponse status;
        var conditions = new HashSet<AlertKind>();
        // Утга нь мэдэгдэхгүй болсон тул "хэвээр" гэж үзэж буй сэрэмжлэлүүд —
        // тэдгээрт давтан сануулга ч, "сэргэлээ" мэдэгдэл ч явуулахгүй.
        var stale = new HashSet<AlertKind>();
        var readOk = false;

        try
        {
            var reading = await _reader.ReadAsync(ct);
            _consecutiveFailures = 0;
            readOk = true;

            var issues = new List<string>();

            // Мэдрэгч алдаатай хэмжигдэхүүнийг хязгаартай харьцуулахгүй
            // (-99.9 °C / 6453.7 %RH гэх мэт худал сэрэмжлэлээс сэргийлнэ).
            if (reading.TemperatureC is double temperature)
                EvaluateRange(
                    temperature, thresholds.TempMin, thresholds.TempMax,
                    AlertKind.TempLow, AlertKind.TempHigh,
                    "Температур", "°C", conditions, issues);
            else
                HoldUnknown(conditions, stale, AlertKind.TempLow, AlertKind.TempHigh);

            if (reading.HumidityPercent is double humidity)
                EvaluateRange(
                    humidity, thresholds.HumidityMin, thresholds.HumidityMax,
                    AlertKind.HumidityLow, AlertKind.HumidityHigh,
                    "Чийгшил", "%RH", conditions, issues);
            else
                HoldUnknown(conditions, stale, AlertKind.HumidityLow, AlertKind.HumidityHigh);

            var faults = new[] { reading.TemperatureFault, reading.HumidityFault }
                .OfType<string>()
                .ToList();
            _recentFaultReads.Enqueue(faults.Count > 0);
            while (_recentFaultReads.Count > SensorFaultWindowReads)
                _recentFaultReads.Dequeue();

            if (faults.Count > 0)
            {
                // Ганц удаагийн -999-д мэдэгдэхгүй (debounce). Нэгэнт мэдэгдсэн бол
                // цонх тасарсан ч сэрэмжлэл идэвхтэй хэвээр (сэргэлт зөв ажиллана).
                var faultyInWindow = _recentFaultReads.Count(f => f);
                if (faultyInWindow >= SensorFaultAfterReads
                    || _notifiedAt.ContainsKey(AlertKind.SensorFault))
                    conditions.Add(AlertKind.SensorFault);

                issues.InsertRange(0, faults);
                issues.Insert(faults.Count,
                    "Агааржуулагчийн датчик салсан эсвэл гэмтсэн байж болзошгүй — серверийн өрөөнд шалгана уу");
            }

            // Мэдрэгч алдаатай болох/хэвийн болох үед л лог (45 сек тутам давтахгүй)
            var hadFault = previous.TemperatureFault != null || previous.HumidityFault != null;
            var faultSetChanged =
                (previous.TemperatureFault != null) != (reading.TemperatureFault != null)
                || (previous.HumidityFault != null) != (reading.HumidityFault != null);
            if (faults.Count > 0 && faultSetChanged)
                _logger.LogWarning(
                    "Агааржуулагчийн мэдрэгчийн алдаа: {Faults} (регистрүүд: {Registers})",
                    string.Join("; ", faults), string.Join(", ", reading.Registers));
            else if (faults.Count == 0 && hadFault)
                _logger.LogInformation("Агааржуулагчийн мэдрэгч дахин хэвийн утга өгч эхэллээ");

            // Бодитоор хэмжигдсэн утга хязгаараас гарсан нь мэдрэгчийн алдаанаас
            // илүү яаралтай тул Alert-ийг эхэлж харуулна.
            var measuredOutOfRange = conditions.Any(k =>
                k != AlertKind.SensorFault && !stale.Contains(k));

            status = new AcStatusResponse
            {
                Configured = true,
                State = measuredOutOfRange ? AcState.Alert
                    : faults.Count > 0 ? AcState.SensorFault
                    : AcState.Ok,
                TemperatureC = RoundOrNull(reading.TemperatureC),
                HumidityPercent = RoundOrNull(reading.HumidityPercent),
                TemperatureFault = reading.TemperatureFault,
                HumidityFault = reading.HumidityFault,
                ReadAt = now,
                LastAttemptAt = now,
                ConsecutiveFailures = 0,
                Issues = issues,
                Thresholds = thresholds,
                RawRegisters = reading.Registers,
            };
        }
        catch (Exception ex)
        {
            _consecutiveFailures++;
            var offline = _consecutiveFailures >= OfflineAfterFailures;
            if (offline) conditions.Add(AlertKind.Offline);

            // ЧУХАЛ: уншилт амжилтгүй үед өмнө нь идэвхтэй байсан сэрэмжлэлүүдийг
            // ХЭВЭЭР үлдээнэ. Эс тэгвээс "асуудал арилсан" гэж ойлгогдож, худал
            // "хэвийн боллоо" мэдэгдэл явна (бид юу ч мэдэхгүй болсон учраас).
            foreach (var kind in _notifiedAt.Keys.Where(k => k != AlertKind.Offline))
                conditions.Add(kind);

            status = new AcStatusResponse
            {
                Configured = true,
                State = offline ? AcState.Offline : previous.State,
                // Сүүлийн мэдэгдэж байсан утгыг хадгалж үлдээнэ (UI-д хэрэгтэй)
                TemperatureC = previous.TemperatureC,
                HumidityPercent = previous.HumidityPercent,
                TemperatureFault = previous.TemperatureFault,
                HumidityFault = previous.HumidityFault,
                ReadAt = previous.ReadAt,
                LastAttemptAt = now,
                ConsecutiveFailures = _consecutiveFailures,
                Error = ex.Message,
                Issues = offline
                    ? new List<string> { "Агааржуулагчтай холбогдохгүй байна (унтарсан байж болзошгүй)" }
                    : previous.Issues,
                Thresholds = thresholds,
                RawRegisters = previous.RawRegisters,
            };

            _logger.LogWarning(
                "Агааржуулагч уншилт амжилтгүй ({Count} дахь удаа): {Error}",
                _consecutiveFailures, ex.Message);
        }

        // Хязгаар хаанаас ирснийг (гараар/анхдагч) UI-д харуулна
        AcThresholdsConfig.Apply(status, customThresholds, defaults);

        // SuperAdmin мэдэгдлийг түр унтраасан эсэх (app_configs). Уншиж чадахгүй бол
        // унтраагаагүй гэж үзнэ — хяналтын сэрэмжлэл чимээгүй алга болохоос сэргийлнэ.
        var muted = false;
        try
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var mute = await AcAlertMuteConfig.ReadAsync(db, ct);
            AcAlertMuteConfig.Apply(status, mute, now);
            muted = status.AlertsMuted;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Агааржуулагчийн мэдэгдлийн унтраалтыг уншиж чадсангүй");
        }

        _store.Set(status);

        await LogReadingAsync(status, readOk, now, ct);

        // Push нь мэдэгдлийн боловсруулалтыг зогсоох ёсгүй — тусад нь хамгаална.
        // Утга өөрчлөгдсөн үед л түлхэнэ; гэхдээ UI дээрх "сүүлд уншсан"
        // хугацаа хуучин харагдахгүйн тулд 2 минут тутам дор хаяж нэг удаа.
        var heartbeatDue = now - _lastPushAt >= TimeSpan.FromMinutes(2);
        if (HasChanged(previous, status) || heartbeatDue)
        {
            _lastPushAt = now;
            try
            {
                var realtime = scope.ServiceProvider.GetRequiredService<IRealtimeNotifier>();
                await realtime.AcStatusChangedAsync();
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "A/C төлөвийн realtime push амжилтгүй");
            }
        }

        await ProcessAlertsAsync(scope, conditions, stale, status, now, readOk, muted, ct);
    }

    private static double? RoundOrNull(double? value) =>
        value is double v ? Math.Round(v, 1) : null;

    /// <summary>
    /// Уншилтыг түүхэнд (ac_readings) бичнэ — температур/чийгшлийн тайланд зориулав.
    /// Түүх бичих алдаа хяналт, сэрэмжлэлийг зогсоохгүй. Тусдаа scope хэрэглэнэ:
    /// энд гарсан алдаа мэдэгдлийн DbContext-д "бичигдээгүй мөр" болж үлдэхгүй.
    /// </summary>
    private async Task LogReadingAsync(
        AcStatusResponse status, bool readOk, DateTime now, CancellationToken ct)
    {
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            var state = !readOk
                ? (status.State == AcState.Offline ? AcReadingLog.StateOffline : AcReadingLog.StateNoData)
                : status.State switch
                {
                    AcState.Alert => AcReadingLog.StateAlert,
                    AcState.SensorFault => AcReadingLog.StateSensorFault,
                    _ => AcReadingLog.StateOk,
                };

            db.AcReadings.Add(new AcReadingLog
            {
                ReadAt = now,
                // Уншилт амжилтгүй үед status нь ӨМНӨХ утгыг агуулдаг — түүхэнд бичихгүй
                TemperatureC = readOk ? status.TemperatureC : null,
                HumidityPercent = readOk ? status.HumidityPercent : null,
                State = state,
            });
            await db.SaveChangesAsync(ct);

            if (now - _lastHistoryCleanupAt >= TimeSpan.FromHours(24))
            {
                _lastHistoryCleanupAt = now;
                var cutoff = now.AddDays(-HistoryRetentionDays);
                var deleted = await db.AcReadings.Where(r => r.ReadAt < cutoff).ExecuteDeleteAsync(ct);
                if (deleted > 0)
                    _logger.LogInformation(
                        "Агааржуулагчийн түүх: {Days} хоногоос хуучин {Count} мөр устгагдлаа",
                        HistoryRetentionDays, deleted);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            if (now - _lastHistoryErrorLogAt >= TimeSpan.FromHours(1))
            {
                _lastHistoryErrorLogAt = now;
                _logger.LogWarning(ex, "Агааржуулагчийн уншилтыг түүхэнд бичиж чадсангүй");
            }
        }
    }

    /// <summary>Аль хэмжигдэхүүнийг хянах боломжгүй болсныг (мэдэгдлийн өгүүлбэрт)</summary>
    private static string UnmonitoredText(AcStatusResponse s) =>
        (s.TemperatureFault != null, s.HumidityFault != null) switch
        {
            (true, true) => "Өрөөний температур, чийгшлийг",
            (true, false) => "Өрөөний температурыг",
            _ => "Өрөөний чийгшлийг",
        };

    /// <summary>
    /// Хэмжигдэхүүний утга мэдэгдэхгүй (мэдрэгч алдаатай) үед өмнө нь идэвхтэй
    /// байсан хязгаарын сэрэмжлэлийг ХЭВЭЭР гэж үзнэ — эс тэгвээс худал
    /// "хэвийн боллоо" мэдэгдэл явна. Шинэ сэрэмжлэл үүсгэхгүй.
    /// </summary>
    private void HoldUnknown(
        HashSet<AlertKind> conditions, HashSet<AlertKind> stale, params AlertKind[] kinds)
    {
        foreach (var kind in kinds)
        {
            if (!_notifiedAt.ContainsKey(kind)) continue;
            conditions.Add(kind);
            stale.Add(kind);
        }
    }

    /// <summary>UI-д нөлөөлөх зүйл өөрчлөгдсөн эсэх</summary>
    private static bool HasChanged(AcStatusResponse a, AcStatusResponse b) =>
        a.State != b.State
        || a.TemperatureC != b.TemperatureC
        || a.HumidityPercent != b.HumidityPercent
        || a.TemperatureFault != b.TemperatureFault
        || a.HumidityFault != b.HumidityFault
        || a.AlertsMuted != b.AlertsMuted
        || a.AlertsMutedUntil != b.AlertsMutedUntil
        || a.ThresholdsCustom != b.ThresholdsCustom
        || a.Thresholds.TempMin != b.Thresholds.TempMin
        || a.Thresholds.TempMax != b.Thresholds.TempMax
        || a.Thresholds.HumidityMin != b.Thresholds.HumidityMin
        || a.Thresholds.HumidityMax != b.Thresholds.HumidityMax
        || a.ConsecutiveFailures != b.ConsecutiveFailures
        || a.Issues.Count != b.Issues.Count;

    /// <summary>
    /// Утга хязгаараас гарсан эсэхийг hysteresis-тэйгээр шалгана.
    /// Сэрэмжлэл аль хэдийн идэвхтэй бол буцаж хэвийн болохын тулд хилээс
    /// Hysteresis-ийн хэмжээгээр ДОТОГШ орсон байх шаардлагатай.
    /// </summary>
    private void EvaluateRange(
        double value, double min, double max,
        AlertKind lowKind, AlertKind highKind,
        string label, string unit,
        HashSet<AlertKind> conditions, List<string> issues)
    {
        // Hysteresis нь хилийн хэмжээнээс хэтрэхгүй байх ёстой, эс тэгвээс
        // сэрэмжлэл хэзээ ч арилахгүй болно
        var h = Math.Clamp(Hysteresis, 0, Math.Max(0, (max - min) / 2));

        // Дээд хязгаар: max-аас давахад асна; max - h-ээс доош буухад л унтарна
        if (value > max || (_notifiedAt.ContainsKey(highKind) && value > max - h))
        {
            conditions.Add(highKind);
            issues.Add($"{label} хэт өндөр: {value:0.#}{unit} (дээд хязгаар {max:0.#}{unit})");
            return; // нэг утга нэгэн зэрэг өндөр бас бага байж чадахгүй
        }

        // Доод хязгаар: min-ээс доош буухад асна; min + h-ээс дээш гарахад унтарна
        if (value < min || (_notifiedAt.ContainsKey(lowKind) && value < min + h))
        {
            conditions.Add(lowKind);
            issues.Add($"{label} хэт бага: {value:0.#}{unit} (доод хязгаар {min:0.#}{unit})");
        }
    }

    /// <summary>
    /// Шинэ/үргэлжилсэн сэрэмжлэл болон сэргэлтийн мэдэгдлийг илгээнэ.
    ///
    /// Гол зарчмууд:
    ///  - Тэмдэглэлийг ИЛГЭЭСНИЙ ДАРАА хийнэ (сан унтарвал мэдэгдэл алдагдахгүй).
    ///  - Сэргэлтийг тогтвортой болсны дараа л зарлана (RecoveryHold) — хилийн
    ///    ойролцоо савлахад админ руу үер бололгүй.
    ///  - Уншилт амжилтгүй үед давтан сануулга илгээхгүй (утга нь хуучирсан).
    ///  - Мэдрэгч алдаатай хэмжигдэхүүний хуучин сэрэмжлэлд (stale) сануулга
    ///    илгээхгүй — оронд нь "мэдрэгчийн алдаа" сэрэмжлэл өөрөө сануулна.
    ///  - SuperAdmin унтраасан үед юу ч илгээхгүй, тэмдэглэхгүй — асаахад
    ///    үргэлжилж буй асуудлууд шинээр (сэргэсэн нь "сэргэлээ"-гээр) мэдэгдэнэ.
    /// </summary>
    private async Task ProcessAlertsAsync(
        IServiceScope scope, HashSet<AlertKind> conditions, HashSet<AlertKind> stale,
        AcStatusResponse status, DateTime now, bool readOk, bool muted, CancellationToken ct)
    {
        if (!muted) _mutedLogged.Clear();

        var newAlerts = new List<AlertKind>();

        foreach (var kind in conditions)
        {
            _clearedSince.Remove(kind); // дахин идэвхжлээ

            if (!_notifiedAt.TryGetValue(kind, out var last))
                newAlerts.Add(kind);                          // шинээр үүссэн
            else if (readOk && !stale.Contains(kind) && now - last >= CooldownFor(kind))
                newAlerts.Add(kind);                          // үргэлжилсээр — сануулга
        }

        // Сэргэлт: зөвхөн амжилттай уншилтын дараа, тогтвортой болсон үед
        var recovered = new List<AlertKind>();
        if (readOk)
        {
            foreach (var kind in _notifiedAt.Keys.ToList())
            {
                if (conditions.Contains(kind)) continue;

                if (!_clearedSince.TryGetValue(kind, out var since))
                {
                    _clearedSince[kind] = now;                // хэвийн болж эхэллээ
                    continue;
                }
                if (now - since >= RecoveryHoldFor(kind)) recovered.Add(kind);
            }
        }

        if (newAlerts.Count == 0 && recovered.Count == 0) return;

        if (muted)
        {
            // Төрөл бүрийг унтраалтын хугацаанд нэг л удаа логлоно (45 сек тутам биш)
            var firstTime = newAlerts.Concat(recovered).Where(k => _mutedLogged.Add(k)).ToList();
            if (firstTime.Count > 0)
                _logger.LogInformation(
                    "Агааржуулагчийн мэдэгдэл унтраалттай ({By}, {Until}) — илгээсэнгүй: {Kinds}",
                    status.AlertsMutedBy ?? "—",
                    status.AlertsMutedUntil?.ToString("u") ?? "гараар асаах хүртэл",
                    string.Join(", ", firstTime));
            return;
        }

        List<Guid> admins;
        INotificationService notifications;
        try
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            notifications = scope.ServiceProvider.GetRequiredService<INotificationService>();
            admins = await db.Users
                .Where(u => u.IsActive
                    && (u.Role == UserRole.SuperAdmin || u.Role == UserRole.Admin))
                .Select(u => u.Id)
                .ToListAsync(ct);
        }
        catch (Exception ex)
        {
            // Тэмдэглэл хийгээгүй тул дараагийн мөчлөгт дахин оролдоно
            _logger.LogWarning(ex, "A/C сэрэмжлэл: админуудын жагсаалт авч чадсангүй");
            return;
        }

        if (admins.Count == 0) return;

        foreach (var kind in newAlerts)
            if (await NotifyAllAsync(scope, notifications, admins, kind, false, status, ct))
                _notifiedAt[kind] = now;                      // амжилттай илгээснийх нь дараа

        foreach (var kind in recovered)
            if (await NotifyAllAsync(scope, notifications, admins, kind, true, status, ct))
            {
                _notifiedAt.Remove(kind);
                _clearedSince.Remove(kind);
            }
    }

    /// <summary>
    /// Бүх админд систем дотор мэдэгдэж, ядаж нэгд нь хүрсэн эсэхийг буцаана.
    /// Хүрсэн бол Teams-ийн групп чат / жагсаалтын имэйл рүү НЭГ удаа зарлана
    /// (админ бүрээр давтахгүй).
    /// </summary>
    private async Task<bool> NotifyAllAsync(
        IServiceScope scope, INotificationService notifications, List<Guid> admins,
        AlertKind kind, bool recovered, AcStatusResponse status, CancellationToken ct)
    {
        var (title, message) = BuildAlertText(kind, recovered, status);
        var delivered = 0;

        foreach (var adminId in admins)
        {
            try
            {
                await notifications.CreateAsync(
                    recipientId: adminId,
                    title: title,
                    message: message,
                    type: recovered ? "AC.Recovered" : "AC.Alert",
                    sendExternal: false);
                delivered++;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex,
                    "Агааржуулагчийн мэдэгдэл илгээхэд алдаа ({AdminId})", adminId);
            }
        }

        if (delivered > 0)
        {
            _logger.LogInformation(
                "Агааржуулагчийн мэдэгдэл: {Title} → {Count} админд", title, delivered);
            await AnnounceAsync(scope, title, message, recovered, status, ct);
        }

        return delivered > 0;
    }

    /// <summary>Teams групп чат + жагсаалтын имэйл рүү нэг удаа зарлана (алдаа хяналтыг зогсоохгүй)</summary>
    private async Task AnnounceAsync(
        IServiceScope scope, string title, string message, bool recovered,
        AcStatusResponse s, CancellationToken ct)
    {
        try
        {
            var external = scope.ServiceProvider.GetRequiredService<IExternalNotifier>();
            var notification = new GroupNotification
                {
                    Title = title,
                    Message = message,
                    LinkPath = "/server-room",
                    LinkLabel = "Серверийн өрөөг харах",
                    Tone = recovered ? NotificationTone.Good : NotificationTone.Warning,
                }
                .AddFact("Температурын хязгаар", $"{s.Thresholds.TempMin:0.#} – {s.Thresholds.TempMax:0.#} °C")
                .AddFact("Чийгшлийн хязгаар", $"{s.Thresholds.HumidityMin:0.#} – {s.Thresholds.HumidityMax:0.#} %RH");

            await external.SendGroupAsync(GroupEvent.ServerRoom, notification, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Агааржуулагчийн нийтийн мэдэгдэл (Teams/имэйл) илгээхэд алдаа");
        }
    }

    private static (string Title, string Message) BuildAlertText(
        AlertKind kind, bool recovered, AcStatusResponse s)
    {
        var temp = s.TemperatureC?.ToString("0.#") ?? "—";
        var hum = s.HumidityPercent?.ToString("0.#") ?? "—";
        var reading = $"Одоогийн утга: {temp} °C / {hum} %RH";

        if (recovered)
        {
            return kind switch
            {
                AlertKind.Offline => (
                    "Серверийн өрөө: агааржуулагч сэргэлээ",
                    $"Агааржуулагчтай холболт сэргэлээ. {reading}"),
                AlertKind.TempHigh or AlertKind.TempLow => (
                    "Серверийн өрөө: температур хэвийн боллоо",
                    $"Температур зөвшөөрөгдөх хязгаарт буцаж оржээ. {reading}"),
                AlertKind.SensorFault => (
                    "Серверийн өрөө: агааржуулагчийн мэдрэгч сэргэлээ",
                    $"Температур/чийгшлийн мэдрэгч дахин бодит хэмжилт өгч байна. {reading}"),
                _ => (
                    "Серверийн өрөө: чийгшил хэвийн боллоо",
                    $"Чийгшил зөвшөөрөгдөх хязгаарт буцаж оржээ. {reading}"),
            };
        }

        return kind switch
        {
            AlertKind.Offline => (
                "⚠ Серверийн өрөө: агааржуулагч холбогдохгүй байна",
                "Агааржуулагчтай холбогдож чадсангүй — унтарсан эсвэл сүлжээ тасарсан байж "
                + $"болзошгүй. Шалгана уу. Сүүлд мэдэгдэж байсан утга: {reading}"),
            AlertKind.TempHigh => (
                "⚠ Серверийн өрөө: температур хэт өндөр",
                $"Температур дээд хязгаараас давлаа ({s.Thresholds.TempMax:0.#} °C). {reading}"),
            AlertKind.TempLow => (
                "⚠ Серверийн өрөө: температур хэт бага",
                $"Температур доод хязгаараас буурлаа ({s.Thresholds.TempMin:0.#} °C). {reading}"),
            AlertKind.HumidityHigh => (
                "⚠ Серверийн өрөө: чийгшил хэт өндөр",
                $"Чийгшил дээд хязгаараас давлаа ({s.Thresholds.HumidityMax:0.#} %RH). {reading}"),
            AlertKind.SensorFault => (
                "⚠ Серверийн өрөө: агааржуулагчийн мэдрэгч алдаатай",
                string.Join(". ", new[] { s.TemperatureFault, s.HumidityFault }.OfType<string>())
                + $". {UnmonitoredText(s)} хянах боломжгүй байна — агааржуулагчийн датчик "
                + "салсан эсвэл гэмтсэн байж болзошгүй. Датчик болон түүний кабелийг шалгана уу. "
                + reading),
            _ => (
                "⚠ Серверийн өрөө: чийгшил хэт бага",
                $"Чийгшил доод хязгаараас буурлаа ({s.Thresholds.HumidityMin:0.#} %RH). {reading}"),
        };
    }
}
