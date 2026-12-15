using System.Net;
using System.Net.Mail;
using BishreltHelpdesk.API.Authorization;
using BishreltHelpdesk.Application.DTOs.Common;
using BishreltHelpdesk.Application.DTOs.Settings;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Interfaces;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Controllers;

/// <summary>
/// Тохиргоо → Мэдэгдэл: Teams групп чат болон имэйл мэдэгдлийн тохиргоо
/// (хаашаа, юуг илгээх; хариу өгөөгүй тикетийн сануулгын хугацаа). Зөвхөн SuperAdmin.
/// </summary>
[ApiController]
[Route("api/settings/notifications")]
[Authorize(Policy = Policies.SuperAdminOnly)]
public class NotificationSettingsController : ControllerBase
{
    private const int MaxUrlLength = 2000;

    private readonly INotificationSettingsStore _store;
    private readonly IExternalNotifier _external;
    private readonly ICurrentUserService _currentUser;
    private readonly AppDbContext _db;
    private readonly IWebHostEnvironment _env;

    public NotificationSettingsController(
        INotificationSettingsStore store,
        IExternalNotifier external,
        ICurrentUserService currentUser,
        AppDbContext db,
        IWebHostEnvironment env)
    {
        _store = store;
        _external = external;
        _currentUser = currentUser;
        _db = db;
        _env = env;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var settings = await _store.GetAsync(ct);
        return Ok(ApiResponse<NotificationSettingsResponse>.Ok(await BuildResponseAsync(settings, ct)));
    }

    [HttpPut]
    public async Task<IActionResult> Update([FromBody] NotificationSettings request, CancellationToken ct)
    {
        var settings = new NotificationSettings
        {
            TeamsGroupUrl = string.IsNullOrWhiteSpace(request.TeamsGroupUrl) ? null : request.TeamsGroupUrl.Trim(),
            TeamsNewTicket = request.TeamsNewTicket,
            TeamsUnanswered = request.TeamsUnanswered,
            TeamsServerRoom = request.TeamsServerRoom,
            EmailEnabled = request.EmailEnabled,
            EmailRecipients = NormalizeEmails(request.EmailRecipients),
            EmailNewTicket = request.EmailNewTicket,
            EmailServerRoom = request.EmailServerRoom,
            EmailPersonal = request.EmailPersonal,
            UnansweredEnabled = request.UnansweredEnabled,
            UnansweredMinutes = request.UnansweredMinutes,
            UnansweredRecipients = NormalizeEmails(request.UnansweredRecipients),
        };

        var error = Validate(settings);
        if (error != null)
            return BadRequest(ApiResponse<object>.Fail(error));

        settings.UpdatedBy = await CurrentUserNameAsync(ct);
        settings.UpdatedAt = DateTime.UtcNow;

        await _store.SaveAsync(settings, ct);

        return Ok(ApiResponse<NotificationSettingsResponse>.Ok(
            await BuildResponseAsync(settings, ct), "Мэдэгдлийн тохиргоо хадгалагдлаа"));
    }

    /// <summary>
    /// Сувгийг туршина. Teams: групп чатад туршилтын карт; имэйл: туршилтын захидал
    /// (ерөнхий унтраалгаас үл хамааран — гараар хийсэн нэг удаагийн үйлдэл).
    /// Үр дүн нь Data.Ok / Data.Detail-д (HTTP үргэлж 200).
    /// </summary>
    [HttpPost("test")]
    public async Task<IActionResult> Test([FromBody] TestNotificationRequest request, CancellationToken ct)
    {
        switch (request.Channel?.Trim().ToLowerInvariant())
        {
            case "teams":
            {
                var url = string.IsNullOrWhiteSpace(request.TeamsUrl) ? null : request.TeamsUrl.Trim();
                if (url != null && ValidateTeamsUrl(url) is string urlError)
                    return BadRequest(ApiResponse<object>.Fail(urlError));

                var result = await _external.TestTeamsAsync(url, ct);
                return Ok(ApiResponse<ChannelSendResult>.Ok(result));
            }
            case "email":
            {
                var to = string.IsNullOrWhiteSpace(request.Email) ? _currentUser.Email : request.Email.Trim();
                if (string.IsNullOrWhiteSpace(to) || !IsValidEmail(to))
                    return BadRequest(ApiResponse<object>.Fail("Туршилтын имэйл очих хаяг буруу байна"));

                var result = await _external.TestEmailAsync(to, ct);
                return Ok(ApiResponse<ChannelSendResult>.Ok(result));
            }
            default:
                return BadRequest(ApiResponse<object>.Fail("Суваг буруу байна (teams эсвэл email)"));
        }
    }

