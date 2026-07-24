namespace BishreltHelpdesk.Domain.Entities;

public class Department : BaseEntity
{
    public string Name { get; set; } = string.Empty;

    // Navigation
    public ICollection<User> Users { get; set; } = new List<User>();
}
