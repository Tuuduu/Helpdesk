"use client";

import { useState, useEffect, useCallback } from "react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { AcStatusCard } from "@/components/monitoring/AcStatusCard";
import { GlassPanel, Spinner } from "@/components/ui";
import {
  Ticket,
  CheckCircle,
  Clock,
  TrendingUp,
  Monitor,
  Wrench,
  ArrowLeftRight,
  Archive,
  Cpu,
  Calendar,
} from "lucide-react";
import { PERIOD_OPTIONS } from "@/lib/constants";
import { api } from "@/lib/api";
import type {
  DashboardStats,
  TicketChartItem,
  EngineerPerformance,
  FeedbackSummary,
} from "@/types/dashboard";
import type { ComputerDashboardResponse } from "@/types/computer";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const CHART_COLORS = {
  created: "var(--primary2)",
  closed: "var(--ok)",
  assigned: "var(--violet)",
  resolved: "var(--ok)",
};

const RATING_COLORS = [
  "var(--rose)",
  "#f97316",
  "var(--warn)",
  "#84cc16",
  "var(--ok)",
];
const RATING_LABELS = ["1 ★", "2 ★", "3 ★", "4 ★", "5 ★"];

const COMPANY_PIE_COLORS = [
  "var(--primary2)",
  "var(--violet)",
  "var(--blue)",
  "var(--ok)",
  "var(--warn)",
  "var(--rose)",
  "var(--teal)",
  "var(--mut)",
];

const TOOLTIP_STYLE = {
  background: "var(--surface3)",
  border: "1px solid var(--hair)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--text)",
  boxShadow: "var(--shadow)",
};

