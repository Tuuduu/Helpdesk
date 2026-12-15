namespace BishreltHelpdesk.Application.DTOs.Monitoring;

/// <summary>Серверийн өрөөний температур/чийгшлийн тайлан (сонгосон хугацаанд)</summary>
public class AcReportResponse
{
    /// <summary>Эхлэх өдөр (орон нутгийн, yyyy-MM-dd)</summary>
    public string From { get; set; } = string.Empty;

    /// <summary>Дуусах өдөр (орон нутгийн, yyyy-MM-dd, тухайн өдөр орно)</summary>
    public string To { get; set; } = string.Empty;

    /// <summary>Өдрийг тооцсон цагийн бүс (жишээ: Asia/Ulaanbaatar)</summary>
    public string TimeZone { get; set; } = string.Empty;

    /// <summary>Графикийн нэг цэгт нэгтгэсэн хугацаа (минут)</summary>
    public int BucketMinutes { get; set; }

    public AcReportSummary Summary { get; set; } = new();

    /// <summary>Одоо мөрдөж буй хязгаар (графикт шугамаар харуулна)</summary>
    public AcThresholds Thresholds { get; set; } = new();

    /// <summary>Графикийн цэгүүд (хугацааны дарааллаар)</summary>
    public List<AcReportPoint> Series { get; set; } = new();

    /// <summary>Өдөр тутмын нэгтгэл</summary>
    public List<AcReportDay> Daily { get; set; } = new();
}

public class AcReportStats
{
    /// <summary>Уншилтын (оролдлогын) тоо</summary>
    public int Samples { get; set; }

    public double? TempMin { get; set; }
    public double? TempAvg { get; set; }
    public double? TempMax { get; set; }
    public double? HumidityMin { get; set; }
    public double? HumidityAvg { get; set; }
    public double? HumidityMax { get; set; }

    /// <summary>Хэвийн байсан уншилтын тоо</summary>
    public int OkSamples { get; set; }

    /// <summary>Хязгаараас давсан уншилтын тоо</summary>
    public int AlertSamples { get; set; }

    /// <summary>Мэдрэгч алдаатай байсан уншилтын тоо</summary>
    public int SensorFaultSamples { get; set; }

    /// <summary>Агааржуулагчтай холбогдож чадаагүй уншилтын тоо</summary>
    public int OfflineSamples { get; set; }
}

public class AcReportSummary : AcReportStats
{
    public DateTime? FirstReadAt { get; set; }
    public DateTime? LastReadAt { get; set; }
}

public class AcReportPoint : AcReportStats
{
    /// <summary>Нэгтгэсэн хугацааны эхлэл (UTC)</summary>
    public DateTime Time { get; set; }
}

public class AcReportDay : AcReportStats
{
    /// <summary>Орон нутгийн өдөр (yyyy-MM-dd)</summary>
    public string Date { get; set; } = string.Empty;
}
