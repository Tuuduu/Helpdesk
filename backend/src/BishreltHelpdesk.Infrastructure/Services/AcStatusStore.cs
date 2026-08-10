using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Сүүлийн уншилтын төлөвийг санах ойд барих singleton.
/// Background service бичиж, controller уншина (өгөгдлийн сан ашиглахгүй —
/// энэ нь агшин зуурын төлөв тул дахин ачаалахад шинээр уншина).
/// </summary>
public class AcStatusStore : IAcStatusStore
{
    private volatile AcStatusResponse _current = new()
    {
        Configured = false,
        State = AcState.Unknown,
    };

    public AcStatusResponse Current => _current;

    public void Set(AcStatusResponse status) => _current = status;
}
