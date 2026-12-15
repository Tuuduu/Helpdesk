"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  BarChart3,
  Thermometer,
  Droplets,
  Snowflake,
  AlertTriangle,
  WifiOff,
  BellOff,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ConfirmDialog } from "@/components/ui";
import { useAcStatus } from "@/hooks/useAcStatus";
import type { AcStatusResponse } from "@/types/monitoring";
import { AC_STATE_META } from "./acTokens";
import { AcThresholdsDialog } from "./AcThresholdsDialog";
import { LiveTimeAgo } from "./LiveTimeAgo";

/** Мэдэгдэл унтраах хугацааны сонголтууд ("manual" = гараар асаах хүртэл) */
const MUTE_OPTIONS: { value: string; label: string }[] = [
  { value: "1", label: "1 цаг" },
  { value: "8", label: "8 цаг" },
  { value: "24", label: "24 цаг" },
  { value: "72", label: "3 хоног" },
  { value: "manual", label: "Гараар асаах хүртэл" },
];

/** "11-р сарын 30, 14:05" — орон нутгийн цагаар */
function formatUntil(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Хянах самбар дээрх серверийн өрөөний агааржуулагчийн дэлгэрэнгүй карт.
 * Температур/чийгшлийг хязгаарын зурвасан дээр байрлуулж харуулна.
 * SuperAdmin эндээс агааржуулагчийн мэдэгдлийг (бүх админд) түр унтрааж болно.
 *
 * showReportLink — температур/чийгшлийн тайлангийн хуудас руу очих холбоос
 * (тайлангийн хуудас дотроо харуулахгүй).
 */
export function AcStatusCard({ showReportLink = true }: { showReportLink?: boolean } = {}) {
  const { status, loading, refresh } = useAcStatus();
  const { isSuperAdmin } = useAuth();
  const [busy, setBusy] = useState(false);
  // Сонгосон хугацаа — баталгаажуулах цонх нээлттэй үед (гарын сумаар санамсаргүй
  // сонгогдоход шууд унтрахгүйн тулд)
  const [pendingMute, setPendingMute] = useState<string | null>(null);
  const [thresholdsOpen, setThresholdsOpen] = useState(false);

  if (loading || !status?.configured) return null;

  const meta = AC_STATE_META[status.state] ?? AC_STATE_META.Unknown;
  const offline = status.state === "Offline";
  const attention =
    status.state === "Alert" || status.state === "SensorFault" || offline;

  // Backend мэдрэгчийн алдааны мөрүүдийг (+ нэг зөвлөмжийн мөр) issues-ийн
  // эхэнд байрлуулдаг — тэдгээрийг "мэдрэгчийн алдаа"-ны өнгөөр харуулна.
  const faultCount = [status.temperatureFault, status.humidityFault].filter(Boolean).length;
  const faultRows = faultCount > 0 ? faultCount + 1 : 0;

  const pendingLabel = MUTE_OPTIONS.find((o) => o.value === pendingMute)?.label ?? "";

  const mute = async (hours: number | null) => {
    setBusy(true);
    try {
      const res = await api.post<AcStatusResponse>("/monitoring/ac-alerts/mute", { hours });
      if (res.success) toast.success(res.message || "Мэдэгдэл унтарлаа");
      else toast.error(res.message || "Мэдэгдэл унтрааж чадсангүй");
    } catch {
      toast.error("Сүлжээний алдаа — мэдэгдэл унтрааж чадсангүй");
    } finally {
      setBusy(false);
      setPendingMute(null);
      refresh().catch(() => {});
    }
  };

  const unmute = async () => {
    setBusy(true);
    try {
      const res = await api.delete<AcStatusResponse>("/monitoring/ac-alerts/mute");
      if (res.success) toast.success(res.message || "Мэдэгдэл асаалттай боллоо");
      else toast.error(res.message || "Мэдэгдэл асааж чадсангүй");
    } catch {
      toast.error("Сүлжээний алдаа — мэдэгдэл асааж чадсангүй");
    } finally {
      setBusy(false);
      refresh().catch(() => {});
    }
  };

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
              animation: attention ? "glowPulse 2s ease-in-out infinite" : undefined,
            }}
          />
          {meta.label}
        </span>
      </div>

      {/* Мэдэгдэл унтраалттай */}
      {status.alertsMuted && (
        <div
          role="status"
          className="flex items-center gap-2.5 px-3.5 py-2.5 mb-3.5 rounded-[12px] flex-wrap"
          style={{
            background: "color-mix(in srgb, var(--mut) 10%, transparent)",
            border: "1px solid color-mix(in srgb, var(--mut) 26%, transparent)",
          }}
        >
          <BellOff className="w-4 h-4 shrink-0" strokeWidth={2} style={{ color: "var(--text3)" }} />
          <span className="text-[12.5px] font-medium text-[var(--text2)] min-w-0">
            Мэдэгдэл унтраалттай —{" "}
            {status.alertsMutedUntil
              ? `${formatUntil(status.alertsMutedUntil)} хүртэл`
              : "гараар асаах хүртэл"}
            {status.alertsMutedBy && ` · ${status.alertsMutedBy}`}
          </span>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={unmute}
              disabled={busy}
              aria-label="Агааржуулагчийн мэдэгдлийг дахин асаах"
              className="ml-auto px-3 py-1 rounded-full text-[11.5px] font-bold transition-opacity disabled:opacity-50"
              style={{
                color: "var(--ok)",
                background: "color-mix(in srgb, var(--ok) 12%, transparent)",
                border: "1px solid color-mix(in srgb, var(--ok) 30%, transparent)",
              }}
            >
              Асаах
            </button>
          )}
        </div>
      )}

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
              оролдлого: <LiveTimeAgo iso={status.lastAttemptAt} /> өмнө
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
            fault={!!status.temperatureFault}
            unit="°C"
            min={status.thresholds.tempMin}
            max={status.thresholds.tempMax}
            accent="var(--warn)"
          />
          <Metric
            icon={<Droplets className="w-[18px] h-[18px]" strokeWidth={1.9} />}
            label="Чийгшил"
            value={status.humidityPercent}
            fault={!!status.humidityFault}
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
          {status.issues.map((issue, i) => {
            const tone = i < faultRows ? "var(--rose)" : "var(--warn)";
            return (
              <div
                key={i}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px]"
                style={{
                  background: `color-mix(in srgb, ${tone} 10%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${tone} 26%, transparent)`,
                }}
              >
                <AlertTriangle
                  className="w-4 h-4 shrink-0"
                  strokeWidth={2}
                  style={{ color: tone }}
                />
                <span className="text-[12.5px] font-medium text-[var(--text2)]">{issue}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3.5 pt-3 border-t border-[var(--hair2)] text-[11.5px] text-[var(--text3)] flex items-center justify-between gap-3 flex-wrap">
        <span>
          Сүүлд уншсан: <LiveTimeAgo iso={status.readAt} /> өмнө
          {status.thresholdsCustom && " · хязгаарыг гараар тохируулсан"}
        </span>

        {(isSuperAdmin || showReportLink) && (
          <div className="inline-flex items-center gap-2.5 ml-auto flex-wrap">
            {/* Температур/чийгшлийн түүх, тайлан (Excel) */}
            {showReportLink && (
              <Link
                href="/server-room"
                title="Температур, чийгшлийн түүх ба тайлан"
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold rounded-[8px] px-2 py-0.5 transition-colors hover:text-[var(--text)]"
                style={{ background: "var(--surface2)", color: "var(--text2)", border: "1px solid var(--hair)" }}
              >
                <BarChart3 className="w-3.5 h-3.5" strokeWidth={2} />
                Тайлан
              </Link>
            )}

            {/* SuperAdmin: температур/чийгшлийн хязгаарыг гараар тохируулах */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setThresholdsOpen(true)}
                disabled={busy}
                title="Температур, чийгшлийн сэрэмжлэлийн хязгаарыг тохируулах"
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold rounded-[8px] px-2 py-0.5 transition-colors disabled:opacity-50 hover:text-[var(--text)]"
                style={{ background: "var(--surface2)", color: "var(--text2)", border: "1px solid var(--hair)" }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={2} />
                Хязгаар
              </button>
            )}

            {/* SuperAdmin: агааржуулагчийн мэдэгдлийг (бүх админд) түр унтраах */}
            {isSuperAdmin && !status.alertsMuted && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <BellOff className="w-3.5 h-3.5" strokeWidth={2} />
                <select
                  aria-label="Агааржуулагчийн мэдэгдлийг түр унтраах"
                  title="Агааржуулагчийн мэдэгдлийг бүх админд түр унтраана (хяналт хэвээр ажиллана)"
                  disabled={busy}
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setPendingMute(e.target.value);
                  }}
                  className="text-[11.5px] font-semibold rounded-[8px] px-1.5 py-0.5 cursor-pointer outline-none disabled:opacity-50"
                  style={{ background: "var(--surface2)", color: "var(--text2)", border: "1px solid var(--hair)" }}
                >
                  <option value="" style={OPTION_STYLE}>Мэдэгдэл унтраах…</option>
                  {MUTE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} style={OPTION_STYLE}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <AcThresholdsDialog
          open={thresholdsOpen}
          onClose={() => setThresholdsOpen(false)}
          status={status}
          onSaved={() => {
            refresh().catch(() => {});
          }}
        />
      )}

      <ConfirmDialog
        open={pendingMute !== null}
        onClose={() => {
          if (!busy) setPendingMute(null);
        }}
        onConfirm={() => {
          if (pendingMute) void mute(pendingMute === "manual" ? null : Number(pendingMute));
        }}
        title="Агааржуулагчийн мэдэгдэл унтраах"
        description={
          pendingMute === "manual"
            ? "Серверийн өрөөний агааржуулагчийн мэдэгдэл БҮХ админд гараар асаах хүртэл ирэхгүй болно. Хяналт, самбар хэвээр ажиллана. Үргэлжлүүлэх үү?"
            : `Серверийн өрөөний агааржуулагчийн мэдэгдэл БҮХ админд ${pendingLabel} ирэхгүй болно. Хяналт, самбар хэвээр ажиллана. Үргэлжлүүлэх үү?`
        }
        confirmLabel="Унтраах"
        cancelLabel="Болих"
        variant="primary"
        loading={busy}
      />
    </div>
  );
}

