using BishreltHelpdesk.API.Hubs;
using BishreltHelpdesk.Application.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace BishreltHelpdesk.API.Services;

public class SignalRRealtimeNotifier : IRealtimeNotifier
{
    private readonly IHubContext<EventsHub> _hub;
    private readonly ILogger<SignalRRealtimeNotifier> _logger;

    public SignalRRealtimeNotifier(
        IHubContext<EventsHub> hub,
        ILogger<SignalRRealtimeNotifier> logger)
    {
        _hub = hub;
        _logger = logger;
    }

    public async Task TicketsChangedAsync()
    {
        try
        {
            await _hub.Clients.All.SendAsync("tickets-changed");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR tickets-changed илгээхэд алдаа");
        }
    }

    public async Task TransfersChangedAsync()
    {
        try
        {
            await _hub.Clients.All.SendAsync("transfers-changed");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR transfers-changed илгээхэд алдаа");
        }
    }

    public async Task NotificationsChangedAsync(Guid recipientId)
    {
        try
        {
            await _hub.Clients.User(recipientId.ToString())
                .SendAsync("notifications-changed");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR notifications-changed илгээхэд алдаа");
        }
    }

    public async Task AcStatusChangedAsync()
    {
        try
        {
            await _hub.Clients.All.SendAsync("ac-status-changed");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR ac-status-changed илгээхэд алдаа");
        }
    }

    public async Task NotificationAddedAsync(Guid recipientId)
    {
        try
        {
            await _hub.Clients.User(recipientId.ToString())
                .SendAsync("notification-added");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR notification-added илгээхэд алдаа");
        }
    }
}
