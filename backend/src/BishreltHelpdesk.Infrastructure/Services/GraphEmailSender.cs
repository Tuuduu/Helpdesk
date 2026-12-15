using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using BishreltHelpdesk.Application.DTOs.Settings;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Identity.Client;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>Имэйл хүлээн авагч</summary>
public readonly record struct EmailRecipient(string Address, string? Name = null);

/// <summary>
/// Microsoft 365 (Graph API) -аар имэйл илгээх — app-only (client credentials).
///
/// Яагаад SMTP биш вэ: Exchange Online дахь SMTP AUTH-ийн Basic authentication
/// 2026 оны 12-р сарын эцсээр анхдагчаар унтарч, 2027 онд бүрмөсөн хаагдана.
/// Graph нь нууц үг хадгалах шаардлагагүй, орчин үеийн зөв арга.
///
/// Тохиргоо: ExternalNotifications:Graph:{ Enabled, TenantId, ClientId,
/// ClientSecret, SenderMailbox }
///
/// SenderMailbox нь хайрцгийн үндсэн хаяг эсвэл түүний alias байж болно
/// (жишээ: backup@ хайрцгийн it-support@ alias). Alias-аар илгээхэд "From"
/// талбарт alias харагдахын тулд Exchange Online-д SendFromAliasEnabled асаалттай
/// байх ёстой — эс бөгөөс Exchange үндсэн хаягаар сольж илгээнэ.
///
/// АНХААР: Entra дээр Mail.Send (Application) эрх нь анхдагчаар БҮХ хайрцгаас
/// илгээх эрх өгдөг. Exchange талд App RBAC (эсвэл ApplicationAccessPolicy)-оор
/// зөвхөн SenderMailbox руу хязгаарлах ёстой.
/// </summary>
public class GraphEmailSender
{
    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger _logger;

    // Токеныг MSAL дотооддоо кэшлэдэг тул клиентийг дахин ашиглана
    private static IConfidentialClientApplication? _app;
    private static string? _appKey;
    private static readonly SemaphoreSlim AppLock = new(1, 1);

    public GraphEmailSender(
        IConfiguration config, IHttpClientFactory httpFactory, ILogger logger)
    {
        _config = config;
        _httpFactory = httpFactory;
        _logger = logger;
    }

    private string? TenantId => _config["ExternalNotifications:Graph:TenantId"];
    private string? ClientId => _config["ExternalNotifications:Graph:ClientId"];
    private string? ClientSecret => _config["ExternalNotifications:Graph:ClientSecret"];

    /// <summary>Илгээгч хайрцаг (эсвэл түүний alias)</summary>
    public string? Sender => _config["ExternalNotifications:Graph:SenderMailbox"]?.Trim();

    public bool IsEnabled =>
        _config.GetValue<bool>("ExternalNotifications:Graph:Enabled")
        && !string.IsNullOrWhiteSpace(TenantId)
        && !string.IsNullOrWhiteSpace(ClientId)
        && !string.IsNullOrWhiteSpace(ClientSecret)
        && !string.IsNullOrWhiteSpace(Sender);

    /// <summary>Нэг имэйлийг нэг буюу хэд хэдэн хүлээн авагчид (To) илгээнэ</summary>
    public async Task<ChannelSendResult> SendAsync(
        IReadOnlyCollection<EmailRecipient> to, string subject, string htmlBody,
        CancellationToken ct = default)
    {
        if (!IsEnabled) return ChannelSendResult.Failure("Graph имэйл тохируулаагүй байна");
        if (to.Count == 0) return ChannelSendResult.Failure("Хүлээн авагч алга");

        try
        {
            var token = await GetTokenAsync(ct);
            if (token == null) return ChannelSendResult.Failure("Graph токен авч чадсангүй");

            // "From"-д SenderMailbox-ыг тодорхой заана — alias-аар илгээх үед
            // (SendFromAliasEnabled) хүлээн авагчид alias харагдана.
            var first = await PostAsync(token, to, subject, htmlBody, includeFrom: true, ct);
            if (first.Ok) return first;

            // Зарим тохиргоонд "from" заасан нь send-as эрхийн алдаа өгдөг —
            // тэр үед хайрцгийн анхдагч хаягаар дахин оролдоно.
            if (first.Status is HttpStatusCode.Forbidden or HttpStatusCode.BadRequest)
            {
                var second = await PostAsync(token, to, subject, htmlBody, includeFrom: false, ct);
                if (second.Ok)
                {
                    _logger.LogWarning(
                        "Graph: \"from\"={Sender} зааж илгээж чадсангүй ({Detail}) — хайрцгийн анхдагч хаягаар илгээлээ",
                        Sender, first.Detail);
                    return second;
                }
            }

            _logger.LogWarning("Graph sendMail амжилтгүй: {Detail}", first.Detail);
            return first;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Graph-аар имэйл илгээхэд алдаа ({Count} хүлээн авагч)", to.Count);
            return ChannelSendResult.Failure(Truncate(ex.Message, 300));
        }
    }

