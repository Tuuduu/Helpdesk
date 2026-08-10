using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Серверийн өрөөний агааржуулагчийг тогтмол уншиж, төлөвийг санах ойд
/// шинэчилж, хязгаараас давсан эсвэл холбогдохгүй болсон үед админуудад
/// мэдэгдэл (систем дотор + имэйл + Teams) илгээнэ.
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

    /// <summary>Идэвхтэй сэрэмжлэл бүрийг хамгийн сүүлд хэзээ мэдэгдснийг хөтөлнө</summary>
    private readonly Dictionary<AlertKind, DateTime> _notifiedAt = new();

    /// <summary>Хэвийн болсон боловч хараахан "сэргэлээ" гэж зарлаагүй нөхцөлүүд</summary>
    private readonly Dictionary<AlertKind, DateTime> _clearedSince = new();

    private int _consecutiveFailures;

    /// <summary>Сүүлийн realtime push (хугацаа хуучрахаас сэргийлэх heartbeat-д)</summary>
    private DateTime _lastPushAt = DateTime.MinValue;

    private enum AlertKind { Offline, TempHigh, TempLow, HumidityHigh, HumidityLow }

    public AcMonitorBackgroundService(
        IServiceScopeFactory scopeFactory,
        IAcReader reader,
        IAcStatusStore store,
        IConfiguration config,
        ILogger<AcMonitorBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _reader = reader;
        _store = store;
        _config = config;
        _logger = logger;
    }

    private int PollSeconds =>
        Math.Clamp(_config.GetValue<int?>("AirConditioner:PollSeconds") ?? 45, 10, 3600);

    private int OfflineAfterFailures =>
        Math.Max(1, _config.GetValue<int?>("AirConditioner:OfflineAfterFailures") ?? 3);

    private TimeSpan AlertCooldown =>
        TimeSpan.FromMinutes(
            Math.Max(1, _config.GetValue<int?>("AirConditioner:AlertCooldownMinutes") ?? 30));

    /// <summary>
    /// "Сэргэлээ" гэж зарлахаас өмнө хэдий хугацаанд тогтвортой хэвийн байх ёстой.
    /// Хилийн ойролцоо савлахад мэдэгдлийн үер үүсэхээс сэргийлнэ.
    /// </summary>
    private TimeSpan RecoveryHold =>
        TimeSpan.FromMinutes(
            Math.Max(0, _config.GetValue<double?>("AirConditioner:RecoveryHoldMinutes") ?? 5));

    /// <summary>Хилийн ойролцоо чичрэхээс сэргийлэх зай</summary>
    private double Hysteresis =>
        _config.GetValue<double?>("AirConditioner:Hysteresis") ?? 0.5;

    private AcThresholds Thresholds()
    {
        var t = new AcThresholds();
        _config.GetSection("AirConditioner:Thresholds").Bind(t);
        return t;
    }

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
                await Task.Delay(TimeSpan.FromSeconds(PollSeconds), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task PollOnceAsync(CancellationToken ct)
    {
        var thresholds = Thresholds();
        var now = DateTime.UtcNow;
        var previous = _store.Current;

        AcStatusResponse status;
        var conditions = new HashSet<AlertKind>();
        var readOk = false;

        try
        {
            var reading = await _reader.ReadAsync(ct);
            _consecutiveFailures = 0;
            readOk = true;

            var issues = new List<string>();
            EvaluateRange(
                reading.TemperatureC, thresholds.TempMin, thresholds.TempMax,
                AlertKind.TempLow, AlertKind.TempHigh,
                "Температур", "°C", conditions, issues);
            EvaluateRange(
                reading.HumidityPercent, thresholds.HumidityMin, thresholds.HumidityMax,
                AlertKind.HumidityLow, AlertKind.HumidityHigh,
                "Чийгшил", "%RH", conditions, issues);

            status = new AcStatusResponse
            {
                Configured = true,
                State = conditions.Count > 0 ? AcState.Alert : AcState.Ok,
                TemperatureC = Math.Round(reading.TemperatureC, 1),
                HumidityPercent = Math.Round(reading.HumidityPercent, 1),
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

        _store.Set(status);

        // IRealtimeNotifier / INotificationService нь scoped тул нэг scope дотор ажиллана
        using var scope = _scopeFactory.CreateScope();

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

        await ProcessAlertsAsync(scope, conditions, status, now, readOk, ct);
    }

    /// <summary>UI-д нөлөөлөх зүйл өөрчлөгдсөн эсэх</summary>
    private static bool HasChanged(AcStatusResponse a, AcStatusResponse b) =>
        a.State != b.State
        || a.TemperatureC != b.TemperatureC
        || a.HumidityPercent != b.HumidityPercent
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
    /// </summary>
    private async Task ProcessAlertsAsync(
        IServiceScope scope, HashSet<AlertKind> conditions, AcStatusResponse status,
        DateTime now, bool readOk, CancellationToken ct)
    {
        var newAlerts = new List<AlertKind>();

        foreach (var kind in conditions)
        {
            _clearedSince.Remove(kind); // дахин идэвхжлээ

            if (!_notifiedAt.TryGetValue(kind, out var last))
                newAlerts.Add(kind);                          // шинээр үүссэн
            else if (readOk && now - last >= AlertCooldown)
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
                if (now - since >= RecoveryHold) recovered.Add(kind);
            }
        }

        if (newAlerts.Count == 0 && recovered.Count == 0) return;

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
            if (await NotifyAllAsync(notifications, admins, kind, false, status))
                _notifiedAt[kind] = now;                      // амжилттай илгээснийх нь дараа

        foreach (var kind in recovered)
            if (await NotifyAllAsync(notifications, admins, kind, true, status))
            {
                _notifiedAt.Remove(kind);
                _clearedSince.Remove(kind);
            }
    }

    /// <summary>Бүх админд илгээж, ядаж нэгд нь хүрсэн эсэхийг буцаана</summary>
    private async Task<bool> NotifyAllAsync(
        INotificationService notifications, List<Guid> admins,
        AlertKind kind, bool recovered, AcStatusResponse status)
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
                    type: recovered ? "AC.Recovered" : "AC.Alert");
                delivered++;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex,
                    "Агааржуулагчийн мэдэгдэл илгээхэд алдаа ({AdminId})", adminId);
            }
        }

        if (delivered > 0)
            _logger.LogInformation(
                "Агааржуулагчийн мэдэгдэл: {Title} → {Count} админд", title, delivered);

        return delivered > 0;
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
            _ => (
                "⚠ Серверийн өрөө: чийгшил хэт бага",
                $"Чийгшил доод хязгаараас буурлаа ({s.Thresholds.HumidityMin:0.#} %RH). {reading}"),
        };
    }
}
