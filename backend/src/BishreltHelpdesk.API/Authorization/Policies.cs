namespace BishreltHelpdesk.API.Authorization;

public static class Policies
{
    public const string SuperAdminOnly = "SuperAdminOnly";
    public const string AdminOrAbove = "AdminOrAbove";
    public const string ITStorekeeperOnly = "ITStorekeeperOnly";
    public const string Authenticated = "Authenticated";

    /// <summary>Хөрөнгө ХАРАХ эрх: Admin+, МТ инженер, Нягтлан, Хүний нөөц</summary>
    public const string AssetViewers = "AssetViewers";

    // Хэрэглэгч бүрээр олгогдох эрхүүд (SuperAdmin үргэлж зөвшөөрөгдөнө,
    // Admin/Accountant/HRManager рольд DB дахь флагаар шалгана)
    public const string CanAddComputers = "CanAddComputers";
    public const string CanViewReports = "CanViewReports";
    public const string CanViewVendors = "CanViewVendors";
}
