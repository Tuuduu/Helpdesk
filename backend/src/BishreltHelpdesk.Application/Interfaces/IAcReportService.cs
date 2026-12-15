using BishreltHelpdesk.Application.DTOs.Monitoring;

namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>
/// Серверийн өрөөний температур/чийгшлийн түүхээс (ac_readings) тайлан гаргана.
/// Огноонууд нь орон нутгийн өдөр; хоосон бол сүүлийн 7 хоног.
/// </summary>
public interface IAcReportService
{
    Task<AcReportResponse> GetReportAsync(
        DateOnly? from, DateOnly? to, AcThresholds thresholds, CancellationToken ct = default);

    Task<byte[]> ExportExcelAsync(
        DateOnly? from, DateOnly? to, AcThresholds thresholds, CancellationToken ct = default);
}
