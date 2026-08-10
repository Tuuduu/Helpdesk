using BishreltHelpdesk.API.Authorization;
using BishreltHelpdesk.Application.DTOs.Common;
using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BishreltHelpdesk.API.Controllers;

/// <summary>
/// Серверийн өрөөний хяналт (агааржуулагч). Зөвхөн удирдлагад.
/// </summary>
[ApiController]
[Route("api/monitoring")]
[Authorize(Policy = Policies.AdminOrAbove)]
public class MonitoringController : ControllerBase
{
    private readonly IAcStatusStore _store;
    private readonly IAcReader _reader;

    public MonitoringController(IAcStatusStore store, IAcReader reader)
    {
        _store = store;
        _reader = reader;
    }

    /// <summary>Агааржуулагчийн одоогийн төлөв (background service-ийн сүүлийн уншилт)</summary>
    [HttpGet("ac-status")]
    public IActionResult GetAcStatus()
        => Ok(ApiResponse<AcStatusResponse>.Ok(_store.Current));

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
            return Ok(ApiResponse<object>.Ok(new
            {
                temperatureC = Math.Round(reading.TemperatureC, 1),
                humidityPercent = Math.Round(reading.HumidityPercent, 1),
                registers = reading.Registers,
            }, "Амжилттай уншлаа"));
        }
        catch (Exception ex)
        {
            return Ok(ApiResponse<object>.Fail($"Уншиж чадсангүй: {ex.Message}"));
        }
    }
}
