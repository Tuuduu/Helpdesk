"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Calendar, CheckCircle2, Droplets, FileSpreadsheet, Thermometer } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button, GlassPanel, Spinner, Table, type Column } from "@/components/ui";
import type { AcReportDay, AcReportResponse } from "@/types/monitoring";

/** Backend-ийн AcReportService.MaxRangeDays-тэй ижил */
const MAX_RANGE_DAYS = 366;

const PRESETS: { days: number; label: string }[] = [
  { days: 1, label: "Өнөөдөр" },
  { days: 7, label: "7 хоног" },
  { days: 30, label: "30 хоног" },
  { days: 90, label: "90 хоног" },
];

const FILTER_CTL =
  "h-10 px-3 rounded-[11px] border border-[var(--hair)] bg-[var(--surface2)] text-[var(--text)] text-[12.5px] outline-none transition-colors focus:border-[var(--primary2)]";

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--surface3)",
  border: "1px solid var(--hair)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--text)",
  boxShadow: "var(--shadow)",
};

// Хоёр хэмжигдэхүүн тус тусын графиктай (нэг тэнхлэгт хоёр өөр нэгж хольж болохгүй)
const TEMP_COLOR = "var(--primary2)";
const HUM_COLOR = "var(--teal)";

const pad = (n: number) => String(n).padStart(2, "0");

/** Орон нутгийн өдөр → yyyy-MM-dd */
function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function presetRange(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - (days - 1));
  return { from: toDateInput(from), to: toDateInput(to) };
}

function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000) + 1;
}

const fmt1 = (v?: number | null) => (v == null ? "—" : v.toFixed(1));

function percent(part: number, total: number): string {
  if (total <= 0) return "—";
  const p = (100 * part) / total;
  // 0-ээс их боловч 0.1%-аас бага бол "0.0%" гэж төөрөгдүүлэхгүй
  if (part > 0 && p < 0.1) return "<0.1%";
  return `${p.toFixed(p >= 99.95 || p === 0 ? 0 : 1)}%`;
}

interface ChartRow {
  ts: number;
  tempAvg: number | null;
  tempRange: [number, number] | null;
  humAvg: number | null;
  humRange: [number, number] | null;
}

/**
 * Серверийн өрөөний температур/чийгшлийн тайлан: хугацаа сонгох, график,
 * доод/дундаж/дээд үзүүлэлт, өдөр тутмын хүснэгт, Excel татах.
 */
