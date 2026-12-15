using BishreltHelpdesk.Application.DTOs.Notifications;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Domain.Interfaces;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.Infrastructure.Services;

public class NotificationService : INotificationService
{
    private readonly AppDbContext _context;
    private readonly ICurrentUserService _currentUser;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IRealtimeNotifier _realtime;
    private readonly IExternalNotifier _external;

    public NotificationService(
        AppDbContext context,
        ICurrentUserService currentUser,
        IUnitOfWork unitOfWork,
        IRealtimeNotifier realtime,
        IExternalNotifier external)
    {
        _context = context;
        _currentUser = currentUser;
        _unitOfWork = unitOfWork;
        _realtime = realtime;
        _external = external;
    }

    public async Task<List<NotificationResponse>> GetMyNotificationsAsync(int limit = 30)
    {
        if (!_currentUser.UserId.HasValue) return [];

        var take = Math.Clamp(limit, 1, 200);
        return await _context.Notifications
            .Where(n => n.RecipientId == _currentUser.UserId.Value)
            .OrderBy(n => n.IsRead)
            .ThenByDescending(n => n.CreatedAt)
            .Take(take)
            .Select(n => new NotificationResponse
            {
                Id = n.Id,
                Title = n.Title,
                Message = n.Message,
                Type = n.Type,
                IsRead = n.IsRead,
                RelatedTicketId = n.RelatedTicketId,
                TicketNumber = n.RelatedTicket != null ? n.RelatedTicket.TicketNumber : null,
                RelatedTransferId = n.RelatedTransferId,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<int> GetUnreadCountAsync()
    {
        if (!_currentUser.UserId.HasValue) return 0;
        return await _context.Notifications
            .CountAsync(n => n.RecipientId == _currentUser.UserId.Value && !n.IsRead);
    }

    public async Task MarkAsReadAsync(Guid id)
    {
        if (!_currentUser.UserId.HasValue) return;
        var n = await _context.Notifications
            .FirstOrDefaultAsync(n => n.Id == id && n.RecipientId == _currentUser.UserId.Value);
        if (n != null && !n.IsRead)
        {
            n.IsRead = true;
            await _unitOfWork.SaveChangesAsync();
            // Sidebar badge болон бусад tab-ууд шууд шинэчлэгдэнэ
            await _realtime.NotificationsChangedAsync(_currentUser.UserId.Value);
        }
    }

    public async Task MarkAllAsReadAsync()
    {
        if (!_currentUser.UserId.HasValue) return;
        var changed = await _context.Notifications
            .Where(n => n.RecipientId == _currentUser.UserId.Value && !n.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
        if (changed > 0)
            await _realtime.NotificationsChangedAsync(_currentUser.UserId.Value);
    }

    public async Task CreateAsync(Guid recipientId, string title, string message, string type, Guid? relatedTicketId = null, Guid? relatedTransferId = null, bool sendExternal = true)
    {
        var notification = new Notification
        {
            Id = Guid.NewGuid(),
            RecipientId = recipientId,
            Title = title,
            Message = message,
            Type = type,
            IsRead = false,
            RelatedTicketId = relatedTicketId,
            RelatedTransferId = relatedTransferId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        await _context.Notifications.AddAsync(notification);
        await _unitOfWork.SaveChangesAsync();

        // Бодит цагийн push — хонхны тоо шууд шинэчлэгдэнэ + шинэ мэдэгдлийн дуут дохио
        await _realtime.NotificationsChangedAsync(recipientId);
        await _realtime.NotificationAddedAsync(recipientId);

        // Олон хүнд зэрэг очих үйл явдлыг (шинэ тикет, серверийн өрөө) дуудагч нь
        // IExternalNotifier.SendGroupAsync-аар НЭГ удаа зарладаг — энд давтахгүй.
        if (!sendExternal) return;

        // Outlook/Teams — fire-and-forget (SMTP удаашрал үндсэн үйлдлийг барихгүй).
        // Хэрэглэгчийн мэдээллийг DbContext-ээс УРЬДЧИЛЖ уншиж, задгай утга дамжуулна.
        var recipient = await _context.Users
            .Where(u => u.Id == recipientId)
            .Select(u => new { u.Email, u.FullName })
            .FirstOrDefaultAsync();

        if (recipient != null)
        {
            var linkPath = relatedTicketId != null
                ? $"/tickets/{relatedTicketId}"
                : relatedTransferId != null
                    ? $"/transfers/{relatedTransferId}"
                    : null;
            var email = recipient.Email;
            var name = recipient.FullName;
            _ = Task.Run(() => _external.SendAsync(email, name, title, message, linkPath));
        }
    }
}
