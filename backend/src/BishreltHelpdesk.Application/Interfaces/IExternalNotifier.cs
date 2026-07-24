namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>
/// Гадаад сувгууд руу мэдэгдэл илгээх (Outlook имэйл, Teams webhook).
/// Тохиргоогүй үед чимээгүй алгасна; алдаа нь үндсэн үйлдлийг унагахгүй.
/// </summary>
public interface IExternalNotifier
{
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
}