export function AcReportPanel() {
  const [range, setRange] = useState(() => presetRange(7));
  const [report, setReport] = useState<AcReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const days = daysBetween(range.from, range.to);
  const rangeError =
    !range.from || !range.to || Number.isNaN(days)
      ? "Эхлэх, дуусах огноог сонгоно уу"
      : days < 1
        ? "Эхлэх огноо дуусах огнооноос хойш байж болохгүй"
        : days > MAX_RANGE_DAYS
          ? `Хугацаа ${MAX_RANGE_DAYS} хоногоос хэтрэхгүй байх ёстой`
          : null;

  const activePreset = PRESETS.find((p) => {
    const r = presetRange(p.days);
    return r.from === range.from && r.to === range.to;
  })?.days;

  // Хуучин хүсэлтийн хариу шинийг дарж бичихээс сэргийлнэ
  const requestId = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (rangeError) return;
      const id = ++requestId.current;
      if (!silent) setLoading(true);
      try {
        const res = await api.get<AcReportResponse>("/monitoring/ac-report", {
          from: range.from,
          to: range.to,
        });
        if (id !== requestId.current) return;
        if (res.success && res.data) {
          setReport(res.data);
          setError(null);
        } else if (!silent) {
          setError(res.errors?.[0] || res.message || "Тайланг уншиж чадсангүй");
        }
      } catch {
        if (id === requestId.current && !silent) setError("Сүлжээний алдаа — тайланг уншиж чадсангүй");
      } finally {
        if (id === requestId.current && !silent) setLoading(false);
      }
    },
    [range.from, range.to, rangeError]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Өнөөдрийг багтаасан хугацаанд шинэ уншилтууд нэмэгдсээр байдаг — 5 минут тутам чимээгүй шинэчилнэ
  useEffect(() => {
    if (rangeError || range.to < toDateInput(new Date())) return;
    const t = setInterval(() => load(true), 300_000);
    return () => clearInterval(t);
  }, [load, range.to, rangeError]);

  const handleExport = async () => {
    if (rangeError) return;
    setExporting(true);
    try {
      const res = await api.download("/monitoring/ac-report/export", {
        from: range.from,
        to: range.to,
      });
      if (res.success && res.data) {
        const url = window.URL.createObjectURL(res.data);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Серверийн_өрөө_${range.from}_${range.to}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
        toast.success("Excel файл татагдлаа");
      } else {
        toast.error(res.message || "Excel татахад алдаа гарлаа");
      }
    } catch {
      toast.error("Excel татахад алдаа гарлаа");
    } finally {
      setExporting(false);
    }
  };

  /** Графикийн мөрүүд — хэмжилтгүй хэсгийг null-оор дүүргэж шугамыг тасална */
  const chartData = useMemo<ChartRow[]>(() => {
    if (!report || report.series.length === 0) return [];
    const step = report.bucketMinutes * 60_000;
    const byTs = new Map(report.series.map((p) => [new Date(p.time).getTime(), p]));
    const times = Array.from(byTs.keys());
    const start = Math.min(...times);
    const end = Math.max(...times);

    const rows: ChartRow[] = [];
    for (let ts = start; ts <= end; ts += step) {
      const p = byTs.get(ts);
      rows.push({
        ts,
        tempAvg: p?.tempAvg ?? null,
        tempRange: p?.tempMin != null && p?.tempMax != null ? [p.tempMin, p.tempMax] : null,
        humAvg: p?.humidityAvg ?? null,
        humRange: p?.humidityMin != null && p?.humidityMax != null ? [p.humidityMin, p.humidityMax] : null,
      });
    }
    return rows;
  }, [report]);

  const dailyRows = useMemo(() => (report ? [...report.daily].reverse() : []), [report]);

  const s = report?.summary;
  const hasData = !!s && s.samples > 0;
  const notOk = s ? s.alertSamples + s.sensorFaultSamples + s.offlineSamples : 0;

  const columns: Column<AcReportDay>[] = [
    { key: "date", header: "Огноо", render: (r) => <span className="font-semibold text-[var(--text)] whitespace-nowrap">{r.date}</span> },
    {
      key: "temp",
      header: "Температур °C (доод / дундаж / дээд)",
      render: (r) => <Triple min={r.tempMin} avg={r.tempAvg} max={r.tempMax} />,
    },
    {
      key: "hum",
      header: "Чийгшил %RH (доод / дундаж / дээд)",
      render: (r) => <Triple min={r.humidityMin} avg={r.humidityAvg} max={r.humidityMax} />,
    },
    { key: "ok", header: "Хэвийн", align: "right", render: (r) => percent(r.okSamples, r.samples) },
    {
      key: "alert",
      header: "Хязгаараас давсан",
      align: "right",
      render: (r) => <Flag part={r.alertSamples} total={r.samples} tone="var(--warn)" />,
    },
    {
      key: "fault",
      header: "Мэдрэгч / холболт",
      align: "right",
      render: (r) => (
        <Flag part={r.sensorFaultSamples + r.offlineSamples} total={r.samples} tone="var(--rose)" />
      ),
    },
  ];

  return (
    <div>
      {/* Гарчиг + шүүлт */}
      <div className="flex items-center gap-2.5 mb-3.5 mx-0.5 flex-wrap">
        <div
          className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center"
          style={{ background: "color-mix(in srgb, var(--primary) 13%, transparent)", color: "var(--primary2)" }}
        >
          <Calendar className="w-[17px] h-[17px]" />
        </div>
        <h2 className="text-base font-bold tracking-[-0.3px] text-[var(--text)]">Температур, чийгшлийн тайлан</h2>
      </div>

      <div className="flex items-center gap-2.5 mb-4 flex-wrap">
        <div className="flex gap-1 p-1 rounded-[13px] bg-[var(--surface2)] border border-[var(--hair)] w-fit">
          {PRESETS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => setRange(presetRange(p.days))}
              className={
                activePreset === p.days
                  ? "btn-primary-grad px-3 py-1.5 rounded-[9px] text-xs font-semibold"
                  : "px-3 py-1.5 rounded-[9px] text-xs font-medium text-[var(--text2)] hover:text-[var(--text)] transition-colors"
              }
            >
              {p.label}
            </button>
          ))}
        </div>

        <input
          type="date"
          aria-label="Эхлэх огноо"
          value={range.from}
          max={range.to || undefined}
          onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
          className={FILTER_CTL}
        />
        <span className="text-[var(--text3)] text-sm">–</span>
        <input
          type="date"
          aria-label="Дуусах огноо"
          value={range.to}
          min={range.from || undefined}
          onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
          className={FILTER_CTL}
        />

        <Button
          variant="secondary"
          onClick={handleExport}
          loading={exporting}
          disabled={!!rangeError || !hasData}
          icon={<FileSpreadsheet className="w-4 h-4" />}
          className="ml-auto"
        >
          Excel татах
        </Button>
      </div>

      {rangeError ? (
        <GlassPanel>
          <p className="text-[13px] font-medium" style={{ color: "var(--rose)" }}>{rangeError}</p>
        </GlassPanel>
      ) : loading && !report ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <GlassPanel>
          <p className="text-[13px] font-medium" style={{ color: "var(--rose)" }}>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => load()}>
            Дахин оролдох
          </Button>
        </GlassPanel>
      ) : !hasData || !report || !s ? (
        <GlassPanel>
          <div className="py-8 text-center">
            <p className="text-[13.5px] font-semibold text-[var(--text)]">Сонгосон хугацаанд хэмжилтийн бүртгэл алга</p>
            <p className="text-[12px] text-[var(--text3)] mt-1.5 leading-[1.5]">
              Температур, чийгшлийн түүх нь энэ боломжийг суулгаснаас хойш хуримтлагдаж эхэлсэн.
              Өөр хугацаа сонгож үзнэ үү.
            </p>
          </div>
        </GlassPanel>
      ) : (
        <div className={cn("transition-opacity", loading && "opacity-60")}>
          {/* Товч үзүүлэлт */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <Kpi
              icon={<Thermometer className="w-[18px] h-[18px]" />}
              color={TEMP_COLOR}
              value={`${fmt1(s.tempAvg)} °C`}
              label="Дундаж температур"
              sub={`доод ${fmt1(s.tempMin)} · дээд ${fmt1(s.tempMax)} · хязгаар ${report.thresholds.tempMin}–${report.thresholds.tempMax}`}
            />
            <Kpi
              icon={<Droplets className="w-[18px] h-[18px]" />}
              color={HUM_COLOR}
              value={`${fmt1(s.humidityAvg)} %RH`}
              label="Дундаж чийгшил"
              sub={`доод ${fmt1(s.humidityMin)} · дээд ${fmt1(s.humidityMax)} · хязгаар ${report.thresholds.humidityMin}–${report.thresholds.humidityMax}`}
            />
            <Kpi
              icon={<CheckCircle2 className="w-[18px] h-[18px]" />}
              color="var(--ok)"
              value={percent(s.okSamples, s.samples)}
              label="Хэвийн байсан хугацаа"
              sub={`нийт ${s.samples.toLocaleString("en-US")} уншилт`}
            />
            <Kpi
              icon={<AlertTriangle className="w-[18px] h-[18px]" />}
              color={notOk > 0 ? "var(--warn)" : "var(--mut)"}
              value={percent(notOk, s.samples)}
              label="Хэвийн бус хугацаа"
              sub={`хязгаараас давсан ${percent(s.alertSamples, s.samples)} · мэдрэгч ${percent(s.sensorFaultSamples, s.samples)} · холболт ${percent(s.offlineSamples, s.samples)}`}
            />
          </div>

          {/* Графикууд — тус тусдаа тэнхлэгтэй */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
            <MetricChart
              title="Температур"
              unit="°C"
              color={TEMP_COLOR}
              data={chartData}
              avgKey="tempAvg"
              rangeKey="tempRange"
              min={report.thresholds.tempMin}
              max={report.thresholds.tempMax}
              bucketMinutes={report.bucketMinutes}
              timeZone={report.timeZone}
            />
            <MetricChart
              title="Чийгшил"
              unit="%RH"
              color={HUM_COLOR}
              data={chartData}
              avgKey="humAvg"
              rangeKey="humRange"
              min={report.thresholds.humidityMin}
              max={report.thresholds.humidityMax}
              bucketMinutes={report.bucketMinutes}
              timeZone={report.timeZone}
            />
          </div>

          {/* Өдөр тутмын хүснэгт */}
          <div className="flex items-baseline gap-2.5 mb-2.5 mx-0.5">
            <h3 className="text-[14.5px] font-bold text-[var(--text)]">Өдрөөр</h3>
            <span className="text-[11.5px] text-[var(--text3)]">
              {report.from} – {report.to} · цагийн бүс {report.timeZone}
            </span>
          </div>
          <Table columns={columns} data={dailyRows} rowKey={(r) => r.date} />
        </div>
      )}
    </div>
  );
}

