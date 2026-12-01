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

    public MonitoringController(
        IAcStatusStore store,
        IAcReader reader,
        AppDbContext db,
        ICurrentUserService currentUser,
        IRealtimeNotifier realtime)
    {
        _store = store;
        _reader = reader;
        _db = db;
        _currentUser = currentUser;
        _realtime = realtime;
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
