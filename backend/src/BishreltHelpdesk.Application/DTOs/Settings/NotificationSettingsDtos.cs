namespace BishreltHelpdesk.Application.DTOs.Settings;

/// <summary>
/// Гадаад мэдэгдлийн (Teams групп чат + имэйл) тохиргоо. SuperAdmin "Тохиргоо →
/// Мэдэгдэл" хэсгээс өөрчилнө. app_configs хүснэгтэд JSON-оор хадгална
/// (key = notification_settings).
///
/// Нууц мэдээлэл (Graph-ийн client secret гэх мэт) ЭНД БИШ — серверийн
/// appsettings/орчны хувьсагчид үлдэнэ. Энд зөвхөн "хаашаа, юуг илгээх" нь байна.
/// </summary>
public class NotificationSettings
{
    // ── Teams групп чат ─────────────────────────────────────────────
    /// <summary>
    /// Teams-ийн групп чатад холбосон Workflow (Power Automate)-ийн webhook URL.
    /// Хоосон бол Teams руу юу ч илгээхгүй.
    /// </summary>
    public string? TeamsGroupUrl { get; set; }

    /// <summary>Шинэ тикет бүртгэгдэхэд групп чатад мэдэгдэх</summary>
    public bool TeamsNewTicket { get; set; } = true;

    /// <summary>Хариу өгөөгүй тикетийн сануулгыг групп чатад мөн илгээх</summary>
    public bool TeamsUnanswered { get; set; }

    /// <summary>Серверийн өрөөний (температур/чийгшил/холболт) сэрэмжлэлийг групп чатад илгээх</summary>
    public bool TeamsServerRoom { get; set; } = true;

    // ── Имэйл ───────────────────────────────────────────────────────
    /// <summary>
    /// Имэйл илгээх ерөнхий унтраалга. false үед систем НЭГ Ч имэйл илгээхгүй
    /// (серверт Graph тохируулсан байсан ч).
    /// </summary>
    public bool EmailEnabled { get; set; }

    /// <summary>
    /// Нийтлэг мэдэгдэл (шинэ тикет, серверийн өрөө) хүлээн авах хаягууд.
    /// Хоосон бол идэвхтэй бүх Admin/SuperAdmin.
    /// </summary>
    public List<string> EmailRecipients { get; set; } = new();

    public bool EmailNewTicket { get; set; } = true;
    public bool EmailServerRoom { get; set; } = true;

    /// <summary>
    /// Хувь хүнд чиглэсэн мэдэгдэл (танд тикет хуваарилагдлаа, төлөв өөрчлөгдлөө,
    /// шилжүүлгийн зөвшөөрөл гэх мэт)-ийг тухайн хүний имэйл рүү илгээх.
    /// </summary>
    public bool EmailPersonal { get; set; } = true;

    // ── Хариу өгөөгүй тикетийн сануулга ─────────────────────────────
    /// <summary>Шинэ тикетийн төлөв тогтоосон хугацаанд өөрчлөгдөөгүй бол сануулах</summary>
    public bool UnansweredEnabled { get; set; } = true;

    /// <summary>Хэдэн минутын дараа сануулах</summary>
    public int UnansweredMinutes { get; set; } = 10;

    /// <summary>Сануулга хүлээн авах хаягууд. Хоосон бол EmailRecipients-тэй адил.</summary>
    public List<string> UnansweredRecipients { get; set; } = new();

    public string? UpdatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public const int MinUnansweredMinutes = 1;
    public const int MaxUnansweredMinutes = 24 * 60;
    public const int MaxRecipients = 30;

    public NotificationSettings Clone() => new()
    {
        TeamsGroupUrl = TeamsGroupUrl,
        TeamsNewTicket = TeamsNewTicket,
        TeamsUnanswered = TeamsUnanswered,
        TeamsServerRoom = TeamsServerRoom,
        EmailEnabled = EmailEnabled,
        EmailRecipients = new List<string>(EmailRecipients),
        EmailNewTicket = EmailNewTicket,
        EmailServerRoom = EmailServerRoom,
        EmailPersonal = EmailPersonal,
        UnansweredEnabled = UnansweredEnabled,
        UnansweredMinutes = UnansweredMinutes,
        UnansweredRecipients = new List<string>(UnansweredRecipients),
        UpdatedBy = UpdatedBy,
        UpdatedAt = UpdatedAt,
    };
}

/// <summary>Серверт имэйл илгээх суваг тохируулагдсан эсэх (UI-д харуулах, нууцгүй)</summary>
public class EmailChannelInfo
{
    public bool Configured { get; set; }

    /// <summary>"Graph" | "SMTP" | null</summary>
    public string? Provider { get; set; }

    /// <summary>Илгээгч хаяг (жишээ: it-support@bishrelt.mn)</summary>
    public string? Sender { get; set; }
}

/// <summary>Тохиргооны хуудсанд буцаах хариу</summary>
public class NotificationSettingsResponse
{
    public NotificationSettings Settings { get; set; } = new();
    public EmailChannelInfo EmailChannel { get; set; } = new();

    /// <summary>Хүлээн авагч заагаагүй үед имэйл очих хаягууд (идэвхтэй Admin/SuperAdmin)</summary>
    public List<string> DefaultRecipients { get; set; } = new();
}

/// <summary>Сувгийг туршиж үзэх хүсэлт</summary>
public class TestNotificationRequest
{
    /// <summary>"teams" | "email"</summary>
    public string Channel { get; set; } = string.Empty;

    /// <summary>Хадгалаагүй URL-ыг турших бол (хоосон бол хадгалсныг)</summary>
    public string? TeamsUrl { get; set; }

    /// <summary>Туршилтын имэйл очих хаяг (хоосон бол нэвтэрсэн хэрэглэгчийнх)</summary>
    public string? Email { get; set; }
}

/// <summary>Нэг сувгаар илгээсний үр дүн</summary>
public class ChannelSendResult
{
    public bool Ok { get; set; }

    /// <summary>Амжилтгүй бол шалтгаан, амжилттай бол товч тайлбар</summary>
    public string? Detail { get; set; }

    public static ChannelSendResult Success(string? detail = null) => new() { Ok = true, Detail = detail };
    public static ChannelSendResult Failure(string detail) => new() { Ok = false, Detail = detail };
}