/** Dark горимд native <option> жагсаалт уншигдахуйц байхын тулд тунгалаг бус дэвсгэр */
const OPTION_STYLE: React.CSSProperties = { background: "var(--surface3, #1f2430)", color: "var(--text)" };

/** Нэг үзүүлэлт — утга + хязгаарын зурвас дээрх байрлал */
function Metric({
  icon,
  label,
  value,
  fault = false,
  unit,
  min,
  max,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value?: number | null;
  /** Мэдрэгч алдаатай — утга мэдэгдэхгүй */
  fault?: boolean;
  unit: string;
  min: number;
  max: number;
  accent: string;
}) {
  const has = value != null && !fault;
  const out = has && (value! < min || value! > max);
  const color = fault ? "var(--rose)" : out ? "var(--warn)" : "var(--text)";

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
        {fault ? (
          <span
            className="text-[15px] font-bold leading-[26px]"
            style={{ color }}
          >
            Мэдрэгчийн алдаа
          </span>
        ) : (
          <>
            <span
              className="text-[26px] font-extrabold tracking-[-0.5px] leading-none"
              style={{ color }}
            >
              {has ? value!.toFixed(1) : "—"}
            </span>
            <span className="text-[12px] font-semibold text-[var(--text3)]">{unit}</span>
          </>
        )}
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
