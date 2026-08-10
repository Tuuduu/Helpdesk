using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using BishreltHelpdesk.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Гадаад мэдэгдэл: имэйл (Microsoft 365 Graph → SMTP нөөц) + Teams.
///
/// Имэйл: Graph (app-only) нь үндсэн зам. SMTP нь зөвхөн нөөц бөгөөд
/// Exchange Online дахь Basic auth 2026 оны эцсээр анхдагчаар унтрах тул
/// түр зуурынх гэж үзнэ.
///
/// Teams: Power Automate Workflow (HTTP trigger) руу Adaptive Card илгээнэ.
/// Хуучин "Incoming Webhook" (Office 365 Connectors)-ийг Microsoft 2026-05-д
/// унтраасан тул зөвхөн ажиллаж байвал нөөц болгон үлдээв.
///
/// Тохируулаагүй суваг чимээгүй алгасна; алдаа үндсэн үйлдлийг унагахгүй.
/// </summary>
public class ExternalNotifier : IExternalNotifier
{
    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<ExternalNotifier> _logger;
    private readonly GraphEmailSender _graph;

    public ExternalNotifier(
        IConfiguration config,
        IHttpClientFactory httpFactory,
        ILogger<ExternalNotifier> logger)
    {
        _config = config;
        _httpFactory = httpFactory;
        _logger = logger;
        _graph = new GraphEmailSender(config, httpFactory, logger);
    }

    public async Task SendAsync(
        string recipientEmail,
        string recipientName,
        string title,
        string message,
        string? linkPath = null)
    {
        var baseUrl = _config["ExternalNotifications:PublicBaseUrl"]?.TrimEnd('/');
        var link = linkPath != null && !string.IsNullOrEmpty(baseUrl)
            ? $"{baseUrl}{linkPath}"
            : null;

        // Сувгууд бие даан — нэг нь унасан ч нөгөө нь явна
        await Task.WhenAll(
            SendEmailAsync(recipientEmail, recipientName, title, message, link),
            SendTeamsAsync(recipientEmail, recipientName, title, message, link));
    }

    // ── Имэйл: Graph (үндсэн) → SMTP (нөөц) ─────────────────────────
    private async Task SendEmailAsync(
        string toEmail, string toName, string title, string message, string? link)
    {
        if (string.IsNullOrWhiteSpace(toEmail)) return;

        var subject = $"[Helpdesk] {title}";
        var html = BuildEmailHtml(toName, message, link);

        if (_graph.IsEnabled)
        {
            var sent = await _graph.SendAsync(toEmail, toName, subject, html);
            if (sent) return;
            _logger.LogWarning("Graph амжилтгүй — SMTP нөөц рүү шилжлээ ({Email})", toEmail);
        }
        else if (_config.GetValue<bool>("ExternalNotifications:Graph:Enabled"))
        {
            // Enabled=true боловч талбар дутуу — чимээгүй алгасвал имэйл
            // яагаад ирэхгүй байгаа нь мэдэгдэхгүй тул тодорхой анхааруулна
            _logger.LogError(
                "Graph имэйл идэвхжсэн ч тохиргоо дутуу байна "
                + "(TenantId/ClientId/ClientSecret/SenderMailbox шалгана уу) — имэйл илгээгдэхгүй");
        }

        await SendSmtpAsync(toEmail, toName, subject, html);
    }

    private static string BuildEmailHtml(string toName, string message, string? link)
    {
        var body = new StringBuilder()
            .Append("<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1a1a2e\">")
            .Append($"<p>Сайн байна уу, {WebUtility.HtmlEncode(toName)},</p>")
            .Append($"<p>{WebUtility.HtmlEncode(message)}</p>");
        if (link != null)
            body.Append($"<p><a href=\"{link}\" style=\"color:#4a47b8\">Системд нээж үзэх</a></p>");
        body.Append("<p style=\"color:#9094aa;font-size:12px\">Бишрэлт Helpdesk — автомат мэдэгдэл</p></div>");
        return body.ToString();
    }

