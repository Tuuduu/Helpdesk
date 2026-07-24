using System.Security.Claims;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.API.Authorization;

/// <summary>Хэрэглэгч бүрээр олгогдох эрхийн төрөл</summary>
public enum UserPermission
{
    AddComputers,
    ViewReports,
    ViewVendors,
}

public class PermissionRequirement : IAuthorizationRequirement
{
    public UserPermission Permission { get; }

    public PermissionRequirement(UserPermission permission)
    {
        Permission = permission;
    }
}

/// <summary>
/// SuperAdmin → үргэлж зөвшөөрнө. Admin/Accountant/HRManager → DB дахь флагаар шалгана.
/// Флагийг токен биш DB-ээс уншдаг тул SuperAdmin эрх өөрчилмөгц дахин нэвтрэлгүйгээр шууд үйлчилнэ.
/// </summary>
public class PermissionHandler : AuthorizationHandler<PermissionRequirement>
{
    private readonly AppDbContext _db;

    public PermissionHandler(AppDbContext db)
    {
        _db = db;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        var role = context.User.FindFirst("role")?.Value;
        if (role == UserRole.SuperAdmin.ToString())
        {
            context.Succeed(requirement);
            return;
        }

        if (role != UserRole.Admin.ToString()
            && role != UserRole.Accountant.ToString()
            && role != UserRole.HRManager.ToString())
            return;

        var sub = context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                  ?? context.User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(sub, out var userId)) return;

        var flags = await _db.Users
            .Where(u => u.Id == userId && u.IsActive)
            .Select(u => new { u.CanAddComputers, u.CanViewReports, u.CanViewVendors })
            .FirstOrDefaultAsync();
        if (flags == null) return;

        var allowed = requirement.Permission switch
        {
            UserPermission.AddComputers => flags.CanAddComputers,
            UserPermission.ViewReports => flags.CanViewReports,
            UserPermission.ViewVendors => flags.CanViewVendors,
            _ => false,
        };
        if (allowed) context.Succeed(requirement);
    }
}
