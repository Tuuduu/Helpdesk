using System.Text.Encodings.Web;
using System.Text.Json;
using BishreltHelpdesk.Application.DTOs.Settings;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Мэдэгдлийн тохиргоог app_configs хүснэгтэд (key = notification_settings)
/// JSON-оор хадгална. Singleton — мэдэгдэл бүрт сан руу очихгүйн тулд
/// богино хугацаанд санах ойд барина; хадгалахад кэш шууд шинэчлэгдэнэ.
/// </summary>
public class NotificationSettingsStore : INotificationSettingsStore
{
    public const string Key = "notification_settings";

    private static readonly TimeSpan CacheTtl = TimeSpan.FromSeconds(30);

    /// <summary>Кирилл нэрийг \uXXXX болгож уртасгахгүй (зөвхөн санд хадгалах тул аюулгүй)</summary>
    private static readonly JsonSerializerOptions WriteOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<NotificationSettingsStore> _logger;

    private readonly object _gate = new();
    private NotificationSettings? _cached;
    private DateTime _cachedAt = DateTime.MinValue;

    public NotificationSettingsStore(
        IServiceScopeFactory scopeFactory, ILogger<NotificationSettingsStore> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    public async Task<NotificationSettings> GetAsync(CancellationToken ct = default)
    {
        NotificationSettings? cached;
        lock (_gate)
        {
            cached = _cached;
            if (cached != null && DateTime.UtcNow - _cachedAt < CacheTtl)
                return cached.Clone();
        }

        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var value = await db.AppConfigs.AsNoTracking()
                .Where(c => c.Key == Key)
                .Select(c => c.Value)
                .FirstOrDefaultAsync(ct);

            var settings = Parse(value);
            Remember(settings);
            return settings.Clone();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Сан түр унасан үед мэдэгдэл бүрэн зогсохгүй — сүүлд мэдэгдэж байснаар
            _logger.LogWarning(ex, "Мэдэгдлийн тохиргоог уншиж чадсангүй — өмнөх/анхдагч утгыг хэрэглэв");
            return (cached ?? new NotificationSettings()).Clone();
        }
    }

    public async Task SaveAsync(NotificationSettings settings, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(settings, WriteOptions);

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var row = await db.AppConfigs.FirstOrDefaultAsync(c => c.Key == Key, ct);
        if (row == null)
            await db.AppConfigs.AddAsync(
                new AppConfig { Id = Guid.NewGuid(), Key = Key, Value = json }, ct);
        else
            row.Value = json;

        await db.SaveChangesAsync(ct);
        Remember(settings.Clone());
    }

    private void Remember(NotificationSettings settings)
    {
        lock (_gate)
        {
            _cached = settings;
            _cachedAt = DateTime.UtcNow;
        }
    }

    private NotificationSettings Parse(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return new NotificationSettings();

        try
        {
            var parsed = JsonSerializer.Deserialize<NotificationSettings>(value) ?? new NotificationSettings();
            // Гараар зассан/хуучин мөрөөс null орж ирэхээс хамгаална
            parsed.EmailRecipients ??= new List<string>();
            parsed.UnansweredRecipients ??= new List<string>();
            parsed.UnansweredMinutes = Math.Clamp(
                parsed.UnansweredMinutes,
                NotificationSettings.MinUnansweredMinutes,
                NotificationSettings.MaxUnansweredMinutes);
            return parsed;
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Мэдэгдлийн тохиргоо гэмтсэн байна — анхдагч утгыг хэрэглэв");
            return new NotificationSettings();
        }
    }
}
