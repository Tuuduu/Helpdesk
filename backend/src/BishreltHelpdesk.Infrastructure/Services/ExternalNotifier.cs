using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using BishreltHelpdesk.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Outlook (SMTP) имэйл + Teams (Incoming Webhook) мэдэгдэл.
/// appsettings-ийн "ExternalNotifications" хэсгээр удирдана;
/// тохиргоогүй суваг чимээгүй алгасна, алдаа үндсэн үйлдлийг унагахгүй.
/// </summary>
public class ExternalNotifier : IExternalNotifier
{
    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<ExternalNotifier> _logger;

    public ExternalNotifier(
        IConfiguration config,
        IHttpClientFactory httpFactory,
        ILogger<ExternalNotifier> logger)
    {
        _config = config;
        _httpFactory = httpFactory;
        _logger = logger;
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

        // Хоёр сувгийг зэрэг, бие даасан алдааны хамгаалалттайгаар
        await Task.WhenAll(
            SendEmailAsync(recipientEmail, recipientName, title, message, link),
            SendTeamsAsync(recipientName, title, message, link));
    }

    // ── Outlook / SMTP ──────────────────────────────────────────────
    private async Task SendEmailAsync(
        string toEmail, string toName, string title, string message, string? link)
    {
        var enabled = _config.GetValue<bool>("ExternalNotifications:Email:Enabled");
        var host = _config["ExternalNotifications:Email:Host"];
        var from = _config["ExternalNotifications:Email:From"];
        if (!enabled || string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from)
            || string.IsNullOrWhiteSpace(toEmail))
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

            var body = new StringBuilder()
                .Append("<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1a1a2e\">")
                .Append($"<p>Сайн байна уу, {WebUtility.HtmlEncode(toName)},</p>")
                .Append($"<p>{WebUtility.HtmlEncode(message)}</p>");
            if (link != null)
                body.Append($"<p><a href=\"{link}\" style=\"color:#4a47b8\">Системд нээж үзэх</a></p>");
            body.Append("<p style=\"color:#9094aa;font-size:12px\">Бишрэлт Helpdesk — автомат мэдэгдэл</p></div>");

            using var mail = new MailMessage
            {
                From = new MailAddress(from, "Bishrelt Helpdesk"),
                Subject = $"[Helpdesk] {title}",
                Body = body.ToString(),
                IsBodyHtml = true,
            };
            mail.To.Add(new MailAddress(toEmail, toName));

            await client.SendMailAsync(mail);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Имэйл мэдэгдэл илгээхэд алдаа ({Email})", toEmail);
        }
    }

    // ── Teams Incoming Webhook ──────────────────────────────────────
    private async Task SendTeamsAsync(
        string recipientName, string title, string message, string? link)
    {
        var webhookUrl = _config["ExternalNotifications:TeamsWebhookUrl"];
        if (string.IsNullOrWhiteSpace(webhookUrl)) return;

        try
        {
            // MessageCard формат — Teams Incoming Webhook-ийн стандарт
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
            var res = await client.PostAsync(webhookUrl, content);
            if (!res.IsSuccessStatusCode)
                _logger.LogWarning("Teams webhook {Status} буцаалаа", res.StatusCode);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Teams мэдэгдэл илгээхэд алдаа");
        }
    }
}
