"use client";

import { Thermometer, Droplets, Snowflake, AlertTriangle, WifiOff } from "lucide-react";
import { useAcStatus } from "@/hooks/useAcStatus";
import { AC_STATE_META, timeAgo } from "./acTokens";

/**
 * Хянах самбар дээрх серверийн өрөөний агааржуулагчийн дэлгэрэнгүй карт.
 * Температур/чийгшлийг хязгаарын зурвасан дээр байрлуулж харуулна.
 */
export function AcStatusCard() {
  const { status, loading } = useAcStatus();

  if (loading || !status?.configured) return null;

  const meta = AC_STATE_META[status.state] ?? AC_STATE_META.Unknown;
  const offline = status.state === "Offline";

  return (
    <div className="glass p-5">
      {/* Гарчиг + төлөв */}
      <div className="flex items-center gap-[9px] mb-[18px]">
        <div
          className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center shrink-0"
          style={{
            background: `color-mix(in srgb, ${meta.color} 14%, transparent)`,
            color: meta.color,
          }}
        >
          <Snowflake className="w-4 h-4" strokeWidth={1.9} />
        </div>
        <h3 className="text-[14.5px] font-bold text-[var(--text)] m-0">
          Серверийн өрөө
        </h3>
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ml-auto"
          style={{
            color: meta.color,
            background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
            border: `1px solid color-mix(in srgb, ${meta.color} 26%, transparent)`,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              background: meta.color,
              animation:
                status.state === "Alert" || offline
                  ? "glowPulse 2s ease-in-out infinite"
                  : undefined,
            }}
          />
          {meta.label}
        </span>
      </div>

      {offline ? (
        <div
          className="flex items-start gap-3 px-4 py-3.5 rounded-[14px]"
          style={{
            background: "color-mix(in srgb, var(--rose) 9%, transparent)",
            border: "1px solid color-mix(in srgb, var(--rose) 26%, transparent)",
          }}
        >
          <WifiOff className="w-[18px] h-[18px] shrink-0 mt-px" style={{ color: "var(--rose)" }} />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold" style={{ color: "var(--rose)" }}>
              Агааржуулагчтай холбогдохгүй байна
            </div>
            <div className="text-[11.5px] text-[var(--text3)] mt-1 leading-[1.5]">
              Унтарсан эсвэл сүлжээ тасарсан байж болзошгүй. Сүүлийн амжилтгүй
              оролдлого: {timeAgo(status.lastAttemptAt)} өмнө
              {status.consecutiveFailures > 0 && ` · ${status.consecutiveFailures} удаа дараалан`}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Metric
            icon={<Thermometer className="w-[18px] h-[18px]" strokeWidth={1.9} />}
            label="Температур"
            value={status.temperatureC}
            unit="°C"
            min={status.thresholds.tempMin}
            max={status.thresholds.tempMax}
            accent="var(--warn)"
          />
          <Metric
            icon={<Droplets className="w-[18px] h-[18px]" strokeWidth={1.9} />}
            label="Чийгшил"
            value={status.humidityPercent}
            unit="%RH"
            min={status.thresholds.humidityMin}
            max={status.thresholds.humidityMax}
            accent="var(--blue)"
          />
        </div>
      )}

      {/* Илэрсэн асуудлууд */}
      {status.issues.length > 0 && !offline && (
        <div className="mt-3.5 flex flex-col gap-2">
          {status.issues.map((issue, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px]"
              style={{
                background: "color-mix(in srgb, var(--warn) 10%, transparent)",
                border: "1px solid color-mix(in srgb, var(--warn) 26%, transparent)",
              }}
            >
              <AlertTriangle
                className="w-4 h-4 shrink-0"
                strokeWidth={2}
                style={{ color: "var(--warn)" }}
              />
              <span className="text-[12.5px] font-medium text-[var(--text2)]">{issue}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3.5 pt-3 border-t border-[var(--hair2)] text-[11.5px] text-[var(--text3)]">
        Сүүлд уншсан: {timeAgo(status.readAt)} өмнө
      </div>
    </div>
  );
}

/** Нэг үзүүлэлт — утга + хязгаарын зурвас дээрх байрлал */
function Metric({
  icon,
  label,
  value,
  unit,
  min,
  max,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value?: number | null;
  unit: string;
  min: number;
  max: number;
  accent: string;
}) {
  const has = value != null;
  const out = has && (value! < min || value! > max);
  const color = out ? "var(--warn)" : "var(--text)";

  // Зурвас дээрх байрлал — хязгаараас 20% гадуур зайтайгаар масштаблана
  const span = Math.max(1, max - min);
  const lo = min - span * 0.2;
  const hi = max + span * 0.2;
  const pct = has
    ? Math.min(100, Math.max(0, ((value! - lo) / (hi - lo)) * 100))
    : 0;
  const bandStart = ((min - lo) / (hi - lo)) * 100;
  const bandWidth = ((max - min) / (hi - lo)) * 100;

  return (
    <div className="px-4 py-3.5 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)]">
      <div className="flex items-center gap-2 text-[11.5px] text-[var(--text3)]">
        <span style={{ color: accent }}>{icon}</span>
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span
          className="text-[26px] font-extrabold tracking-[-0.5px] leading-none"
          style={{ color }}
        >
          {has ? value!.toFixed(1) : "—"}
        </span>
        <span className="text-[12px] font-semibold text-[var(--text3)]">{unit}</span>
      </div>

      {/* Хязгаарын зурвас */}
      <div className="mt-3 relative h-1.5 rounded-full bg-[var(--hair2)] overflow-visible">
        {/* Зөвшөөрөгдөх муж */}
        <div
          className="absolute inset-y-0 rounded-full"
          style={{
            left: `${bandStart}%`,
            width: `${bandWidth}%`,
            background: "color-mix(in srgb, var(--ok) 40%, transparent)",
          }}
        />
        {/* Одоогийн утга */}
        {has && (
          <div
            className="absolute w-[9px] h-[9px] rounded-full shadow"
            style={{
              left: `calc(${pct}% - 4.5px)`,
              top: "-1.5px",
              background: out ? "var(--warn)" : "var(--ok)",
              border: "1.5px solid var(--surface3)",
            }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--text3)]">
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}
