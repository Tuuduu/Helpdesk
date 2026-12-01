using System.Net.Sockets;
using BishreltHelpdesk.Application.DTOs.Monitoring;
using BishreltHelpdesk.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace BishreltHelpdesk.Infrastructure.Services;

/// <summary>
/// Midea A/C-г ZLAN FTX-T471 gateway-ээр дамжуулан унших "Modbus RTU over TCP" клиент.
///
/// ЧУХАЛ: энэ нь энгийн Modbus TCP БИШ — MBAP header байхгүй, оронд нь
/// цэвэр RTU frame (CRC16-тай) raw TCP socket-оор дамжина.
///
/// Хүсэлт:  [slave][03][addrHi][addrLo][cntHi][cntLo][crcLo][crcHi]
/// Хариу:   [slave][03][byteCount][data...][crcLo][crcHi]
///   Reg0 = температур × 10,  Reg1 = чийгшил × 10  (INT16)
///   Датчик салсан/гэмтсэн үед хоёулаа -999 (0xFC19) болно → мэдрэгчийн алдаа.
/// </summary>
public class ModbusAcReader : IAcReader
{
    private readonly IConfiguration _config;
    private readonly ILogger<ModbusAcReader> _logger;

    /// <summary>
    /// ZLAN serial gateway нь ихэвчлэн НЭГ л TCP клиент зөвшөөрдөг. Background
    /// сарвалт болон гар ажиллагааны refresh зэрэг ороход төхөөрөмж таг болох
    /// эрсдэлтэй тул уншилтуудыг цуваа болгоно.
    /// </summary>
    private static readonly SemaphoreSlim ReadLock = new(1, 1);

    public ModbusAcReader(IConfiguration config, ILogger<ModbusAcReader> logger)
    {
        _config = config;
        _logger = logger;
    }

    private string? Host => _config["AirConditioner:Host"];
    private int Port => _config.GetValue<int?>("AirConditioner:Port") ?? 4196;
    private byte SlaveId => (byte)(_config.GetValue<int?>("AirConditioner:SlaveId") ?? 1);
    private int TimeoutMs =>
        (_config.GetValue<int?>("AirConditioner:TimeoutSeconds") ?? 4) * 1000;

    /// <summary>Уншиж эхлэх регистрийн хаяг. Бодит хэмжилт 48-д байдаг
    /// (0-47 нь төхөөрөмжийн тохируулга/setpoint-ууд).</summary>
    private ushort StartAddress =>
        (ushort)(_config.GetValue<int?>("AirConditioner:StartAddress") ?? 48);

    private ushort RegisterCount =>
        (ushort)(_config.GetValue<int?>("AirConditioner:RegisterCount") ?? 2);

    /// <summary>Уншсан блок доторх температурын байрлал (StartAddress-аас)</summary>
    private int TempOffset =>
        _config.GetValue<int?>("AirConditioner:TempRegisterOffset") ?? 0;

    private int HumidityOffset =>
        _config.GetValue<int?>("AirConditioner:HumidityRegisterOffset") ?? 1;

    public bool IsConfigured =>
        _config.GetValue<bool?>("AirConditioner:Enabled") != false
        && !string.IsNullOrWhiteSpace(Host);

    public async Task<AcReading> ReadAsync(CancellationToken ct = default)
    {
        var host = Host;
        if (string.IsNullOrWhiteSpace(host))
            throw new InvalidOperationException("AirConditioner:Host тохируулаагүй байна");

        // Нэг дор ганц уншилт (gateway нэг холболт зөвшөөрдөг)
        if (!await ReadLock.WaitAsync(TimeoutMs, ct))
            throw new TimeoutException("Өөр уншилт хийгдэж байгаа тул хүлээх хугацаа хэтэрлээ");

        try
        {
            return await ReadInternalAsync(host, ct);
        }
        finally
        {
            ReadLock.Release();
        }
    }

    private async Task<AcReading> ReadInternalAsync(string host, CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeoutMs);

        using var client = new TcpClient { NoDelay = true };

