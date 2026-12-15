using BishreltHelpdesk.Application.DTOs.Settings;

namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>Нийтэд (групп чат + жагсаалтын имэйл) нэг удаа зарлах үйл явдлын төрөл</summary>
public enum GroupEvent
{
    /// <summary>Шинэ тикет бүртгэгдлээ</summary>
    NewTicket,
    /// <summary>Шинэ тикет тогтоосон хугацаанд хариугүй үлдлээ</summary>
    UnansweredTicket,
    /// <summary>Серверийн өрөөний сэрэмжлэл / сэргэлт</summary>
    ServerRoom,
}

/// <summary>Картын өнгө аяс</summary>
public enum NotificationTone
{
    Info,
    Warning,
    Good,
}

/// <summary>Нийтэд зарлах нэг мэдэгдэл</summary>
public class GroupNotification
{
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;

    /// <summary>Аппын харьцангуй зам (жишээ: /tickets/{id})</summary>
    public string? LinkPath { get; set; }

    /// <summary>Холбоосын товчны бичвэр (хоосон бол "Системд нээх")</summary>
    public string? LinkLabel { get; set; }

    /// <summary>Нэмэлт мэдээлэл (нэр → утга) — дарааллаар харагдана</summary>
    public List<KeyValuePair<string, string>> Facts { get; set; } = new();

    public NotificationTone Tone { get; set; } = NotificationTone.Info;

    public GroupNotification AddFact(string name, string? value)
    {
        if (!string.IsNullOrWhiteSpace(value))
            Facts.Add(new KeyValuePair<string, string>(name, value.Trim()));
        return this;
    }
}

/// <summary>Нийтийн мэдэгдлийн үр дүн (суваг бүрээр; null бол тэр суваг унтраалттай)</summary>
public class GroupSendResult
{
    public ChannelSendResult? Teams { get; set; }
    public ChannelSendResult? Email { get; set; }

    /// <summary>Ядаж нэг сувгаар оролдсон эсэх</summary>
    public bool Attempted => Teams != null || Email != null;

    /// <summary>Ядаж нэг сувгаар амжилттай хүргэсэн эсэх</summary>
    public bool Delivered => Teams?.Ok == true || Email?.Ok == true;
}

/// <summary>
/// Гадаад сувгууд руу мэдэгдэл илгээх (Outlook имэйл, Teams).
/// Тохиргоогүй үед чимээгүй алгасна; алдаа нь үндсэн үйлдлийг унагахгүй.
/// </summary>
public interface IExternalNotifier
{
    /// <summary>
    /// Нэг хүнд чиглэсэн мэдэгдэл (имэйл + Teams-ийн хувийн урсгал).
    /// </summary>
    /// <param name="recipientEmail">Хүлээн авагчийн имэйл (Outlook)</param>
    /// <param name="recipientName">Хүлээн авагчийн нэр</param>
    /// <param name="title">Гарчиг</param>
    /// <param name="message">Агуулга</param>
    /// <param name="linkPath">Аппын харьцангуй зам (жишээ: /tickets/{id})</param>
    Task SendAsync(
        string recipientEmail,
        string recipientName,
        string title,
        string message,
        string? linkPath = null);

    /// <summary>
    /// Нийтэд НЭГ удаа зарлана: Teams групп чатад нэг карт + жагсаалтын
    /// хаягууд руу нэг имэйл. Тохиргооны (Тохиргоо → Мэдэгдэл) дагуу сувгуудыг сонгоно.
    /// </summary>
    Task<GroupSendResult> SendGroupAsync(
        GroupEvent groupEvent, GroupNotification notification, CancellationToken ct = default);

    /// <summary>Teams групп чатын холболтыг туршина (urlOverride хоосон бол хадгалсан URL)</summary>
    Task<ChannelSendResult> TestTeamsAsync(string? urlOverride, CancellationToken ct = default);

    /// <summary>Туршилтын имэйл илгээнэ (ерөнхий унтраалгаас үл хамааран — гараар хийсэн үйлдэл)</summary>
    Task<ChannelSendResult> TestEmailAsync(string toEmail, CancellationToken ct = default);

    /// <summary>Серверт имэйл илгээх суваг тохируулагдсан эсэх</summary>
    EmailChannelInfo GetEmailChannelInfo();

    /// <summary>Хүлээн авагч заагаагүй үед имэйл очих хаягууд (идэвхтэй Admin/SuperAdmin)</summary>
    Task<List<string>> GetDefaultRecipientsAsync(CancellationToken ct = default);
}
