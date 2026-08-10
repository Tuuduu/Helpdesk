namespace BishreltHelpdesk.Application.DTOs.Monitoring;

/// <summary>Агааржуулагчийн ерөнхий төлөв</summary>
public enum AcState
{
    /// <summary>Хэвийн — бүх үзүүлэлт хязгаарт багтаж байна</summary>
    Ok,
    /// <summary>Хязгаараас давсан (温度/чийгшил)</summary>
    Alert,
    /// <summary>Холбогдохгүй байна (унтарсан/сүлжээ тасарсан)</summary>
    Offline,
    /// <summary>Хараахан уншаагүй (систем дөнгөж асав)</summary>
    Unknown,
}

/// <summary>Тохируулсан хязгаарууд (appsettings → AirConditioner:Thresholds)</summary>
public class AcThresholds
{
    public double TempMin { get; set; } = 18;
    public double TempMax { get; set; } = 27;
    public double HumidityMin { get; set; } = 30;
    public double HumidityMax { get; set; } = 60;
}

/// <summary>Серверийн өрөөний агааржуулагчийн одоогийн төлөв (UI-д буцаана)</summary>
public class AcStatusResponse
{
    /// <summary>Мониторинг тохируулагдсан эсэх (false бол UI харуулахгүй)</summary>
    public bool Configured { get; set; }

    public AcState State { get; set; } = AcState.Unknown;

    /// <summary>Сүүлд амжилттай уншсан температур (°C)</summary>
    public double? TemperatureC { get; set; }

    /// <summary>Сүүлд амжилттай уншсан чийгшил (%RH)</summary>
    public double? HumidityPercent { get; set; }

    /// <summary>Сүүлийн АМЖИЛТТАЙ уншилтын хугацаа (UTC)</summary>
    public DateTime? ReadAt { get; set; }

    /// <summary>Сүүлийн оролдлогын хугацаа (амжилтгүй ч гэсэн, UTC)</summary>
    public DateTime? LastAttemptAt { get; set; }

    /// <summary>Холбогдохгүй бол сүүлийн алдааны тайлбар</summary>
    public string? Error { get; set; }

    /// <summary>Дараалсан амжилтгүй оролдлогын тоо</summary>
    public int ConsecutiveFailures { get; set; }

    /// <summary>Илэрсэн асуудлууд (хүнд ойлгомжтой, монголоор)</summary>
    public List<string> Issues { get; set; } = new();

    public AcThresholds Thresholds { get; set; } = new();

    /// <summary>Түүхий регистрүүд (Reg0-9) — оношилгоо/ирээдүйн хэрэглээнд</summary>
    public int[]? RawRegisters { get; set; }
}

/// <summary>Modbus-аас уншсан түүхий утга</summary>
public record AcReading(double TemperatureC, double HumidityPercent, int[] Registers);