// ── Жижиг хэсгүүд ───────────────────────────────────────────────────

function Kpi({
  icon,
  color,
  value,
  label,
  sub,
}: {
  icon: React.ReactNode;
  color: string;
  value: string;
  label: string;
  sub: string;
}) {
  return (
    <div className="glass p-5">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center"
        style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color }}
      >
        {icon}
      </div>
      <div className="text-[27px] font-extrabold tracking-[-0.8px] mt-3.5 text-[var(--text)] leading-none">{value}</div>
      <div className="text-[12.5px] text-[var(--text2)] mt-1.5">{label}</div>
      <div className="text-[11px] text-[var(--text3)] mt-1 leading-[1.45]">{sub}</div>
    </div>
  );
}

function Triple({ min, avg, max }: { min?: number | null; avg?: number | null; max?: number | null }) {
  if (avg == null) return <span className="text-[var(--text3)]">—</span>;
  return (
    <span className="tabular-nums whitespace-nowrap">
      {fmt1(min)} / <b className="font-semibold text-[var(--text)]">{fmt1(avg)}</b> / {fmt1(max)}
    </span>
  );
}

/** Асуудалтай уншилтын хувь — 0 бол бүдэг "—", эс бөгөөс өнгөт цэгтэй */
function Flag({ part, total, tone }: { part: number; total: number; tone: string }) {
  if (part <= 0) return <span className="text-[var(--text3)]">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--text)]">
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tone }} />
      {percent(part, total)}
    </span>
  );
}

