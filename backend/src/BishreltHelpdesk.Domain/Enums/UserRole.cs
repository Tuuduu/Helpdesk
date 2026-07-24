namespace BishreltHelpdesk.Domain.Enums;

public enum UserRole
{
    User = 0,
    Admin = 1,
    SuperAdmin = 2,
    /// <summary>МТ инженер (хөрөнгө хариуцагч)</summary>
    ITStorekeeper = 3,
    /// <summary>Нягтлан бодогч — компанийн хөрөнгө хянах, шилжүүлэг батлах, нөөц харах</summary>
    Accountant = 4,
    /// <summary>Хүний нөөцийн менежер — нөөцөөс сонгож шилжүүлгийн хүсэлт үүсгэх</summary>
    HRManager = 5
}
