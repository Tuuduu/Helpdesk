namespace BishreltHelpdesk.API.Services;

/// <summary>
/// Агааржуулагчийн мониторингийг дараагийн ээлжийг хүлээлгүйгээр шууд дахин
/// уншуулах дохио (жишээ нь хязгаар өөрчлөгдсөний дараа төлөв тэр дор шинэчлэгдэх).
/// Олон удаа дуудвал нэг уншилт болж нэгтгэгдэнэ.
/// </summary>
public class AcPollTrigger
{
    private readonly SemaphoreSlim _signal = new(0, 1);

    /// <summary>Дахин уншихыг хүсэх (аль хэдийн хүссэн бол юу ч хийхгүй)</summary>
    public void Request()
    {
        try
        {
            _signal.Release();
        }
        catch (SemaphoreFullException)
        {
            // Хүсэлт аль хэдийн хүлээгдэж байна — нэгтгэнэ
        }
    }

    /// <summary>timeout дуусах эсвэл Request() дуудагдах хүртэл хүлээнэ</summary>
    public Task<bool> WaitAsync(TimeSpan timeout, CancellationToken ct) =>
        _signal.WaitAsync(timeout, ct);
}
