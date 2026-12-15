using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using BishreltHelpdesk.Application.DTOs.Settings;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Гадаад мэдэгдэл: имэйл (Microsoft 365 Graph → SMTP нөөц) + Teams.
///
/// Хоёр төрлийн мэдэгдэл бий:
///  - ХУВИЙН (SendAsync): нэг хүнд чиглэсэн — тухайн хүний имэйл рүү
///    (+ тохируулсан бол Teams-ийн хувийн урсгал).
///  - НИЙТИЙН (SendGroupAsync): шинэ тикет, хариу өгөөгүй тикет, серверийн өрөө —
///    Teams-ийн групп чатад НЭГ карт + жагсаалтын хаягууд руу НЭГ имэйл.
///    (Өмнө нь админ бүрээр давтан илгээдэг байсныг ингэж нэгтгэв.)
///
/// Юуг, хаашаа илгээхийг SuperAdmin "Тохиргоо → Мэдэгдэл" хэсгээс удирдана
/// (INotificationSettingsStore). Нууц мэдээлэл (Graph secret) appsettings-д үлдэнэ.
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
    private static readonly TimeSpan TeamsTimeout = TimeSpan.FromSeconds(20);

    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<ExternalNotifier> _logger;
    private readonly INotificationSettingsStore _settings;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly GraphEmailSender _graph;

    public ExternalNotifier(
        IConfiguration config,
        IHttpClientFactory httpFactory,
        ILogger<ExternalNotifier> logger,
        INotificationSettingsStore settings,
        IServiceScopeFactory scopeFactory)
    {
        _config = config;
        _httpFactory = httpFactory;
        _logger = logger;
        _settings = settings;
        _scopeFactory = scopeFactory;
        _graph = new GraphEmailSender(config, httpFactory, logger);
    }

    // ── Хувийн мэдэгдэл ─────────────────────────────────────────────
    public async Task SendAsync(
        string recipientEmail,
        string recipientName,
        string title,
        string message,
        string? linkPath = null)
    {
        try
        {
            var link = BuildLink(linkPath);
            var settings = await _settings.GetAsync();

            // Сувгууд бие даан — нэг нь унасан ч нөгөө нь явна
            var tasks = new List<Task>();

            if (settings.EmailEnabled && settings.EmailPersonal
                && !string.IsNullOrWhiteSpace(recipientEmail))
            {
                var html = BuildEmailHtml(
                    heading: null, greetingName: recipientName, message, facts: null,
                    link, linkLabel: null, NotificationTone.Info);
                tasks.Add(SendMailAsync(
                    new[] { new EmailRecipient(recipientEmail, recipientName) },
                    $"[Helpdesk] {title}", html, CancellationToken.None));
            }

            // Холбогдох хүн рүү шууд (Flow bot-оор чат мессеж) — тохируулсан бол
            var dmUrl = _config["ExternalNotifications:Teams:WorkflowUrl"];
            if (!string.IsNullOrWhiteSpace(dmUrl))
            {
                var card = BuildCard(title, message, facts: null, link, linkLabel: null, NotificationTone.Info);
                tasks.Add(PostWorkflowAsync(
                    dmUrl, card, recipientEmail, recipientName, title, message, link,
                    CancellationToken.None));
            }

            if (tasks.Count > 0) await Task.WhenAll(tasks);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Гадаад мэдэгдэл илгээхэд алдаа ({Title})", title);
        }
    }

    // ── Нийтийн мэдэгдэл (групп чат + жагсаалтын имэйл) ─────────────
    public async Task<GroupSendResult> SendGroupAsync(
        GroupEvent groupEvent, GroupNotification notification, CancellationToken ct = default)
    {
        var result = new GroupSendResult();
        try
        {
            var settings = await _settings.GetAsync(ct);
            var link = BuildLink(notification.LinkPath);

            var teamsOn = groupEvent switch
            {
                GroupEvent.NewTicket => settings.TeamsNewTicket,
                GroupEvent.UnansweredTicket => settings.TeamsUnanswered,
                GroupEvent.ServerRoom => settings.TeamsServerRoom,
                _ => false,
            };
            var emailOn = settings.EmailEnabled && groupEvent switch
            {
                GroupEvent.NewTicket => settings.EmailNewTicket,
                GroupEvent.UnansweredTicket => true, // онцлог нь өөрөө UnansweredEnabled-ээр удирдагдана
                GroupEvent.ServerRoom => settings.EmailServerRoom,
                _ => false,
            };

            var none = Task.FromResult<ChannelSendResult?>(null);
            var teamsTask = teamsOn ? SendGroupTeamsAsync(settings, notification, link, ct) : none;
            var emailTask = emailOn ? SendGroupEmailAsync(settings, groupEvent, notification, link, ct) : none;
            await Task.WhenAll(teamsTask, emailTask);

            result.Teams = await teamsTask;
            result.Email = await emailTask;

            if (result.Attempted)
                _logger.LogInformation(
                    "Нийтийн мэдэгдэл [{Event}] {Title} → Teams: {Teams}; имэйл: {Email}",
                    groupEvent, notification.Title, Describe(result.Teams), Describe(result.Email));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Нийтийн мэдэгдэл илгээхэд алдаа ({Title})", notification.Title);
        }
        return result;
    }

    private static string Describe(ChannelSendResult? r) =>
        r == null ? "унтраалттай" : r.Ok ? "илгээгдлээ" : $"АМЖИЛТГҮЙ ({r.Detail})";

    /// <summary>Групп чатын URL: Тохиргооноос, эс бөгөөс appsettings-ийн ChannelWorkflowUrl</summary>
    private string? ResolveGroupUrl(NotificationSettings settings)
    {
        if (!string.IsNullOrWhiteSpace(settings.TeamsGroupUrl)) return settings.TeamsGroupUrl.Trim();
        var fromConfig = _config["ExternalNotifications:Teams:ChannelWorkflowUrl"];
        return string.IsNullOrWhiteSpace(fromConfig) ? null : fromConfig.Trim();
    }

    private async Task<ChannelSendResult?> SendGroupTeamsAsync(
        NotificationSettings settings, GroupNotification n, string? link, CancellationToken ct)
    {
        var url = ResolveGroupUrl(settings);
        var legacyUrl = _config["ExternalNotifications:TeamsWebhookUrl"];

        ChannelSendResult? result = null;

        if (url != null)
        {
            var card = BuildCard(n.Title, n.Message, n.Facts, link, n.LinkLabel, n.Tone);
            result = await PostWorkflowAsync(
                url, card, recipientEmail: null, recipientName: null, n.Title, n.Message, link, ct);
        }

        // Хуучин Incoming Webhook — ажиллаж байвал (үр дүнд тооцохгүй)
        if (!string.IsNullOrWhiteSpace(legacyUrl))
        {
            var legacy = await PostLegacyWebhookAsync(legacyUrl, n.Title, n.Message, link, ct);
            result ??= legacy;
        }

        return result; // null = Teams тохируулаагүй
    }

    private async Task<ChannelSendResult?> SendGroupEmailAsync(
        NotificationSettings settings, GroupEvent groupEvent, GroupNotification n,
        string? link, CancellationToken ct)
    {
        IReadOnlyCollection<string> addresses =
            groupEvent == GroupEvent.UnansweredTicket && settings.UnansweredRecipients.Count > 0
                ? settings.UnansweredRecipients
                : settings.EmailRecipients;

        if (addresses.Count == 0)
            addresses = await GetDefaultRecipientsAsync(ct);

        if (addresses.Count == 0)
            return ChannelSendResult.Failure("Имэйл хүлээн авагч алга");

        var to = addresses.Select(a => new EmailRecipient(a)).ToList();
        var html = BuildEmailHtml(
            heading: n.Title, greetingName: null, n.Message, n.Facts, link, n.LinkLabel, n.Tone);
        return await SendMailAsync(to, $"[Helpdesk] {StripMarker(n.Title)}", html, ct);
    }

    /// <summary>Гарчгийн эхний "⚠ " тэмдгийг имэйлийн сэдвээс хасна (зарим клиент буруу харуулдаг)</summary>
    private static string StripMarker(string title) => title.TrimStart('⚠', '✅', ' ');

    public async Task<List<string>> GetDefaultRecipientsAsync(CancellationToken ct = default)
    {
        try
        {
            // Background service болон fire-and-forget дуудлагаас ч аюулгүй байхын
            // тулд өөрийн scope нээнэ (дуудагчийн DbContext-ийг хуваалцахгүй)
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var emails = await db.Users.AsNoTracking()
                .Where(u => u.IsActive
                    && (u.Role == UserRole.Admin || u.Role == UserRole.SuperAdmin)
                    && u.Email != "")
                .OrderBy(u => u.Email)
                .Select(u => u.Email)
                .ToListAsync(ct);
            return emails.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Имэйл хүлээн авагчдын (админуудын) жагсаалтыг авч чадсангүй");
            return new List<string>();
        }
    }

    // ── Туршилт ─────────────────────────────────────────────────────
    public async Task<ChannelSendResult> TestTeamsAsync(string? urlOverride, CancellationToken ct = default)
    {
        var url = !string.IsNullOrWhiteSpace(urlOverride)
            ? urlOverride.Trim()
            : ResolveGroupUrl(await _settings.GetAsync(ct));
        if (url == null)
            return ChannelSendResult.Failure("Teams-ийн Workflow URL оруулаагүй байна");

        const string title = "✅ Helpdesk холболтын туршилт";
        const string message =
            "Энэ бол Бишрэлт Helpdesk-ээс илгээсэн туршилтын мэдэгдэл. "
            + "Тохиргоонд асаасан мэдэгдлүүд (шинэ тикет, серверийн өрөөний сэрэмжлэл) энэ чатад ирнэ.";
        var link = BuildLink("/settings");
        var card = BuildCard(title, message, facts: null, link, "Тохиргоо нээх", NotificationTone.Good);

        return await PostWorkflowAsync(
            url, card, recipientEmail: null, recipientName: null, title, message, link, ct);
    }

    public async Task<ChannelSendResult> TestEmailAsync(string toEmail, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
            return ChannelSendResult.Failure("Туршилтын имэйл очих хаяг алга");

        var info = GetEmailChannelInfo();
        if (!info.Configured)
            return ChannelSendResult.Failure(
                "Серверт имэйл илгээх суваг (Microsoft 365 Graph) тохируулаагүй байна");

        var html = BuildEmailHtml(
            heading: "Helpdesk имэйлийн туршилт",
            greetingName: null,
            message: "Энэ бол Бишрэлт Helpdesk-ээс илгээсэн туршилтын имэйл. "
                + "Үүнийг хүлээн авсан бол имэйл мэдэгдэл зөв ажиллаж байна.",
            facts: new[] { new KeyValuePair<string, string>("Илгээгч", info.Sender ?? "—") },
            link: BuildLink("/settings"),
            linkLabel: "Тохиргоо нээх",
            NotificationTone.Good);

        return await SendMailAsync(
            new[] { new EmailRecipient(toEmail.Trim()) },
            "[Helpdesk] Имэйлийн туршилт", html, ct);
    }

    public EmailChannelInfo GetEmailChannelInfo()
    {
        if (_graph.IsEnabled)
            return new EmailChannelInfo { Configured = true, Provider = "Graph", Sender = _graph.Sender };

        if (SmtpConfigured(out _, out var from))
            return new EmailChannelInfo { Configured = true, Provider = "SMTP", Sender = from };

        return new EmailChannelInfo { Configured = false };
    }

    private string? BuildLink(string? linkPath)
    {
        var baseUrl = _config["ExternalNotifications:PublicBaseUrl"]?.TrimEnd('/');
        return linkPath != null && !string.IsNullOrEmpty(baseUrl)
            ? $"{baseUrl}{linkPath}"
            : null;
    }

    // ── Имэйл: Graph (үндсэн) → SMTP (нөөц) ─────────────────────────
    private async Task<ChannelSendResult> SendMailAsync(
        IReadOnlyCollection<EmailRecipient> to, string subject, string html, CancellationToken ct)
    {
        if (to.Count == 0) return ChannelSendResult.Failure("Хүлээн авагч алга");

        ChannelSendResult? graphResult = null;

        if (_graph.IsEnabled)
        {
            graphResult = await _graph.SendAsync(to, subject, html, ct);
            if (graphResult.Ok)
                return ChannelSendResult.Success($"{_graph.Sender} → {to.Count} хаяг");
            _logger.LogWarning("Graph амжилтгүй — SMTP нөөц рүү шилжлээ ({Count} хаяг)", to.Count);
        }
        else if (_config.GetValue<bool>("ExternalNotifications:Graph:Enabled"))
        {
            // Enabled=true боловч талбар дутуу — чимээгүй алгасвал имэйл
            // яагаад ирэхгүй байгаа нь мэдэгдэхгүй тул тодорхой анхааруулна
            _logger.LogError(
                "Graph имэйл идэвхжсэн ч тохиргоо дутуу байна "
                + "(TenantId/ClientId/ClientSecret/SenderMailbox шалгана уу) — имэйл илгээгдэхгүй");
        }

        var smtpResult = await SendSmtpAsync(to, subject, html, ct);
        if (smtpResult != null) return smtpResult;

        return graphResult ?? ChannelSendResult.Failure(
            "Серверт имэйл илгээх суваг (Microsoft 365 Graph) тохируулаагүй байна");
    }

    private static string BuildEmailHtml(
        string? heading, string? greetingName, string message,
        IEnumerable<KeyValuePair<string, string>>? facts,
        string? link, string? linkLabel, NotificationTone tone)
    {
        var accent = tone switch
        {
            NotificationTone.Warning => "#d64545",
            NotificationTone.Good => "#2e9e6b",
            _ => "#4a47b8",
        };

        var body = new StringBuilder()
            .Append("<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1a1a2e;max-width:640px\">");

        if (!string.IsNullOrWhiteSpace(heading))
            body.Append($"<div style=\"border-left:4px solid {accent};padding:4px 0 4px 12px;margin:0 0 14px\">")
                .Append($"<div style=\"font-size:16px;font-weight:600\">{WebUtility.HtmlEncode(heading)}</div></div>");

        if (!string.IsNullOrWhiteSpace(greetingName))
            body.Append($"<p>Сайн байна уу, {WebUtility.HtmlEncode(greetingName)},</p>");

        body.Append($"<p>{EncodeMultiline(message)}</p>");

        var factList = facts?.ToList();
        if (factList is { Count: > 0 })
        {
            body.Append("<table style=\"border-collapse:collapse;margin:6px 0 12px;font-size:14px\">");
            foreach (var fact in factList)
                body.Append("<tr>")
                    .Append($"<td style=\"padding:3px 14px 3px 0;color:#6b6f85;vertical-align:top;white-space:nowrap\">{WebUtility.HtmlEncode(fact.Key)}</td>")
                    .Append($"<td style=\"padding:3px 0;vertical-align:top\">{EncodeMultiline(fact.Value)}</td>")
                    .Append("</tr>");
            body.Append("</table>");
        }

        if (link != null)
            body.Append($"<p><a href=\"{WebUtility.HtmlEncode(link)}\" style=\"color:#4a47b8\">")
                .Append(WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(linkLabel) ? "Системд нээж үзэх" : linkLabel))
                .Append("</a></p>");

        body.Append("<p style=\"color:#9094aa;font-size:12px\">Бишрэлт Helpdesk — автомат мэдэгдэл</p></div>");
        return body.ToString();
    }

    private static string EncodeMultiline(string text) =>
        WebUtility.HtmlEncode(text).Replace("\r\n", "\n").Replace("\n", "<br>");

    private bool SmtpConfigured(out string? host, out string? from)
    {
        host = _config["ExternalNotifications:Email:Host"];
        from = _config["ExternalNotifications:Email:From"];
        return _config.GetValue<bool>("ExternalNotifications:Email:Enabled")
            && !string.IsNullOrWhiteSpace(host)
            && !string.IsNullOrWhiteSpace(from);
    }

    /// <summary>SMTP тохируулаагүй бол null (оролдоогүй)</summary>
    private async Task<ChannelSendResult?> SendSmtpAsync(
        IReadOnlyCollection<EmailRecipient> to, string subject, string html, CancellationToken ct)
    {
        if (!SmtpConfigured(out var host, out var from)) return null;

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
                From = new MailAddress(from!, "Bishrelt Helpdesk"),
                Subject = subject,
                Body = html,
                IsBodyHtml = true,
            };
            foreach (var r in to)
                mail.To.Add(string.IsNullOrWhiteSpace(r.Name)
                    ? new MailAddress(r.Address)
                    : new MailAddress(r.Address, r.Name));

            await client.SendMailAsync(mail, ct);
            return ChannelSendResult.Success($"SMTP {from} → {to.Count} хаяг");
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SMTP имэйл илгээхэд алдаа ({Count} хаяг)", to.Count);
            return ChannelSendResult.Failure($"SMTP: {Truncate(ex.Message, 300)}");
        }
    }

    // ── Teams: Power Automate Workflow (Adaptive Card) ──────────────

    private static Dictionary<string, object?> BuildCard(
        string title, string message,
        IEnumerable<KeyValuePair<string, string>>? facts,
        string? link, string? linkLabel, NotificationTone tone)
    {
        var body = new List<object>
        {
            new Dictionary<string, object?>
            {
                ["type"] = "TextBlock",
                ["text"] = EscapeCardText(title),
                ["weight"] = "Bolder",
                ["size"] = "Medium",
                ["wrap"] = true,
                ["color"] = tone switch
                {
                    NotificationTone.Warning => "Attention",
                    NotificationTone.Good => "Good",
                    _ => "Default",
                },
            },
            new Dictionary<string, object?>
            {
                ["type"] = "TextBlock",
                ["text"] = EscapeCardText(message),
                ["wrap"] = true,
            },
        };

        var factList = facts?.ToList();
        if (factList is { Count: > 0 })
            body.Add(new Dictionary<string, object?>
            {
                ["type"] = "FactSet",
                ["facts"] = factList
                    .Select(f => new Dictionary<string, object?>
                    {
                        ["title"] = EscapeCardText(f.Key),
                        ["value"] = EscapeCardText(f.Value),
                    })
                    .ToArray(),
            });

        return new Dictionary<string, object?>
        {
            ["$schema"] = "http://adaptivecards.io/schemas/adaptive-card.json",
            ["type"] = "AdaptiveCard",
            ["version"] = "1.4",
            // Групп чатад картыг бүтэн өргөнөөр харуулна
            ["msteams"] = new Dictionary<string, object?> { ["width"] = "Full" },
            ["body"] = body,
            ["actions"] = link == null
                ? Array.Empty<object>()
                : new object[]
                {
                    new Dictionary<string, object?>
                    {
                        ["type"] = "Action.OpenUrl",
                        ["title"] = string.IsNullOrWhiteSpace(linkLabel) ? "Системд нээх" : linkLabel,
                        ["url"] = link,
                    },
                },
        };
    }

    /// <summary>
    /// Power Automate-ийн "When a Teams webhook request is received" trigger руу
    /// Adaptive Card илгээнэ. `recipient` талбарыг flow нь хэнд хүргэхээ
    /// тодорхойлоход ашиглана (хувь хүн рүү илгээх урсгалд; групп чатад хоосон).
    ///
    /// АНХААР: URL нь өөрөө нууц (гарын үсэгтэй) тул логт бичихгүй.
    /// </summary>
    private async Task<ChannelSendResult> PostWorkflowAsync(
        string url, Dictionary<string, object?> card,
        string? recipientEmail, string? recipientName,
        string title, string message, string? link, CancellationToken ct)
    {
        try
        {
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
                        ["contentUrl"] = null,
                        ["content"] = card,
                    },
                },
            };

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TeamsTimeout);

            var client = _httpFactory.CreateClient("teams-workflow");
            using var content = new StringContent(
                JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            using var res = await client.PostAsync(url, content, timeout.Token);
            if (res.IsSuccessStatusCode)
                return ChannelSendResult.Success($"Teams хүлээн авлаа (HTTP {(int)res.StatusCode})");

            var body = await res.Content.ReadAsStringAsync(timeout.Token);
            _logger.LogWarning(
                "Teams workflow {Status} буцаалаа: {Body}", (int)res.StatusCode, Truncate(body, 300));
            return ChannelSendResult.Failure(
                $"Teams HTTP {(int)res.StatusCode} буцаалаа: {Truncate(body, 200)}");
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            _logger.LogWarning("Teams workflow {Seconds} секундэд хариу өгсөнгүй", TeamsTimeout.TotalSeconds);
            return ChannelSendResult.Failure(
                $"Teams {TeamsTimeout.TotalSeconds:0} секундэд хариу өгсөнгүй");
        }
        catch (Exception ex)
        {
            // ex.Message-д URL орж болзошгүй тул логт зөвхөн төрлийг нь бичнэ
            _logger.LogWarning("Teams workflow мэдэгдэл илгээхэд алдаа: {Type}", ex.GetType().Name);
            return ChannelSendResult.Failure(
                $"Teams руу холбогдож чадсангүй ({ex.GetType().Name}) — URL болон серверийн интернэт холболтыг шалгана уу");
        }
    }

    /// <summary>
    /// Adaptive Card / MessageCard-ийн TextBlock нь markdown-ыг тайлдаг тул
    /// хэрэглэгчийн оруулсан текст (тикетийн гарчиг гэх мэт) нуугдмал холбоос
    /// ("[дар](http://…)") нэвтрүүлэхээс сэргийлнэ.
    ///
    /// Тэмдэгт бүрийг "\"-аар тусгаарладаггүй: Teams-ийн гар утасны апп "\"-ыг
    /// тэр чигээр нь харуулдаг тохиолдол байдаг ("(яаралтай)" → "\(яаралтай\)").
    /// Оронд нь холбоосын бичлэгийг ("](", "][", "]:") үл үзэгдэх зайгаар тасална.
    /// Тод/налуу зэрэг формат нь аюулгүй тул хэвээр үлдээнэ.
    /// </summary>
    internal static string EscapeCardText(string? text)
    {
        if (string.IsNullOrEmpty(text)) return string.Empty;
        var sb = new StringBuilder(text.Length + 8);
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];

            // "\" нь дараагийн цэг тэмдэгтийг "идэхээс" сэргийлнэ (\\server\share зэрэг зам)
            if (c == '\\' && i + 1 < text.Length && IsAsciiPunctuation(text[i + 1]))
            {
                sb.Append("\\\\");
                continue;
            }

            sb.Append(c);
            if (c == ']') sb.Append('\u200B'); // zero-width space: "](url)" холбоос болохгүй
        }
        return sb.ToString();
    }

    private static bool IsAsciiPunctuation(char c) =>
        c is (>= '!' and <= '/') or (>= ':' and <= '@') or (>= '[' and <= '`') or (>= '{' and <= '~');

    /// <summary>Хуучин MessageCard (Office 365 Connector) — зөвхөн нөөц</summary>
    private async Task<ChannelSendResult> PostLegacyWebhookAsync(
        string url, string title, string message, string? link, CancellationToken ct)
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
                        ["activityTitle"] = $"**{EscapeCardText(title)}**",
                        ["text"] = EscapeCardText(message),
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

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TeamsTimeout);

            var client = _httpFactory.CreateClient("teams-webhook");
            using var content = new StringContent(
                JsonSerializer.Serialize(card), Encoding.UTF8, "application/json");
            using var res = await client.PostAsync(url, content, timeout.Token);
            if (res.IsSuccessStatusCode)
                return ChannelSendResult.Success($"Teams webhook (HTTP {(int)res.StatusCode})");

            _logger.LogWarning("Teams (хуучин webhook) {Status} буцаалаа", (int)res.StatusCode);
            return ChannelSendResult.Failure($"Teams webhook HTTP {(int)res.StatusCode}");
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning("Teams (хуучин webhook) мэдэгдэл илгээхэд алдаа: {Type}", ex.GetType().Name);
            return ChannelSendResult.Failure($"Teams webhook: {ex.GetType().Name}");
        }
    }

    private static string Truncate(string s, int max) =>
        s.Length <= max ? s : s[..max] + "…";
}
