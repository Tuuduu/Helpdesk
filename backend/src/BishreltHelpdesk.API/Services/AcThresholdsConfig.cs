using System.Text.Json;
using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Агааржуулагчийн хязгаарыг (температур/чийгшлийн доод-дээд) SuperAdmin гараар
/// тохируулах. app_configs хүснэгтэд (key/value) хадгална — migration шаардахгүй,
/// апп дахин асахад хадгалагдана. Мөр байхгүй бол appsettings-ийн
/// AirConditioner:Thresholds хэрэглэгдэнэ.
/// </summary>
public static class AcThresholdsConfig
{
    public const string Key = "ac_thresholds";

    /// <summary>app_configs.Value багана varchar(500)</summary>
    private const int ValueMaxLength = 500;

    // Хязгаарын зөвшөөрөгдөх муж = мэдрэгчийн физик хэмжих муж
    public const double TempLimitMin = -40;
    public const double TempLimitMax = 80;
    public const double HumidityLimitMin = 0;
    public const double HumidityLimitMax = 100;

    /// <summary>Доод, дээд хязгаарын хамгийн бага зөрүү (hysteresis ажиллах зай)</summary>
    public const double MinSpan = 1;

    /// <summary>appsettings-ийн анхдагч хязгаар</summary>
    public static AcThresholds FromConfiguration(IConfiguration config)
    {
        var t = new AcThresholds();
        config.GetSection("AirConditioner:Thresholds").Bind(t);
        return t;
    }

    /// <summary>Хүсэлтийг шалгана. Алдаагүй бол null, эс бөгөөс монгол тайлбар.</summary>
    public static string? Validate(double? tempMin, double? tempMax, double? humMin, double? humMax)
    {
        if (tempMin is not double tMin || tempMax is not double tMax
            || humMin is not double hMin || humMax is not double hMax)
            return "Температур, чийгшлийн доод ба дээд хязгаарыг бүгдийг оруулна уу";

        if (!double.IsFinite(tMin) || !double.IsFinite(tMax)
            || !double.IsFinite(hMin) || !double.IsFinite(hMax))
            return "Хязгаар тоо байх ёстой";

        if (tMin < TempLimitMin || tMax > TempLimitMax)
            return $"Температурын хязгаар {TempLimitMin:0}…{TempLimitMax:0} °C дотор байх ёстой";
        if (tMax - tMin < MinSpan)
            return $"Температурын дээд хязгаар доодоосоо дор хаяж {MinSpan:0} °C их байх ёстой";

        if (hMin < HumidityLimitMin || hMax > HumidityLimitMax)
            return $"Чийгшлийн хязгаар {HumidityLimitMin:0}…{HumidityLimitMax:0} %RH дотор байх ёстой";
        if (hMax - hMin < MinSpan)
            return $"Чийгшлийн дээд хязгаар доодоосоо дор хаяж {MinSpan:0} %RH их байх ёстой";

        return null;
    }

    /// <summary>
    /// Хадгалсан хязгаарыг уншина. Мөр байхгүй, гэмтсэн эсвэл буруу утгатай бол null
    /// (appsettings-ийн анхдагч руу буцна — буруу утгаар сэрэмжлэл алдагдахгүй).
    /// </summary>
    public static async Task<AcThresholdsOverride?> ReadAsync(AppDbContext db, CancellationToken ct = default)
    {
        var value = await db.AppConfigs.AsNoTracking()
            .Where(c => c.Key == Key)
            .Select(c => c.Value)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(value)) return null;

        AcThresholdsOverride? o;
        try
        {
            o = JsonSerializer.Deserialize<AcThresholdsOverride>(value);
        }
        catch (JsonException)
        {
            return null;
        }

        return o != null && Validate(o.TempMin, o.TempMax, o.HumidityMin, o.HumidityMax) == null
            ? o
            : null;
    }

    /// <summary>value = null бол гараар тохируулсныг арилгаж анхдагч руу буцаана</summary>
    public static async Task WriteAsync(AppDbContext db, AcThresholdsOverride? value, CancellationToken ct = default)
    {
        var row = await db.AppConfigs.FirstOrDefaultAsync(c => c.Key == Key, ct);

        if (value == null)
        {
            if (row != null) db.AppConfigs.Remove(row);
        }
        else
        {
            var json = JsonSerializer.Serialize(value, AcAlertMuteConfig.WriteOptions);
            // Emoji/удирдах тэмдэгт escape хэвээр тул баталгаатай багтаах: нэрийг богиносгоно
            while (json.Length > ValueMaxLength && !string.IsNullOrEmpty(value.By))
            {
                value.By = value.By[..Math.Max(0, value.By.Length - 10)];
                json = JsonSerializer.Serialize(value, AcAlertMuteConfig.WriteOptions);
            }

            if (row == null)
                await db.AppConfigs.AddAsync(
                    new AppConfig { Id = Guid.NewGuid(), Key = Key, Value = json }, ct);
            else
                row.Value = json;
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>Төлөвт хязгаарыг тусгана (override байхгүй бол анхдагч)</summary>
    public static void Apply(AcStatusResponse status, AcThresholdsOverride? custom, AcThresholds defaults)
    {
        status.Thresholds = custom?.ToThresholds() ?? defaults;
        status.ThresholdsCustom = custom != null;
        status.ThresholdsUpdatedBy = custom?.By;
        status.ThresholdsUpdatedAt = custom?.At;
    }
}
