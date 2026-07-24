using BishreltHelpdesk.Domain.Enums;

namespace BishreltHelpdesk.Domain.Entities;

public class User : BaseEntity
{
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public Guid CompanyId { get; set; }
    public Guid? DepartmentId { get; set; }
    public string? Position { get; set; }
    public string? PhoneNumber { get; set; }
    public string? ComputerNumber { get; set; }
    public UserRole Role { get; set; } = UserRole.User;
    public string? AvatarUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IsGlobalApprover { get; set; } = false;

    // When true (and role is Admin/SuperAdmin), this user's contact info
    // is shown on the public login page so external requesters can call them.
    public bool ShowOnLoginPage { get; set; } = false;

    // When true, this account represents a reserve/warehouse pool ("Нөөц данс").
    // Computers owned by such accounts are treated as reserve stock, not assigned to an end-user.
    public bool IsReserveAccount { get; set; } = false;

    // SuperAdmin-аас Admin/Accountant/HRManager рольд олгодог нэмэлт эрхүүд.
    // SuperAdmin эдгээр флагаас үл хамааран бүх эрхтэй.
    public bool CanAddComputers { get; set; } = false;
    public bool CanViewReports { get; set; } = false;
    public bool CanViewVendors { get; set; } = false;

    // Navigation
    public Company Company { get; set; } = null!;
    public Department? Department { get; set; }
    public ICollection<Ticket> RequestedTickets { get; set; } = new List<Ticket>();
    public ICollection<Ticket> AssignedTickets { get; set; } = new List<Ticket>();
    public ICollection<Feedback> Feedbacks { get; set; } = new List<Feedback>();
    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public ICollection<Computer> OwnedComputers { get; set; } = new List<Computer>();
}
