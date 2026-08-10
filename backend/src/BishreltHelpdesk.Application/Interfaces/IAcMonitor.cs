using BishreltHelpdesk.Application.DTOs.Monitoring;

namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>
/// Серверийн өрөөний агааржуулагчийг Modbus-аар унших (ZLAN gateway → RTU over TCP).
/// </summary>
public interface IAcReader
{
    /// <summary>Мониторинг тохируулагдсан эсэх (Host хоосон бол false)</summary>
    bool IsConfigured { get; }

    /// <summary>
    /// Нэг удаагийн уншилт. Амжилтгүй бол Exception шиднэ
    /// (timeout, CRC алдаа, Modbus exception хариу гэх мэт).
    /// </summary>
    Task<AcReading> ReadAsync(CancellationToken ct = default);
}

/// <summary>
/// Сүүлийн уншилтын төлөвийг санах ойд хадгалах singleton.
/// Background service бичиж, controller уншина.
/// </summary>
public interface IAcStatusStore
{
    AcStatusResponse Current { get; }
    void Set(AcStatusResponse status);
}
