using BishreltHelpdesk.Application.DTOs.Notifications;

namespace BishreltHelpdesk.Application.Interfaces;

public interface INotificationService
{
    Task<List<NotificationResponse>> GetMyNotificationsAsync(int limit = 30);
    Task<int> GetUnreadCountAsync();
    Task MarkAsReadAsync(Guid id);
    Task MarkAllAsReadAsync();
    /// <param name="sendExternal">
    /// false бол зөвхөн систем доторх мэдэгдэл үүсгэнэ (имэйл/Teams руу тус тусад нь
    /// илгээхгүй). Олон хүнд зэрэг очих үйл явдалд (шинэ тикет, серверийн өрөө)
    /// хэрэглэнэ — тэдгээрийг IExternalNotifier.SendGroupAsync НЭГ удаа зарлана.
    /// </param>
    Task CreateAsync(Guid recipientId, string title, string message, string type, Guid? relatedTicketId = null, Guid? relatedTransferId = null, bool sendExternal = true);
}