// ── Цагийн тэнхлэг: тайлангийн цагийн бүсээр (хөтчийн цагийн бүсээс хамаарахгүй) ──

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

interface WallClock {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
}

interface Zone {
  /** Тухайн агшны ханын цаг (тайлангийн цагийн бүсээр) */
  parts: (ts: number) => WallClock;
  /** Ханын цаг − UTC (мс) */
  offset: (ts: number) => number;
}

function makeZone(timeZone: string): Zone {
  const options: Intl.DateTimeFormatOptions = {
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  };
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat("en-CA", { ...options, timeZone });
  } catch {
    // Хөтөч энэ цагийн бүсийг танихгүй бол өөрийн цагийн бүсээр
    fmt = new Intl.DateTimeFormat("en-CA", options);
  }

  const parts = (ts: number): WallClock => {
    const p: Record<string, number> = {};
    for (const x of fmt.formatToParts(new Date(ts))) {
      if (x.type !== "literal") p[x.type] = Number(x.value);
    }
    return { y: p.year, mo: p.month, d: p.day, h: p.hour, mi: p.minute };
  };

  const offset = (ts: number): number => {
    const p = parts(ts);
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(ts / 60_000) * 60_000;
  };

  return { parts, offset };
}

type TickMode = "time" | "datetime" | "date" | "month";

/**
 * Хугацааны уртад тохирсон "бүтэн" цэгүүд дээр тэмдэглэгээ тавина
 * (3 цаг тутам / өдөр бүр / 7 хоног тутам / сар бүрийн 1).
 */