    private async Task<NotificationSettingsResponse> BuildResponseAsync(
        NotificationSettings settings, CancellationToken ct) => new()
    {
        Settings = settings,
        EmailChannel = _external.GetEmailChannelInfo(),
        DefaultRecipients = await _external.GetDefaultRecipientsAsync(ct),
    };

    private string? Validate(NotificationSettings s)
    {
        if (s.TeamsGroupUrl != null && ValidateTeamsUrl(s.TeamsGroupUrl) is string urlError)
            return urlError;

        if (s.UnansweredMinutes < NotificationSettings.MinUnansweredMinutes
            || s.UnansweredMinutes > NotificationSettings.MaxUnansweredMinutes)
            return $"Сануулах хугацаа {NotificationSettings.MinUnansweredMinutes}-"
                + $"{NotificationSettings.MaxUnansweredMinutes} минутын хооронд байх ёстой";

        foreach (var list in new[] { s.EmailRecipients, s.UnansweredRecipients })
        {
            if (list.Count > NotificationSettings.MaxRecipients)
                return $"Хүлээн авагчийн тоо {NotificationSettings.MaxRecipients}-аас хэтрэхгүй байх ёстой";

            var bad = list.FirstOrDefault(e => !IsValidEmail(e));
            if (bad != null)
                return $"Имэйл хаяг буруу байна: {bad}";
        }

        return null;
    }

    /// <summary>
    /// Сервер энэ URL руу POST хийдэг тул хатуу шалгана: зөвхөн https, дотоод
    /// хаяг (localhost / IP) биш. (Development орчинд л туршилтын зорилгоор сулруулна.)
    /// </summary>
    private string? ValidateTeamsUrl(string url)
    {
        if (url.Length > MaxUrlLength)
            return "Teams-ийн URL хэт урт байна";

        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
            return "Teams-ийн Workflow URL буруу байна (https://… хэлбэртэй бүтэн хаяг оруулна уу)";

        if (_env.IsDevelopment()) return null;

        if (uri.Scheme != Uri.UriSchemeHttps)
            return "Teams-ийн Workflow URL заавал https:// байх ёстой";

        if (uri.IsLoopback || IPAddress.TryParse(uri.Host, out _) || !uri.Host.Contains('.'))
            return "Teams-ийн Workflow URL нь Microsoft-ийн нийтийн хаяг байх ёстой (дотоод хаяг зөвшөөрөгдөхгүй)";

        return null;
    }

    private static List<string> NormalizeEmails(IEnumerable<string>? emails) =>
        (emails ?? Enumerable.Empty<string>())
            .Select(e => (e ?? string.Empty).Trim())
            .Where(e => e.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

    private static bool IsValidEmail(string email)
    {
        if (email.Length > 254 || email.Contains(' ')) return false;
        if (!MailAddress.TryCreate(email, out var parsed) || parsed.Address != email) return false;
        var at = email.LastIndexOf('@');
        return at > 0 && email.IndexOf('.', at) > at + 1 && !email.EndsWith('.');
    }

    private async Task<string?> CurrentUserNameAsync(CancellationToken ct)
    {
        string? name = null;
        if (_currentUser.UserId is Guid id)
            name = await _db.Users.AsNoTracking()
                .Where(u => u.Id == id)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync(ct);

        name = string.IsNullOrWhiteSpace(name) ? _currentUser.Email : name;
        return name is { Length: > 100 } ? name[..100] : name;
    }
}
