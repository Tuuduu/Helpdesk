using System.Text.Encodings.Web;
using System.Text.Json;
using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Агааржуулагчийн мэдэгдлийн түр унтраалтыг app_configs хүснэгтэд (key/value)
/// хадгална. Migration шаардахгүй, апп дахин асахад хадгалагдана.
/// </summary>
public static class AcAlertMuteConfig
{
    public const string Key = "ac_alerts_mute";

    /// <summary>app_configs.Value багана varchar(500)</summary>
    private const int ValueMaxLength = 500;

    /// <summary>
    /// Кирилл үсгийг \uXXXX (6 тэмдэгт) болгож escape хийхгүй, шууд хадгална —
    /// эс тэгвээс урт нэр 500 тэмдэгтийн хязгаараас хэтэрнэ. (DB-д л хадгалах тул аюулгүй.)
    /// </summary>
    internal static readonly JsonSerializerOptions WriteOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static async Task<AcAlertMute?> ReadAsync(AppDbContext db, CancellationToken ct = default)
    {
        var value = await db.AppConfigs.AsNoTracking()
            .Where(c => c.Key == Key)
            .Select(c => c.Value)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(value)) return null;

        try
        {
            return JsonSerializer.Deserialize<AcAlertMute>(value);
        }
        catch (JsonException)
        {
            return null; // гэмтсэн утга → унтраагаагүй гэж үзнэ (сэрэмжлэл алдагдахгүй)
        }
    }

    /// <summary>mute = null бол унтраалтыг арилгана (мэдэгдэл дахин асна)</summary>
    public static async Task WriteAsync(AppDbContext db, AcAlertMute? mute, CancellationToken ct = default)
    {
        var row = await db.AppConfigs.FirstOrDefaultAsync(c => c.Key == Key, ct);

        if (mute == null)
        {
            if (row != null) db.AppConfigs.Remove(row);
        }
        else
        {
            var json = JsonSerializer.Serialize(mute, WriteOptions);
            // Emoji/удирдах тэмдэгт escape хэвээр тул баталгаатай багтаах: нэрийг богиносгоно
            while (json.Length > ValueMaxLength && !string.IsNullOrEmpty(mute.By))
            {
                mute.By = mute.By[..Math.Max(0, mute.By.Length - 10)];
                json = JsonSerializer.Serialize(mute, WriteOptions);
            }

            if (row == null)
                await db.AppConfigs.AddAsync(
                    new AppConfig { Id = Guid.NewGuid(), Key = Key, Value = json }, ct);
            else
                row.Value = json;
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>Төлөвт унтраалтын мэдээллийг тусгана (идэвхгүй/хугацаа дууссан бол арилгана)</summary>
    public static void Apply(AcStatusResponse status, AcAlertMute? mute, DateTime nowUtc)
    {
        var active = mute != null && mute.IsActive(nowUtc);
        status.AlertsMuted = active;
        status.AlertsMutedUntil = active ? mute!.Until : null;
        status.AlertsMutedBy = active ? mute!.By : null;
    }
}
