"use client";

import Link from "next/link";
import { Thermometer, Droplets, WifiOff, AlertTriangle, BellOff } from "lucide-react";
import { useAcStatus } from "@/hooks/useAcStatus";
import { AC_STATE_META, timeAgo } from "./acTokens";

/**
 * Topbar-т байнга харагдах авсаархан индикатор — серверийн өрөөний
 * агааржуулагчийн температур/чийгшил + төлөв.
 *
 * Зөвхөн Admin+ хэрэглэгчид (hook нь эрхээр шүүнэ). Дарвал хянах самбар руу.
 */
export function AcStatusIndicator() {
  const { status } = useAcStatus();

  // Тохируулаагүй эсвэл хараахан уншаагүй бол огт эзлэхгүй
  if (!status?.configured) return null;

  const meta = AC_STATE_META[status.state] ?? AC_STATE_META.Unknown;
  const offline = status.state === "Offline";
  // Мэдрэгчийн алдааг ч сэрэмжлэлтэй адил тодруулна
  const alert = status.state === "Alert" || status.state === "SensorFault";
  // Хоёр мэдрэгч хоёулаа алдаатай бол утгын оронд шууд шалтгааныг харуулна
  const allSensorsFaulted = !!status.temperatureFault && !!status.humidityFault;

  const temp =
    status.temperatureC != null && !status.temperatureFault
      ? `${status.temperatureC.toFixed(1)}°`
      : "—";
  const hum =
    status.humidityPercent != null && !status.humidityFault
      ? `${status.humidityPercent.toFixed(0)}%`
      : "—";

  const tooltip = [
    `Серверийн өрөө — ${meta.label}`,
    status.temperatureC != null ? `Температур: ${status.temperatureC}°C` : null,
    status.humidityPercent != null ? `Чийгшил: ${status.humidityPercent}%RH` : null,
    ...status.issues,
    status.alertsMuted ? "Мэдэгдэл түр унтраалттай" : null,
    `Сүүлд уншсан: ${timeAgo(status.readAt)} өмнө`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <Link
      href="/dashboard"
      title={tooltip}
      aria-label={tooltip}
      className="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-[11px] shrink-0 transition-all hover:-translate-y-px"
      style={{
        background: alert || offline
          ? `color-mix(in srgb, ${meta.color} 12%, transparent)`
          : "var(--surface2)",
        border: `1px solid ${
          alert || offline
            ? `color-mix(in srgb, ${meta.color} 32%, transparent)`
            : "var(--hair)"
        }`,
      }}
    >
      {/* Төлөвийн цэг — сэрэмжлэлтэй үед намуухан анивчина */}
      <span
        className="w-[7px] h-[7px] rounded-full shrink-0"
        style={{
          background: meta.color,
          animation: alert || offline ? "glowPulse 2s ease-in-out infinite" : undefined,
        }}
      />

      {offline ? (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: meta.color }}>
          <WifiOff className="w-[15px] h-[15px]" strokeWidth={1.9} />
          Агааржуулагч офлайн
        </span>
      ) : allSensorsFaulted ? (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: meta.color }}>
          <AlertTriangle className="w-[15px] h-[15px]" strokeWidth={1.9} />
          Мэдрэгчийн алдаа
        </span>
      ) : (
        <span className="inline-flex items-center gap-2.5 text-[12.5px] font-semibold text-[var(--text)]">
          <span className="inline-flex items-center gap-1">
            <Thermometer className="w-[14px] h-[14px] text-[var(--text3)]" strokeWidth={2} />
            {temp}
          </span>
          <span className="inline-flex items-center gap-1">
            <Droplets className="w-[14px] h-[14px] text-[var(--text3)]" strokeWidth={2} />
            {hum}
          </span>
        </span>
      )}

      {/* SuperAdmin мэдэгдлийг түр унтраасан */}
      {status.alertsMuted && (
        <BellOff
          className="w-[14px] h-[14px] shrink-0 text-[var(--text3)]"
          strokeWidth={2}
          aria-hidden="true"
        />
      )}
    </Link>
  );
}
