namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>
/// SignalR-ээр клиентүүд рүү бодит цагийн үйл явдал түлхэх.
/// Хэрэгжүүлэлт нь API давхаргад (IHubContext ашиглана).
/// </summary>
public interface IRealtimeNotifier
{
    /// <summary>Тикетийн жагсаалт өөрчлөгдсөн (үүссэн/төлөв/хуваарилалт) — бүх клиентэд</summary>
    Task TicketsChangedAsync();

    /// <summary>Шилжүүлгийн жагсаалт өөрчлөгдсөн — бүх клиентэд</summary>
    Task TransfersChangedAsync();

    /// <summary>Тухайн хэрэглэгчийн мэдэгдэл шинэчлэгдсэн (хонхны тоо — үүссэн/уншсан)</summary>
    Task NotificationsChangedAsync(Guid recipientId);

    /// <summary>Тухайн хэрэглэгчид ШИНЭ мэдэгдэл ирсэн — дуут мэдэгдэлд зориулж
    /// (зөвхөн үүсгэх үед; уншсан тэмдэглэхэд дуугаргахгүй)</summary>
    Task NotificationAddedAsync(Guid recipientId);

    /// <summary>Серверийн өрөөний агааржуулагчийн төлөв шинэчлэгдсэн — бүх клиентэд</summary>
    Task AcStatusChangedAsync();
}