    private async Task SendSmtpAsync(
        string toEmail, string toName, string subject, string html)
    {
        var enabled = _config.GetValue<bool>("ExternalNotifications:Email:Enabled");
        var host = _config["ExternalNotifications:Email:Host"];
        var from = _config["ExternalNotifications:Email:From"];
        if (!enabled || string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            return;

        try
        {
            var port = _config.GetValue<int?>("ExternalNotifications:Email:Port") ?? 587;
            var user = _config["ExternalNotifications:Email:User"];
            var pass = _config["ExternalNotifications:Email:Password"];

            using var client = new SmtpClient(host, port)
            {
                EnableSsl = true,
                Credentials = string.IsNullOrEmpty(user)
                    ? CredentialCache.DefaultNetworkCredentials
                    : new NetworkCredential(user, pass),
            };

            using var mail = new MailMessage
            {
                From = new MailAddress(from, "Bishrelt Helpdesk"),
                Subject = subject,
                Body = html,
                IsBodyHtml = true,
            };
            mail.To.Add(new MailAddress(toEmail, toName));

            await client.SendMailAsync(mail);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SMTP имэйл илгээхэд алдаа ({Email})", toEmail);
        }
    }

    // ── Teams: Power Automate Workflow (Adaptive Card) ──────────────
    private async Task SendTeamsAsync(
        string recipientEmail, string recipientName, string title, string message, string? link)
    {
        var dmUrl = _config["ExternalNotifications:Teams:WorkflowUrl"];
        var channelUrl = _config["ExternalNotifications:Teams:ChannelWorkflowUrl"];
        var legacyUrl = _config["ExternalNotifications:TeamsWebhookUrl"];

        var tasks = new List<Task>();

        // Холбогдох хүн рүү шууд (Flow bot-оор чат мессеж)
        if (!string.IsNullOrWhiteSpace(dmUrl))
            tasks.Add(PostWorkflowAsync(dmUrl, recipientEmail, recipientName, title, message, link));

        // Багийн суваг руу (нийтийн мэдээлэл)
        if (!string.IsNullOrWhiteSpace(channelUrl))
            tasks.Add(PostWorkflowAsync(channelUrl, recipientEmail, recipientName, title, message, link));

        // Хуучин Incoming Webhook — ажиллаж байвал
        if (!string.IsNullOrWhiteSpace(legacyUrl))
            tasks.Add(PostLegacyWebhookAsync(legacyUrl, recipientName, title, message, link));

        if (tasks.Count > 0) await Task.WhenAll(tasks);
    }

    /// <summary>
    /// Power Automate-ийн "When a Teams webhook request is received" trigger руу
    /// Adaptive Card илгээнэ. `recipient` талбарыг flow нь хэнд хүргэхээ
    /// тодорхойлоход ашиглана (хувь хүн рүү илгээх урсгалд).
    /// </summary>
    private async Task PostWorkflowAsync(
        string url, string recipientEmail, string recipientName,
        string title, string message, string? link)
    {
        try
        {
            var card = new Dictionary<string, object?>
            {
                ["$schema"] = "http://adaptivecards.io/schemas/adaptive-card.json",
                ["type"] = "AdaptiveCard",
                ["version"] = "1.4",
                ["body"] = new object[]
                {
                    new Dictionary<string, object?>
                    {
                        ["type"] = "TextBlock",
                        ["text"] = EscapeCardText(title),
                        ["weight"] = "Bolder",
                        ["size"] = "Medium",
                        ["wrap"] = true,
                    },
                    new Dictionary<string, object?>
                    {
                        ["type"] = "TextBlock",
                        ["text"] = EscapeCardText(message),
                        ["wrap"] = true,
                    },
                },
                ["actions"] = link == null
                    ? Array.Empty<object>()
                    : new object[]
                    {
                        new Dictionary<string, object?>
                        {
                            ["type"] = "Action.OpenUrl",
                            ["title"] = "Системд нээх",
                            ["url"] = link,
                        },
                    },
            };

            var payload = new Dictionary<string, object?>
            {
                // Flow дотор ашиглах энгийн талбарууд
                ["recipient"] = recipientEmail,
                ["recipientName"] = recipientName,
                ["title"] = title,
                ["message"] = message,
                ["link"] = link,
                // Teams-ийн стандарт хавсралт хэлбэр
                ["type"] = "message",
                ["attachments"] = new object[]
                {
                    new Dictionary<string, object?>
                    {
                        ["contentType"] = "application/vnd.microsoft.card.adaptive",
                        ["content"] = card,
                    },
                },
            };

            var client = _httpFactory.CreateClient("teams-workflow");
            var content = new StringContent(
                JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            var res = await client.PostAsync(url, content);
            if (!res.IsSuccessStatusCode)
                _logger.LogWarning("Teams workflow {Status} буцаалаа", res.StatusCode);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Teams workflow мэдэгдэл илгээхэд алдаа");
        }
    }

    /// <summary>
    /// Adaptive Card / MessageCard-ийн TextBlock нь markdown-ыг тайлдаг тул
    /// хэрэглэгчийн оруулсан текст (тикетийн гарчиг гэх мэт) холбоос/формат
    /// нэвтрүүлэхээс сэргийлж тусгаарлана.
    /// </summary>
    private static string EscapeCardText(string? text)
    {
        if (string.IsNullOrEmpty(text)) return string.Empty;
        var sb = new StringBuilder(text.Length + 16);
        foreach (var c in text)
        {
            // Markdown-ы утга агуулсан тэмдэгтүүдийг зайлуулна
            if (c is '[' or ']' or '(' or ')' or '*' or '_' or '`' or '#' or '\\' or '~' or '|')
                sb.Append('\\');
            sb.Append(c);
        }
        return sb.ToString();
    }

    /// <summary>Хуучин MessageCard (Office 365 Connector) — зөвхөн нөөц</summary>
    private async Task PostLegacyWebhookAsync(
        string url, string recipientName, string title, string message, string? link)
    {
        try
        {
            var card = new Dictionary<string, object?>
            {
                ["@type"] = "MessageCard",
                ["@context"] = "http://schema.org/extensions",
                ["themeColor"] = "4a47b8",
                ["summary"] = title,
                ["sections"] = new[]
                {
                    new Dictionary<string, object?>
                    {
                        ["activityTitle"] = $"**{title}**",
                        ["activitySubtitle"] = $"Хүлээн авагч: {recipientName}",
                        ["text"] = message,
                    },
                },
                ["potentialAction"] = link == null
                    ? Array.Empty<object>()
                    : new object[]
                    {
                        new Dictionary<string, object?>
                        {
                            ["@type"] = "OpenUri",
                            ["name"] = "Системд нээх",
                            ["targets"] = new[]
                            {
                                new Dictionary<string, string> { ["os"] = "default", ["uri"] = link },
                            },
                        },
                    },
            };

            var client = _httpFactory.CreateClient("teams-webhook");
            var content = new StringContent(
                JsonSerializer.Serialize(card), Encoding.UTF8, "application/json");
            var res = await client.PostAsync(url, content);
            if (!res.IsSuccessStatusCode)
                _logger.LogWarning("Teams (хуучин webhook) {Status} буцаалаа", res.StatusCode);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Teams (хуучин webhook) мэдэгдэл илгээхэд алдаа");
        }
    }
}
