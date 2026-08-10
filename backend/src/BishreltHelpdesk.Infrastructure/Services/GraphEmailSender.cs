using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Identity.Client;

namespace BishreltHelpdesk.Infrastructure.Services;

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
    private string? Sender => _config["ExternalNotifications:Graph:SenderMailbox"];

    public bool IsEnabled =>
        _config.GetValue<bool>("ExternalNotifications:Graph:Enabled")
        && !string.IsNullOrWhiteSpace(TenantId)
        && !string.IsNullOrWhiteSpace(ClientId)
        && !string.IsNullOrWhiteSpace(ClientSecret)
        && !string.IsNullOrWhiteSpace(Sender);

    public async Task<bool> SendAsync(
        string toEmail, string toName, string subject, string htmlBody)
    {
        if (!IsEnabled || string.IsNullOrWhiteSpace(toEmail)) return false;

        try
        {
            var token = await GetTokenAsync();
            if (token == null) return false;

            var payload = new
            {
                message = new
                {
                    subject,
                    body = new { contentType = "HTML", content = htmlBody },
                    toRecipients = new[]
                    {
                        new { emailAddress = new { address = toEmail, name = toName } },
                    },
                },
                saveToSentItems = false,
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

            var response = await client.SendAsync(request);
            if (response.IsSuccessStatusCode) return true;

            var body = await response.Content.ReadAsStringAsync();
            _logger.LogWarning(
                "Graph sendMail {Status}: {Body}", response.StatusCode, Truncate(body, 400));
            return false;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Graph-аар имэйл илгээхэд алдаа ({Email})", toEmail);
            return false;
        }
    }

    private async Task<string?> GetTokenAsync()
    {
        // Нууц үг сольсон тохиолдолд шинэ клиент үүсгэхийн тулд secret-ийг ч
        // түлхүүрт оруулна (утгыг нь бүтнээр биш, хэшээр)
        var key = $"{TenantId}|{ClientId}|{ClientSecret?.GetHashCode()}";
        if (_app == null || _appKey != key)
        {
            await AppLock.WaitAsync();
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
            new[] { "https://graph.microsoft.com/.default" }).ExecuteAsync();
        return result?.AccessToken;
    }

    private static string Truncate(string s, int max) =>
        s.Length <= max ? s : s[..max] + "…";
}