function buildDonutGradient(
  segments: { color: string; value: number }[]
): string {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return "var(--surface2)";
  let acc = 0;
  const stops = segments.map((s) => {
    const start = (acc / total) * 360;
    acc += s.value;
    const end = (acc / total) * 360;
    return `${s.color} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

export default function DashboardPage() {
  const [period, setPeriod] = useState("month");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [chartData, setChartData] = useState<TicketChartItem[]>([]);
  const [engineers, setEngineers] = useState<EngineerPerformance[]>([]);
  const [feedback, setFeedback] = useState<FeedbackSummary | null>(null);
  const [computerStats, setComputerStats] = useState<ComputerDashboardResponse | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const params = { period };

    const [statsRes, chartRes, engRes, fbRes, compRes] = await Promise.all([
      api.get<DashboardStats>("/dashboard/stats", params),
      api.get<TicketChartItem[]>("/dashboard/ticket-chart", params),
      api.get<EngineerPerformance[]>("/dashboard/engineers", params),
      api.get<FeedbackSummary>("/dashboard/feedback", params),
      api.get<ComputerDashboardResponse>("/computers/dashboard"),
    ]);

    if (statsRes.success && statsRes.data) setStats(statsRes.data);
    if (chartRes.success && chartRes.data) setChartData(chartRes.data);
    if (engRes.success && engRes.data) setEngineers(engRes.data);
    if (fbRes.success && fbRes.data) setFeedback(fbRes.data);
    if (compRes.success && compRes.data) setComputerStats(compRes.data);

    setLoading(false);
  }, [period]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const feedbackPieData = feedback
    ? Object.entries(feedback.distribution).map(([rating, count]) => ({
        name: RATING_LABELS[Number(rating) - 1],
        value: count,
      }))
    : [];

  const feedbackDonutBg = buildDonutGradient(
    feedbackPieData.map((d, i) => ({ color: RATING_COLORS[i], value: d.value }))
  );

  const companyDonutBg = computerStats
    ? buildDonutGradient(
        computerStats.byCompany.map((c, i) => ({
          color: COMPANY_PIE_COLORS[i % COMPANY_PIE_COLORS.length],
          value: c.count,
        }))
      )
    : "var(--surface2)";

  const maxEngineerCount = Math.max(
    1,
    ...engineers.map((e) => Math.max(e.assignedCount, e.resolvedCount))
  );

  const maxBrandCount = computerStats
    ? Math.max(1, ...computerStats.byBrand.map((b) => b.count))
    : 1;

  const ticketKpis = [
    {
      label: "Нийт тикет",
      value: stats?.totalTickets ?? 0,
      icon: <Ticket className="w-5 h-5" />,
      color: "var(--blue)",
    },
    {
      label: "Нээлттэй",
      value: stats?.openTickets ?? 0,
      icon: <Clock className="w-5 h-5" />,
      color: "var(--warn)",
    },
    {
      label: "Шийдвэрлэсэн",
      value: stats?.closedTickets ?? 0,
      icon: <CheckCircle className="w-5 h-5" />,
      color: "var(--ok)",
    },
    {
      label: "Дундаж хугацаа",
      value: `${stats?.avgResolutionHours ?? 0}ц`,
      icon: <TrendingUp className="w-5 h-5" />,
      color: "var(--violet)",
    },
  ];

  const compKpis = computerStats
    ? [
        {
          label: "Нийт",
          value: computerStats.totalCount,
          icon: <Monitor className="w-[19px] h-[19px]" />,
          color: "var(--teal)",
        },
        {
          label: "Идэвхтэй",
          value: computerStats.activeCount,
          icon: <CheckCircle className="w-[19px] h-[19px]" />,
          color: "var(--ok)",
        },
        {
          label: "Засварт",
          value: computerStats.inRepairCount,
          icon: <Wrench className="w-[19px] h-[19px]" />,
          color: "var(--warn)",
        },
        {
          label: "Шилжиж буй",
          value: computerStats.inTransferCount,
          icon: <ArrowLeftRight className="w-[19px] h-[19px]" />,
          color: "var(--blue)",
        },
        {
          label: "Хасагдсан",
          value: computerStats.retiredCount,
          icon: <Archive className="w-[19px] h-[19px]" />,
          color: "var(--mut)",
        },
      ]
    : [];

  const compMini = computerStats
    ? [
        {
          label: "Дундаж RAM",
          value: `${computerStats.averageRamGb} GB`,
          icon: <Cpu className="w-[18px] h-[18px]" />,
          color: "var(--violet)",
        },
        {
          label: "Дундаж нас",
          value: `${Math.round(computerStats.averageAgeDays)} хоног`,
          icon: <Calendar className="w-[18px] h-[18px]" />,
          color: "var(--blue)",
        },
        {
          label: "Шилжүүлэг (30 хоног)",
          value: computerStats.transfersLast30Days,
          icon: <ArrowLeftRight className="w-[18px] h-[18px]" />,
          color: "var(--teal)",
        },
      ]
    : [];

  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        {/* Серверийн өрөөний агааржуулагчийн хяналт */}
        <div className="mb-4">
          <AcStatusCard />
        </div>

        {/* Period selector */}
        <div className="flex items-center gap-2.5 mb-[18px]">
          <div className="flex items-center gap-2 text-[var(--text2)]">
            <Calendar className="w-[17px] h-[17px]" />
            <span className="text-[12.5px] font-semibold">Хугацаа</span>
          </div>
          <div className="flex gap-1 p-1 rounded-[13px] bg-[var(--surface2)] border border-[var(--hair)] w-fit">
            {PERIOD_OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => setPeriod(o.value)}
                className={
                  period === o.value
                    ? "btn-primary-grad px-3 py-1.5 rounded-[9px] text-xs font-semibold"
                    : "px-3 py-1.5 rounded-[9px] text-xs font-medium text-[var(--text2)] hover:text-[var(--text)] transition-colors"
                }
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !stats ? (
          <div className="flex items-center justify-center py-20">
            <Spinner size="lg" />
          </div>
        ) : (
          <>
            {/* Section title — Tickets */}
            <div className="flex items-center gap-2.5 mb-3.5 mx-0.5">
              <div
                className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center"
                style={{
                  background:
                    "color-mix(in srgb, var(--primary) 13%, transparent)",
                  color: "var(--primary2)",
                }}
              >
                <Ticket className="w-[17px] h-[17px]" />
              </div>
              <h2 className="text-base font-bold tracking-[-0.3px] text-[var(--text)]">
                Тикетийн тойм
              </h2>
              <span className="text-[11.5px] text-[var(--text3)]">
                IT дуудлага, хүсэлт
              </span>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              {ticketKpis.map((k) => (
                <div key={k.label} className="glass glass-hover p-5">
                  <div className="flex items-center justify-between">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: `color-mix(in srgb, ${k.color} 13%, transparent)`,
                        color: k.color,
                      }}
                    >
                      {k.icon}
                    </div>
                  </div>
                  <div className="text-[31px] font-extrabold tracking-[-1px] mt-3.5 text-[var(--text)]">
                    {k.value}
                  </div>
                  <div className="text-[12.5px] text-[var(--text2)] mt-px">
                    {k.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-4 mb-4">
              {/* Ticket trend chart */}
              <GlassPanel>
                <div className="flex items-center justify-between mb-[18px]">
                  <h3 className="text-[14.5px] font-bold text-[var(--text)]">
                    Тикетийн хандлага
                  </h3>
                  <div className="flex gap-3.5">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text2)]">
                      <span
                        className="w-[9px] h-[9px] rounded-[3px]"
                        style={{ background: CHART_COLORS.created }}
                      />
                      Үүсгэсэн
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text2)]">
                      <span
                        className="w-[9px] h-[9px] rounded-[3px]"
                        style={{ background: CHART_COLORS.closed }}
                      />
                      Хаагдсан
                    </span>
                  </div>
                </div>
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={chartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--hair)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: "var(--text3)" }}
                        tickLine={false}
                        axisLine={{ stroke: "var(--hair)" }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "var(--text3)" }}
                        tickLine={false}
                        axisLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        cursor={{ fill: "var(--surface2)" }}
                      />
                      <Bar
                        dataKey="created"
                        name="Үүсгэсэн"
                        fill={CHART_COLORS.created}
                        radius={[5, 5, 0, 0]}
                        maxBarSize={24}
                      />
                      <Bar
                        dataKey="closed"
                        name="Хаагдсан"
                        fill={CHART_COLORS.closed}
                        radius={[5, 5, 0, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart message="Тикетийн мэдээлэл байхгүй" />
                )}
              </GlassPanel>

              {/* Feedback donut */}
              <GlassPanel>
                <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-3.5">
                  Үнэлгээний тойм
                </h3>
                {feedback && feedback.totalCount > 0 ? (
                  <div className="flex flex-col items-center">
                    <div
                      className="relative w-[130px] h-[130px] rounded-full"
                      style={{ background: feedbackDonutBg }}
                    >
                      <div className="absolute inset-[22px] rounded-full bg-[var(--surface3)] flex flex-col items-center justify-center">
                        <div className="flex items-baseline gap-0.5">
                          <span className="text-[26px] font-extrabold text-[var(--text)]">
                            {feedback.averageRating}
                          </span>
                          <span className="text-xs text-[var(--text3)]">
                            /5
                          </span>
                        </div>
                        <span className="text-[10.5px] text-[var(--text3)]">
                          {feedback.totalCount} үнэлгээ
                        </span>
                      </div>
                    </div>
                    {/* Legend */}
                    <div className="flex flex-wrap justify-center gap-x-[11px] gap-y-1.5 mt-3.5">
                      {feedbackPieData.map((entry, i) => (
                        <span
                          key={entry.name}
                          className="inline-flex items-center gap-[5px] text-[11px] text-[var(--text2)]"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ background: RATING_COLORS[i] }}
                          />
                          {entry.name} · {entry.value}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EmptyChart message="Үнэлгээ байхгүй" />
                )}
              </GlassPanel>
            </div>

            {/* Engineer performance */}
            <GlassPanel className="mb-[26px]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[14.5px] font-bold text-[var(--text)]">
                  Инженерүүдийн гүйцэтгэл
                </h3>
                <div className="flex gap-3.5">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text2)]">
                    <span
                      className="w-[9px] h-[9px] rounded-[3px]"
                      style={{ background: CHART_COLORS.assigned }}
                    />
                    Хуваарилсан
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--text2)]">
                    <span
                      className="w-[9px] h-[9px] rounded-[3px]"
                      style={{ background: CHART_COLORS.resolved }}
                    />
                    Шийдвэрлэсэн
                  </span>
                </div>
              </div>
              {engineers.length > 0 ? (
                <div>
                  {engineers.map((eng) => (
                    <div
                      key={eng.engineerId}
                      className="grid grid-cols-[110px_1fr_56px] sm:grid-cols-[140px_1fr_60px] gap-3.5 items-center py-[9px] border-b border-[var(--hair2)] last:border-b-0"
                    >
                      <span className="text-[13px] font-semibold text-[var(--text)] truncate">
                        {eng.engineerName}
                      </span>
                      <div className="flex flex-col gap-[5px]">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-[7px] rounded-full bg-[var(--surface2)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(eng.assignedCount / maxEngineerCount) * 100}%`,
                                background: CHART_COLORS.assigned,
                              }}
                            />
                          </div>
                          <span className="w-6 text-[11.5px] font-bold text-[var(--violet)]">
                            {eng.assignedCount}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-[7px] rounded-full bg-[var(--surface2)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(eng.resolvedCount / maxEngineerCount) * 100}%`,
                                background: CHART_COLORS.resolved,
                              }}
                            />
                          </div>
                          <span className="w-6 text-[11.5px] font-bold text-[var(--ok)]">
                            {eng.resolvedCount}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-[var(--text)]">
                          {eng.avgResolutionHours}ц
                        </div>
                        <div className="text-[10px] text-[var(--text3)]">
                          дундаж
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyChart message="Инженерийн мэдээлэл байхгүй" />
              )}
            </GlassPanel>

            {/* Computer Assets section */}
            {computerStats && (
              <div>
                <div className="flex items-center gap-2.5 mb-3.5 mx-0.5">
                  <div
                    className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center"
                    style={{
                      background:
                        "color-mix(in srgb, var(--teal) 14%, transparent)",
                      color: "var(--teal)",
                    }}
                  >
                    <Monitor className="w-[17px] h-[17px]" />
                  </div>
                  <h2 className="text-base font-bold tracking-[-0.3px] text-[var(--text)]">
                    Компьютер хөрөнгийн тойм
                  </h2>
                  <span className="text-[11.5px] text-[var(--text3)]">
                    Бодит тоо
                  </span>
                </div>

                {/* Computer status cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-3.5">
                  {compKpis.map((k) => (
                    <div key={k.label} className="glass glass-hover p-5">
                      <div
                        className="w-[38px] h-[38px] rounded-[11px] flex items-center justify-center mb-3"
                        style={{
                          background: `color-mix(in srgb, ${k.color} 14%, transparent)`,
                          color: k.color,
                        }}
                      >
                        {k.icon}
                      </div>
                      <div className="text-[26px] font-extrabold tracking-[-1px] text-[var(--text)]">
                        {k.value}
                      </div>
                      <div className="text-xs text-[var(--text2)] mt-px">
                        {k.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Secondary metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-4">
                  {compMini.map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center gap-3 px-[18px] py-3.5 rounded-2xl bg-[var(--surface2)] border border-[var(--hair)]"
                    >
                      <div
                        className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                        style={{
                          background: `color-mix(in srgb, ${s.color} 14%, transparent)`,
                          color: s.color,
                        }}
                      >
                        {s.icon}
                      </div>
                      <div>
                        <div className="text-[11px] text-[var(--text3)] font-semibold uppercase tracking-[0.3px]">
                          {s.label}
                        </div>
                        <div className="text-base font-bold text-[var(--text)] mt-px">
                          {s.value}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Charts row */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4">
                  {/* By company donut */}
                  <GlassPanel>
                    <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
                      Компаниар хуваарилалт
                    </h3>
                    {computerStats.byCompany.length > 0 ? (
                      <div className="flex items-center gap-5">
                        <div
                          className="relative w-[118px] h-[118px] shrink-0 rounded-full"
                          style={{ background: companyDonutBg }}
                        >
                          <div className="absolute inset-5 rounded-full bg-[var(--surface3)]" />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-[9px]">
                          {computerStats.byCompany.map((c, i) => (
                            <div
                              key={c.name}
                              className="flex items-center gap-2"
                            >
                              <span
                                className="w-[9px] h-[9px] rounded-full shrink-0"
                                style={{
                                  background:
                                    COMPANY_PIE_COLORS[
                                      i % COMPANY_PIE_COLORS.length
                                    ],
                                }}
                              />
                              <span className="flex-1 text-xs text-[var(--text2)] truncate">
                                {c.name}
                              </span>
                              <span className="text-[12.5px] font-bold text-[var(--text)]">
                                {c.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <EmptyChart message="Компанийн өгөгдөл алга" />
                    )}
                  </GlassPanel>

                  {/* By brand bars */}
                  <GlassPanel>
                    <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
                      Брэндээр хуваарилалт
                    </h3>
                    {computerStats.byBrand.length > 0 ? (
                      <div className="flex flex-col gap-[13px]">
                        {computerStats.byBrand.map((b) => (
                          <div
                            key={b.name}
                            className="flex items-center gap-3"
                          >
                            <span className="w-[60px] shrink-0 text-xs font-medium text-[var(--text2)] truncate">
                              {b.name}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-[var(--surface2)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${(b.count / maxBrandCount) * 100}%`,
                                  background:
                                    "linear-gradient(90deg, var(--primary), var(--primary2))",
                                }}
                              />
                            </div>
                            <span className="w-6 text-right text-[12.5px] font-bold text-[var(--text)]">
                              {b.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyChart message="Брэндийн өгөгдөл алга" />
                    )}
                  </GlassPanel>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </RoleGuard>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-48 text-[var(--text3)] text-sm">
      {message}
    </div>
  );
}