function buildTimeTicks(start: number, end: number, zone: Zone): { ticks: number[]; mode: TickMode } {
  const span = end - start;
  const off = zone.offset(start);
  const aligned = (step: number): number[] => {
    const out: number[] = [];
    for (let t = Math.ceil((start + off) / step) * step - off; t <= end; t += step) out.push(t);
    return out;
  };

  if (span <= 8 * HOUR_MS) return { ticks: aligned(HOUR_MS), mode: "time" };
  if (span <= 26 * HOUR_MS) return { ticks: aligned(3 * HOUR_MS), mode: "time" };
  if (span <= 3 * DAY_MS) return { ticks: aligned(12 * HOUR_MS), mode: "datetime" };
  if (span <= 12 * DAY_MS) return { ticks: aligned(DAY_MS), mode: "date" };

  if (span <= 120 * DAY_MS) {
    const every = span <= 45 * DAY_MS ? 7 : 14;
    return { ticks: aligned(DAY_MS).filter((_, i) => i % every === 0), mode: "date" };
  }

  // Сар бүрийн 1-ний 00:00
  const ticks: number[] = [];
  const first = zone.parts(start);
  for (let m = first.mo - 1; ; m++) {
    const t = Date.UTC(first.y, m, 1) - off;
    if (t > end) break;
    if (t >= start) ticks.push(t);
  }
  return { ticks, mode: "month" };
}

function formatTick(ts: number, mode: TickMode, zone: Zone): string {
  const p = zone.parts(ts);
  const date = `${p.mo}/${p.d}`;
  const time = `${pad(p.h)}:${pad(p.mi)}`;
  switch (mode) {
    case "time":
      return time;
    case "datetime":
      return p.h === 0 && p.mi === 0 ? date : time;
    case "month":
      return `${p.y}/${pad(p.mo)}`;
    default:
      return date;
  }
}

function formatBucket(ts: number, bucketMinutes: number, zone: Zone): string {
  const a = zone.parts(ts);
  const date = `${a.y}-${pad(a.mo)}-${pad(a.d)}`;
  if (bucketMinutes >= 1440) return date;
  const b = zone.parts(ts + bucketMinutes * 60_000);
  return `${date} ${pad(a.h)}:${pad(a.mi)}–${pad(b.h)}:${pad(b.mi)}`;
}

/** Босоо тэнхлэг: "бүтэн" алхамтай (1/2/5/10…) муж ба тэмдэглэгээ */
function niceScale(lo: number, hi: number, target = 5): { domain: [number, number]; ticks: number[] } {
  const span = Math.max(hi - lo, 1);
  const pow = Math.pow(10, Math.floor(Math.log10(span / target)));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => span / s <= target + 1) ?? 10 * pow;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { domain: [start, end], ticks };
}

type AvgKey = "tempAvg" | "humAvg";
type RangeKey = "tempRange" | "humRange";

