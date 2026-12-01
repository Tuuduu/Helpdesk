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
    /// <summary>
    /// Агааржуулагчтай холбогдсон ч түүний температур/чийгшлийн мэдрэгч алдааны
    /// код (-999) эсвэл физикийн хувьд боломжгүй утга өгч байна — датчик салсан
    /// эсвэл гэмтсэн. Энэ үед бодит утга мэдэгдэхгүй тул хязгаарын сэрэмжлэл
    /// тооцохгүй. (Төгсгөлд нэмсэн — бусад утгын тоон дугаар өөрчлөгдөхгүй.)
    /// </summary>
    SensorFault,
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

    /// <summary>Сүүлд амжилттай уншсан температур (°C). Мэдрэгч алдаатай бол null.</summary>
    public double? TemperatureC { get; set; }

    /// <summary>Сүүлд амжилттай уншсан чийгшил (%RH). Мэдрэгч алдаатай бол null.</summary>
    public double? HumidityPercent { get; set; }

    /// <summary>Температурын мэдрэгчийн алдааны тайлбар (хэвийн бол null)</summary>
    public string? TemperatureFault { get; set; }

    /// <summary>Чийгшлийн мэдрэгчийн алдааны тайлбар (хэвийн бол null)</summary>
    public string? HumidityFault { get; set; }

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

    /// <summary>Хязгаарыг SuperAdmin гараар тохируулсан эсэх (false бол appsettings-ийн утга)</summary>
    public bool ThresholdsCustom { get; set; }

    /// <summary>Хязгаарыг хэн, хэзээ (UTC) өөрчилсөн — ThresholdsCustom үед</summary>
    public string? ThresholdsUpdatedBy { get; set; }
    public DateTime? ThresholdsUpdatedAt { get; set; }

    /// <summary>Түүхий регистрүүд (Reg0-9) — оношилгоо/ирээдүйн хэрэглээнд</summary>
    public int[]? RawRegisters { get; set; }

    /// <summary>SuperAdmin агааржуулагчийн мэдэгдлийг түр унтраасан эсэх</summary>
    public bool AlertsMuted { get; set; }

    /// <summary>Хэзээ хүртэл унтраасан (UTC). AlertsMuted=true үед null бол гараар асаах хүртэл.</summary>
    public DateTime? AlertsMutedUntil { get; set; }

    /// <summary>Хэн унтраасан</summary>
    public string? AlertsMutedBy { get; set; }

    /// <summary>Гүехэн хуулбар — store дахь (бусад урсгалд харагдаж буй) обьектыг өөрчлөхгүйн тулд</summary>
    public AcStatusResponse ShallowCopy() => (AcStatusResponse)MemberwiseClone();
}

/// <summary>
/// Агааржуулагчийн мэдэгдлийн түр унтраалт (app_configs хүснэгтэд JSON-оор хадгална —
/// апп дахин асахад хадгалагдана).
/// </summary>
public class AcAlertMute
{
    /// <summary>Хэзээ хүртэл (UTC). null бол гараар асаах хүртэл.</summary>
    public DateTime? Until { get; set; }
    public string? By { get; set; }
    public DateTime At { get; set; }

    public bool IsActive(DateTime nowUtc) => Until == null || Until > nowUtc;
}

/// <summary>Мэдэгдэл унтраах хүсэлт. Hours=null бол гараар асаах хүртэл.</summary>
public class MuteAcAlertsRequest
{
    public int? Hours { get; set; }
}

/// <summary>
/// SuperAdmin гараар тохируулсан хязгаар (app_configs-д JSON-оор хадгална —
/// appsettings-ийн AirConditioner:Thresholds-ыг давж үйлчилнэ).
/// </summary>
public class AcThresholdsOverride
{
    public double TempMin { get; set; }
    public double TempMax { get; set; }
    public double HumidityMin { get; set; }
    public double HumidityMax { get; set; }
    public string? By { get; set; }
    public DateTime At { get; set; }

    public AcThresholds ToThresholds() => new()
    {
        TempMin = TempMin,
        TempMax = TempMax,
        HumidityMin = HumidityMin,
        HumidityMax = HumidityMax,
    };
}

/// <summary>Хязгаар тохируулах хүсэлт — 4 утга бүгд заавал</summary>
public class UpdateAcThresholdsRequest
{
    public double? TempMin { get; set; }
    public double? TempMax { get; set; }
    public double? HumidityMin { get; set; }
    public double? HumidityMax { get; set; }
}

/// <summary>
/// Modbus-аас уншсан утга. Мэдрэгч алдааны код эсвэл боломжгүй утга өгсөн
/// хэмжигдэхүүн null байх ба шалтгаан нь харгалзах *Fault талбарт бичигдэнэ.
/// </summary>
public record AcReading(
    double? TemperatureC,
    double? HumidityPercent,
    int[] Registers,
    string? TemperatureFault = null,
    string? HumidityFault = null);