        try
        {
            await client.ConnectAsync(host, Port, cts.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TimeoutException(
                $"{host}:{Port} рүү холбогдоход {TimeoutMs / 1000} сек хугацаа хэтэрлээ");
        }

        var stream = client.GetStream();
        var request = BuildReadHoldingFrame(SlaveId, StartAddress, RegisterCount);

        try
        {
            await stream.WriteAsync(request, cts.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TimeoutException($"{host}:{Port} рүү хүсэлт бичих хугацаа хэтэрлээ");
        }

        var response = await ReadResponseAsync(stream, cts.Token, host, ct);

        var registers = ParseRegisters(response, SlaveId);

        var need = Math.Max(TempOffset, HumidityOffset) + 1;
        if (registers.Length < need)
            throw new InvalidDataException(
                $"Хүлээгдэж буй {need} регистрийн оронд {registers.Length} ирлээ");

        // Хоёр регистрийг хоёуланг нь INT16 (two's complement) гэж уншина.
        // Температур сөрөг байж болно; чийгшлийн хувьд ч хянагч алдааны кодыг
        // сөрөг тоогоор (-999 = 0xFC19) илэрхийлдэг тул тэмдэггүй уншвал
        // 6453.7 %RH мэт утгагүй тоо гарна.
        var (temperature, temperatureFault) = DecodeSensor(
            registers[TempOffset], TempValidMin, TempValidMax, "Температурын", "°C");
        var (humidity, humidityFault) = DecodeSensor(
            registers[HumidityOffset], HumidityValidMin, HumidityValidMax, "Чийгшлийн", "%RH");

        return new AcReading(
            TemperatureC: temperature,
            HumidityPercent: humidity,
            Registers: registers,
            TemperatureFault: temperatureFault,
            HumidityFault: humidityFault);
    }

    // ── Мэдрэгчийн утгыг шалгах ─────────────────────────────────────

    /// <summary>
    /// Хянагч датчик салсан/гэмтсэн үед хэмжилтийн регистрт -999 (0xFC19)
    /// буцаадаг. Үүнийг -99.9 °C / 6453.7 %RH гэх мэт бодит утга гэж үзэж
    /// болохгүй — мэдрэгчийн алдаа гэж ангилна.
    /// </summary>
    internal const short SensorErrorCode = -999;

    // Мэдрэгчийн физик хэмжих муж. Үүнээс гадуурх утга нь хэмжилт биш,
    // харин алдааны код/гэмтсэн өгөгдөл (жишээ нь 0x7FFF, 0x8000).
    internal const double TempValidMin = -40;
    internal const double TempValidMax = 80;
    internal const double HumidityValidMin = 0;
    internal const double HumidityValidMax = 100;

    /// <summary>
    /// Регистрийн түүхий утгыг (×10, INT16) бодит утга болгоно. Мэдрэгчийн
    /// алдааны код эсвэл физик мужаас гадуурх утга бол (null, шалтгаан) буцаана.
    /// </summary>
    /// <param name="labelGenitive">"Температурын" / "Чийгшлийн" — мессежид орно</param>
    internal static (double? Value, string? Fault) DecodeSensor(
        int raw, double validMin, double validMax, string labelGenitive, string unit)
    {
        var signed = unchecked((short)raw);

        if (signed == SensorErrorCode)
            return (null, $"{labelGenitive} мэдрэгч алдааны код ({SensorErrorCode}) буцаалаа");

        var value = signed / 10.0;
        if (value < validMin || value > validMax)
            return (null,
                $"{labelGenitive} мэдрэгчээс боломжгүй утга ирлээ "
                + $"({value:0.#}{unit}, регистр 0x{raw & 0xFFFF:X4})");

        return (value, null);
    }

    // ── Frame угсрах / задлах ───────────────────────────────────────

    /// <summary>Function 03 (read holding registers) RTU frame</summary>
    internal static byte[] BuildReadHoldingFrame(byte slave, ushort startAddress, ushort count)
    {
        var frame = new byte[8];
        frame[0] = slave;
        frame[1] = 0x03;
        frame[2] = (byte)(startAddress >> 8);
        frame[3] = (byte)(startAddress & 0xFF);
        frame[4] = (byte)(count >> 8);
        frame[5] = (byte)(count & 0xFF);

        var crc = Crc16(frame, 0, 6);
        frame[6] = (byte)(crc & 0xFF);        // CRC бага байт эхэлнэ
        frame[7] = (byte)((crc >> 8) & 0xFF);
        return frame;
    }

    /// <summary>Modbus CRC16 (polynomial 0xA001, init 0xFFFF)</summary>
    internal static ushort Crc16(byte[] data, int offset, int length)
    {
        ushort crc = 0xFFFF;
        for (var i = offset; i < offset + length; i++)
        {
            crc ^= data[i];
            for (var bit = 0; bit < 8; bit++)
            {
                if ((crc & 1) != 0) crc = (ushort)((crc >> 1) ^ 0xA001);
                else crc >>= 1;
            }
        }
        return crc;
    }

    /// <summary>
    /// Хариуг бүрэн ирэх хүртэл уншина. TCP урсгал тул нэг уншилтад бүтэн
    /// frame ирнэ гэсэн баталгаа байхгүй (ялангуяа serial gateway дээр).
    /// </summary>
    private async Task<byte[]> ReadResponseAsync(
        NetworkStream stream, CancellationToken timeoutToken, string host, CancellationToken callerCt)
    {
        var buffer = new byte[512];
        var total = 0;

        while (true)
        {
            int read;
            try
            {
                read = await stream.ReadAsync(
                    buffer.AsMemory(total, buffer.Length - total), timeoutToken);
            }
            catch (OperationCanceledException) when (callerCt.IsCancellationRequested)
            {
                throw; // апп унтарч байна — timeout биш
            }
            catch (OperationCanceledException)
            {
                throw new TimeoutException($"{host} хариу өгсөнгүй (уншсан {total} байт)");
            }

            if (read == 0)
                throw new IOException($"{host} холболтыг хаалаа (уншсан {total} байт)");

            total += read;
            if (total < 2) continue;

            // Хариу нь бидний slave-ээс ирсэн эсэхийг ЭХЛЭЭД шалгана.
            // Serial gateway дээр хуучин/тасархай байт үлдсэн байвал урт нь
            // буруу тооцоологдож, transaction бүхэлдээ эвдэрнэ.
            if (buffer[0] != SlaveId)
                throw new InvalidDataException(
                    $"Хариуны slave id таарахгүй (хүлээсэн {SlaveId}, ирсэн {buffer[0]})");

            var fn = buffer[1];
            if ((fn & 0x7F) != 0x03)
                throw new InvalidDataException($"Function таарахгүй (ирсэн 0x{fn:X2})");

            // Modbus exception хариу: function байт дээр 0x80 асна (5 байт)
            if ((fn & 0x80) != 0)
            {
                if (total < 5) continue;
                var frame = buffer.AsSpan(0, 5).ToArray();
                var crcOk = Crc16(frame, 0, 3) == (ushort)(frame[3] | (frame[4] << 8));
                throw new InvalidDataException(crcOk
                    ? $"Modbus алдааны хариу (exception code {frame[2]})"
                    : "Гэмтсэн хариу ирлээ (exception frame CRC буруу)");
            }

            if (total < 3) continue;

            var expected = 3 + buffer[2] + 2; // slave+fn+count + data + crc
            if (expected > buffer.Length)
                throw new InvalidDataException($"Хэт урт хариу ({expected} байт)");

            if (total >= expected)
                return buffer.AsSpan(0, expected).ToArray();
        }
    }

    /// <summary>Хариуг шалгаж (slave, function, CRC) регистр болгон задлана</summary>
    internal static int[] ParseRegisters(byte[] response, byte expectedSlave)
    {
        if (response.Length < 5)
            throw new InvalidDataException($"Хариу хэт богино ({response.Length} байт)");

        if (response[0] != expectedSlave)
            throw new InvalidDataException(
                $"Slave id таарахгүй (хүлээсэн {expectedSlave}, ирсэн {response[0]})");

        if (response[1] != 0x03)
            throw new InvalidDataException($"Function таарахгүй (ирсэн 0x{response[1]:X2})");

        var byteCount = response[2];
        if (response.Length != 3 + byteCount + 2)
            throw new InvalidDataException("Хариуны урт byteCount-тэй таарахгүй");

        var calculated = Crc16(response, 0, response.Length - 2);
        var received = (ushort)(response[^2] | (response[^1] << 8));
        if (calculated != received)
            throw new InvalidDataException(
                $"CRC буруу (тооцсон 0x{calculated:X4}, ирсэн 0x{received:X4})");

        var registers = new int[byteCount / 2];
        for (var i = 0; i < registers.Length; i++)
            registers[i] = (response[3 + i * 2] << 8) | response[4 + i * 2]; // big-endian

        return registers;
    }
}