function MetricChart({
  title,
  unit,
  color,
  data,
  avgKey,
  rangeKey,
  min,
  max,
  bucketMinutes,
  timeZone,
}: {
  title: string;
  unit: string;
  color: string;
  data: ChartRow[];
  avgKey: AvgKey;
  rangeKey: RangeKey;
  /** Зөвшөөрөгдөх доод/дээд хязгаар */
  min: number;
  max: number;
  bucketMinutes: number;
  /** Тайлангийн цагийн бүс (IANA) */
  timeZone: string;
}) {
  // Босоо тэнхлэгт өгөгдөл болон хязгаар хоёулаа багтана
  const y = useMemo(() => {
    let dMin = min;
    let dMax = max;
    for (const row of data) {
      const r = row[rangeKey];
      const a = row[avgKey];
      if (r) {
        dMin = Math.min(dMin, r[0]);
        dMax = Math.max(dMax, r[1]);
      } else if (a != null) {
        dMin = Math.min(dMin, a);
        dMax = Math.max(dMax, a);
      }
    }
    const padding = Math.max(1, (dMax - dMin) * 0.08);
    return niceScale(dMin - padding, dMax + padding);
  }, [data, avgKey, rangeKey, min, max]);

  const zone = useMemo(() => makeZone(timeZone), [timeZone]);

  const x = useMemo(() => {
    if (data.length === 0) return { ticks: undefined as number[] | undefined, mode: "date" as TickMode };
    const built = buildTimeTicks(data[0].ts, data[data.length - 1].ts, zone);
    // Маш богино хугацаанд "бүтэн" цэг таарахгүй бол Recharts өөрөө сонгоно
    return built.ticks.length >= 2 ? built : { ticks: undefined, mode: "time" as TickMode };
  }, [data, zone]);

  const hasValues = data.some((row) => row[avgKey] != null);

  return (
    <GlassPanel>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <h3 className="text-[14.5px] font-bold text-[var(--text)]">
          {title} <span className="text-[11.5px] font-medium text-[var(--text3)]">({unit})</span>
        </h3>
        <div className="flex gap-3.5 flex-wrap">
          <LegendItem label="Дундаж">
            <span className="w-3.5 h-0.5 rounded-full" style={{ background: color }} />
          </LegendItem>
          <LegendItem label="Доод–дээд">
            <span className="w-[9px] h-[9px] rounded-[3px]" style={{ background: color, opacity: 0.25 }} />
          </LegendItem>
          <LegendItem label={`Зөвшөөрөгдөх ${min}–${max}`}>
            <span
              className="w-[9px] h-[9px] rounded-[3px]"
              style={{ background: "color-mix(in srgb, var(--ok) 22%, transparent)", border: "1px dashed var(--text3)" }}
            />
          </LegendItem>
        </div>
      </div>

      {hasValues ? (
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={data} margin={{ top: 6, right: 18, bottom: 0, left: -14 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--hair)" vertical={false} />
            <XAxis
              dataKey="ts"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              ticks={x.ticks}
              tickFormatter={(ts: number) => formatTick(ts, x.mode, zone)}
              tick={{ fontSize: 11, fill: "var(--text3)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--hair)" }}
              minTickGap={18}
            />
            <YAxis
              domain={y.domain}
              ticks={y.ticks}
              allowDataOverflow
              tick={{ fontSize: 11, fill: "var(--text3)" }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            {/* Зөвшөөрөгдөх муж + хязгаарын шугамууд */}
            <ReferenceArea y1={min} y2={max} fill="var(--ok)" fillOpacity={0.07} stroke="none" />
            <ReferenceLine y={max} stroke="var(--text3)" strokeDasharray="4 4" strokeOpacity={0.7} />
            <ReferenceLine y={min} stroke="var(--text3)" strokeDasharray="4 4" strokeOpacity={0.7} />
            <Tooltip
              content={
                <ChartTooltip
                  unit={unit}
                  color={color}
                  avgKey={avgKey}
                  rangeKey={rangeKey}
                  bucketMinutes={bucketMinutes}
                  zone={zone}
                />
              }
              cursor={{ stroke: "var(--text3)", strokeDasharray: "3 3" }}
            />
            <Area
              type="monotone"
              dataKey={rangeKey}
              stroke="none"
              fill={color}
              fillOpacity={0.16}
              connectNulls={false}
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              type="monotone"
              dataKey={avgKey}
              stroke={color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: "var(--surface3)", strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex items-center justify-center h-48 text-[var(--text3)] text-sm">
          Энэ хугацаанд хэмжилт алга
        </div>
      )}
    </GlassPanel>
  );
}

function LegendItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text2)]">
      {children}
      {label}
    </span>
  );
}

/** Recharts идэвхтэй цэгийн мөрийг payload[0].payload-д дамжуулдаг */
function ChartTooltip({
  active,
  payload,
  unit,
  color,
  avgKey,
  rangeKey,
  bucketMinutes,
  zone,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartRow }>;
  unit: string;
  color: string;
  avgKey: AvgKey;
  rangeKey: RangeKey;
  bucketMinutes: number;
  zone: Zone;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;

  const avg = row[avgKey];
  const range = row[rangeKey];

  return (
    <div style={TOOLTIP_STYLE} className="px-3 py-2">
      <div className="text-[11px] text-[var(--text3)] mb-1">{formatBucket(row.ts, bucketMinutes, zone)}</div>
      {avg == null ? (
        <div className="text-[12px] text-[var(--text2)]">Хэмжилт алга</div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
            <span className="text-[13px] font-bold tabular-nums">
              {avg.toFixed(1)} {unit}
            </span>
            <span className="text-[11px] text-[var(--text3)]">дундаж</span>
          </div>
          {range && (
            <div className="text-[11.5px] text-[var(--text2)] mt-0.5 tabular-nums">
              доод {range[0].toFixed(1)} · дээд {range[1].toFixed(1)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
