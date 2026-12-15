using BishreltHelpdesk.Application.DTOs.Settings;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Infrastructure.Data;
using BishreltHelpdesk.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Хариу өгөөгүй тикетийн сануулга: шинэ тикетийн төлөв тогтоосон хугацаанд
/// (анхдагч 10 минут — Тохиргоо → Мэдэгдэл хэсгээс өөрчилнө) "Шинэ" хэвээр
/// байвал холбогдох хүмүүст имэйлээр (асаасан бол Teams групп чатад мөн) сануулна.
///
/// Зарчим:
///  - Тикет бүрт сануулга НЭГ л удаа явна (tickets.UnansweredNotifiedAt).
///  - Зөвхөн сүүлийн 24 цагт үүссэн тикетийг авч үзнэ — онцлогийг асаах эсвэл
///    сервер удаан унтарсны дараа хуучин тикетүүдээр үер болохгүй.
///  - Илгээх суваг нэг ч асаагүй үед тикетийг "шалгасан" гэж тэмдэглэнэ —
///    дараа нь имэйл асаахад хуримтлагдсан сануулга нэг дор явахгүй.
///  - Илгээх гэж оролдоод бүтээгүй бол дараагийн мөчлөгт дахин оролдоно
///    (хэд хэдэн удаа), тэгээд л орхино.
/// </summary>
public class TicketEscalationBackgroundService : BackgroundService
{
    private static readonly TimeSpan CheckInterval = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan MaxTicketAge = TimeSpan.FromHours(24);
    private const int MaxSendAttempts = 5;
    private const int BatchSize = 20;

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly INotificationSettingsStore _settings;
    private readonly ILogger<TicketEscalationBackgroundService> _logger;

    /// <summary>Илгээж чадаагүй тикетүүдийн оролдлогын тоо (санах ойд)</summary>
    private readonly Dictionary<Guid, int> _failedAttempts = new();

    public TicketEscalationBackgroundService(
        IServiceScopeFactory scopeFactory,
        INotificationSettingsStore settings,
        ILogger<TicketEscalationBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _settings = settings;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Апп асах үеийн ачааллыг (migration, seed) өнгөрөөнө
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await CheckOnceAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "Хариу өгөөгүй тикетийн шалгалтад гэнэтийн алдаа");
            }

            try
            {
                await Task.Delay(CheckInterval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task CheckOnceAsync(CancellationToken ct)
    {
        var settings = await _settings.GetAsync(ct);
        if (!settings.UnansweredEnabled) return;

        var now = DateTime.UtcNow;
        var minutes = Math.Clamp(
            settings.UnansweredMinutes,
            NotificationSettings.MinUnansweredMinutes,
            NotificationSettings.MaxUnansweredMinutes);
        var dueBefore = now.AddMinutes(-minutes);
        var notOlderThan = now - MaxTicketAge;

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var due = await db.Tickets.AsNoTracking()
            .Where(t => t.Status == TicketStatus.New
                && t.UnansweredNotifiedAt == null
                && t.CreatedAt <= dueBefore
                && t.CreatedAt >= notOlderThan)
            .OrderBy(t => t.CreatedAt)
            .Take(BatchSize)
            .Select(t => new
            {
                t.Id,
                t.TicketNumber,
                t.Title,
                t.FullName,
                t.Position,
                t.Department,
                t.PhoneNumber,
                t.ComputerNumber,
                t.CallType,
                t.Priority,
                t.CreatedAt,
                CompanyName = t.Company.Name,
            })
            .ToListAsync(ct);

        if (due.Count == 0)
        {
            _failedAttempts.Clear();
            return;
        }

        var callTypeLabels = await db.CallTypeConfigs.AsNoTracking()
            .ToDictionaryAsync(c => c.Code, c => c.Label, ct);

        var external = scope.ServiceProvider.GetRequiredService<IExternalNotifier>();

        foreach (var t in due)
        {
            var waited = Math.Max(minutes, (int)Math.Floor((now - t.CreatedAt).TotalMinutes));
            var notification = TicketService.BuildTicketAnnouncement(
                    $"⚠ Хариу өгөөгүй тикет: {t.TicketNumber}",
                    $"{t.TicketNumber} — {t.Title}\n\n"
                        + $"Энэ тикет {waited} минутын турш \"Шинэ\" төлөвтэй, хэн ч хүлээж аваагүй байна.",
                    t.Id, t.FullName, t.Position, t.Department,
                    t.CompanyName, t.PhoneNumber, t.ComputerNumber,
                    callTypeLabels.GetValueOrDefault(t.CallType, t.CallType), t.Priority)
                .AddFact("Хүлээсэн хугацаа", $"{waited} минут");
            notification.Tone = NotificationTone.Warning;

            var result = await external.SendGroupAsync(GroupEvent.UnansweredTicket, notification, ct);

            if (result.Attempted && !result.Delivered)
            {
                // Суваг түр унасан байж болзошгүй — дараагийн мөчлөгт дахин оролдоно
                var attempts = _failedAttempts.GetValueOrDefault(t.Id) + 1;
                _failedAttempts[t.Id] = attempts;
                if (attempts < MaxSendAttempts) continue;

                _logger.LogWarning(
                    "Хариу өгөөгүй тикетийн сануулга {Attempts} удаа илгээгдсэнгүй — орхилоо ({Ticket})",
                    attempts, t.TicketNumber);
            }

            _failedAttempts.Remove(t.Id);

            // Тикет энэ хооронд хүлээж авагдсан байж болно — зөвхөн тэмдэглэгээг шинэчилнэ
            await db.Tickets
                .Where(x => x.Id == t.Id && x.UnansweredNotifiedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.UnansweredNotifiedAt, now), ct);

            if (result.Delivered)
                _logger.LogInformation(
                    "Хариу өгөөгүй тикетийн сануулга илгээгдлээ: {Ticket} ({Minutes} мин)",
                    t.TicketNumber, waited);
        }
    }
}
