using BishreltHelpdesk.Application.DTOs.Settings;

namespace BishreltHelpdesk.Application.Interfaces;

/// <summary>
/// Мэдэгдлийн тохиргоог унших/хадгалах. Мэдэгдэл бүрт өгөгдлийн сан руу
/// очихгүйн тулд богино хугацаанд санах ойд барина.
/// </summary>
public interface INotificationSettingsStore
{
    /// <summary>
    /// Одоогийн тохиргоо (хуулбар — өөрчилсөн ч хадгалагдахгүй).
    /// Уншиж чадахгүй бол сүүлд мэдэгдэж байсан эсвэл анхдагч утга.
    /// </summary>
    Task<NotificationSettings> GetAsync(CancellationToken ct = default);

    Task SaveAsync(NotificationSettings settings, CancellationToken ct = default);
}