    private sealed class GraphResult : ChannelSendResult
    {
        public HttpStatusCode Status { get; init; }
    }

    private async Task<GraphResult> PostAsync(
        string token, IReadOnlyCollection<EmailRecipient> to, string subject, string htmlBody,
        bool includeFrom, CancellationToken ct)
    {
        var message = new Dictionary<string, object?>
        {
            ["subject"] = subject,
            ["body"] = new { contentType = "HTML", content = htmlBody },
            ["toRecipients"] = to
                .Select(r => new
                {
                    emailAddress = new { address = r.Address, name = r.Name ?? r.Address },
                })
                .ToArray(),
        };
        if (includeFrom)
            message["from"] = new { emailAddress = new { address = Sender } };

        var payload = new Dictionary<string, object?>
        {
            ["message"] = message,
            ["saveToSentItems"] = false,
        };

        var client = _httpFactory.CreateClient("graph-mail");
        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"https://graph.microsoft.com/v1.0/users/{Uri.EscapeDataString(Sender!)}/sendMail")
        {
            Content = new StringContent(
                JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json"),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(30));

        using var response = await client.SendAsync(request, timeout.Token);
        if (response.IsSuccessStatusCode)
            return new GraphResult
            {
                Ok = true,
                Status = response.StatusCode,
                Detail = $"Microsoft 365 ({Sender}) → {to.Count} хаяг",
            };

        var body = await response.Content.ReadAsStringAsync(timeout.Token);
        return new GraphResult
        {
            Ok = false,
            Status = response.StatusCode,
            Detail = $"Graph {(int)response.StatusCode}: {DescribeError(body)}",
        };
    }

    /// <summary>Graph-ийн алдааны хариунаас код + тайлбарыг гаргана</summary>
    private static string DescribeError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var error))
            {
                var code = error.TryGetProperty("code", out var c) ? c.GetString() : null;
                var msg = error.TryGetProperty("message", out var m) ? m.GetString() : null;
                return Truncate($"{code}: {msg}", 300);
            }
        }
        catch (JsonException)
        {
            // JSON биш хариу — түүхийгээр нь
        }
        return Truncate(body, 300);
    }

    private async Task<string?> GetTokenAsync(CancellationToken ct)
    {
        // Нууц үг сольсон тохиолдолд шинэ клиент үүсгэхийн тулд secret-ийг ч
        // түлхүүрт оруулна (утгыг нь бүтнээр биш, хэшээр)
        var key = $"{TenantId}|{ClientId}|{ClientSecret?.GetHashCode()}";
        if (_app == null || _appKey != key)
        {
            await AppLock.WaitAsync(ct);
            try
            {
                if (_app == null || _appKey != key)
                {
                    _app = ConfidentialClientApplicationBuilder
                        .Create(ClientId)
                        .WithClientSecret(ClientSecret)
                        .WithAuthority($"https://login.microsoftonline.com/{TenantId}")
                        .Build();
                    _appKey = key;
                }
            }
            finally
            {
                AppLock.Release();
            }
        }

        // MSAL нь токеныг дотооддоо кэшлэн, хугацаа дуусахад автоматаар шинэчилнэ
        var result = await _app.AcquireTokenForClient(
            new[] { "https://graph.microsoft.com/.default" }).ExecuteAsync(ct);
        return result?.AccessToken;
    }

    private static string Truncate(string s, int max) =>
        s.Length <= max ? s : s[..max] + "…";
}
