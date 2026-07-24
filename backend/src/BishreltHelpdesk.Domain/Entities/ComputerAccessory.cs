namespace BishreltHelpdesk.Domain.Entities;

public class ComputerAccessory
{
    public Guid Id { get; set; }
    public Guid ComputerId { get; set; }
    public string Name { get; set; } = string.Empty;
    // Дагалдах хэрэгслийн санхүүгийн хөрөнгийн дугаар (заавал биш)
    public string? AssetNumber { get; set; }
    public string? Note { get; set; }

    // Navigation
    public Computer Computer { get; set; } = null!;
}
