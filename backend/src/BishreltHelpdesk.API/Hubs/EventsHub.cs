using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace BishreltHelpdesk.API.Hubs;

/// <summary>
/// Бодит цагийн үйл явдлын hub. Клиентүүд дараах event-үүдийг сонсоно:
/// - "tickets-changed"       — тикетийн жагсаалт шинэчлэх
/// - "transfers-changed"     — шилжүүлгийн жагсаалт шинэчлэх
/// - "notifications-changed" — хонхны тоо шинэчлэх (хэрэглэгч бүрд)
/// </summary>
[Authorize]
public class EventsHub : Hub
{
}

/// <summary>JWT-ийн "sub" claim-аас SignalR-ийн UserIdentifier-ийг гаргана</summary>
public class SubUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection)
    {
        return connection.User?.FindFirst("sub")?.Value
            ?? connection.User?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
    }
}
