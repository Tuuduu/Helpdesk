namespace BishreltHelpdesk.Domain.Entities;

/// <summary>
/// Серверийн өрөөний агааржуулагчийн нэг уншилтын бүртгэл (температур/чийгшлийн
/// түүх, тайланд зориулав). Сарвалт бүрт нэг мөр нэмэгдэнэ.
/// </summary>
public class AcReadingLog
{
    public long Id { get; set; }

    /// <summary>Уншсан (оролдсон) хугацаа, UTC</summary>
    public DateTime ReadAt { get; set; }

    /// <summary>Температур (°C). Уншиж чадаагүй эсвэл мэдрэгч алдаатай бол null.</summary>
    public double? TemperatureC { get; set; }

    /// <summary>Чийгшил (%RH). Уншиж чадаагүй эсвэл мэдрэгч алдаатай бол null.</summary>
    public double? HumidityPercent { get; set; }

    /// <summary>
    /// Тухайн үеийн төлөв: Ok | Alert | SensorFault | Offline | NoData
    /// (NoData — уншилт амжилтгүй болсон ч хараахан "холбогдохгүй" гэж тооцоогүй).
    /// </summary>
    public string State { get; set; } = StateOk;

    public const string StateOk = "Ok";
    public const string StateAlert = "Alert";
    public const string StateSensorFault = "SensorFault";
    public const string StateOffline = "Offline";
    public const string StateNoData = "NoData";
}
