"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Monitor,
  Wrench,
  ArrowLeftRight,
  Archive,
  Cpu,
  Calendar,
  TrendingUp,
  ArrowLeft,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { api } from "@/lib/api";
import { GlassPanel, Button, Spinner } from "@/components/ui";
import type { ComputerDashboardResponse } from "@/types/computer";

/** Дизайн: семантик токен палитр (theme дагадаг) */
const PIE_COLORS = [
  "var(--primary2)",
  "var(--blue)",
  "var(--violet)",
  "var(--teal)",
  "var(--ok)",
  "var(--warn)",
];

/** Дизайн: recharts tooltip-ийг glass surface болгоно */
const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--surface3)",
  border: "1px solid var(--hair)",
  borderRadius: 12,
  color: "var(--text)",
  boxShadow: "var(--shadow)",
  fontSize: 12,
};

export default function ComputersDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<ComputerDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await api.get<ComputerDashboardResponse>(
        "/computers/dashboard"
      );
      if (res.success && res.data) setData(res.data);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!data) return null;

  const statusData = [
    { name: "Идэвхтэй", value: data.activeCount, color: "var(--ok)" },
    { name: "Засварт", value: data.inRepairCount, color: "var(--warn)" },
    { name: "Шилжиж буй", value: data.inTransferCount, color: "var(--violet)" },
    { name: "Хасагдсан", value: data.retiredCount, color: "var(--mut)" },
  ].filter((s) => s.value > 0);

  return (
    <div className="animate-float-up">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3 mx-0.5">
          <h3 className="m-0 text-base font-bold text-[var(--text)] tracking-[-0.3px]">
            Хөрөнгийн ерөнхий статистик
          </h3>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowLeft className="w-[15px] h-[15px]" />}
          onClick={() => router.push("/computers")}
          className="!rounded-[11px]"
        >
          Жагсаалт руу
        </Button>
      </div>

      {/* Scope cards (дизайн: icon tile + том тоо) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mb-5">
        <KpiCard
          icon={<Monitor className="w-[22px] h-[22px]" />}
          label="Нийт"
          sub="Бүх бүртгэл"
          value={data.totalCount}
          token="--blue"
        />
        <KpiCard
          icon={<Monitor className="w-[22px] h-[22px]" />}
          label="Идэвхтэй"
          sub="Ашиглагдаж буй"
          value={data.activeCount}
          token="--ok"
        />
        <KpiCard
          icon={<Wrench className="w-[22px] h-[22px]" />}
          label="Засварт"
          sub="Засвар хийгдэж буй"
          value={data.inRepairCount}
          token="--warn"
        />
        <KpiCard
          icon={<ArrowLeftRight className="w-[22px] h-[22px]" />}
          label="Шилжиж буй"
          sub="Шилжүүлэг хүлээж буй"
          value={data.inTransferCount}
          token="--violet"
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mb-5">
        <MiniStat
          icon={<Cpu className="w-4 h-4" />}
          label="Дундаж RAM"
          value={`${data.averageRamGb} GB`}
        />
        <MiniStat
          icon={<Calendar className="w-4 h-4" />}
          label="Дундаж нас"
          value={`${Math.round(data.averageAgeDays)} хоног`}
        />
        <MiniStat
          icon={<TrendingUp className="w-4 h-4" />}
          label="30 хоногийн шилжүүлэг"
          value={data.transfersLast30Days}
        />
        <MiniStat
          icon={<Archive className="w-4 h-4" />}
          label="Хасагдсан"
          value={data.retiredCount}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Status pie */}
        <GlassPanel className="!rounded-[20px]">
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
            Төлөв тус бүрийн хуваарилалт
          </h3>
          {statusData.length === 0 ? (
            <p className="text-xs text-[var(--text3)] italic py-10 text-center">
              Өгөгдөл алга
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={false}
                >
                  {statusData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </GlassPanel>

        {/* Brand bars */}
        <GlassPanel className="!rounded-[20px]">
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
            Брэнд тус бүр
          </h3>
          {data.byBrand.length === 0 ? (
            <p className="text-xs text-[var(--text3)] italic py-10 text-center">
              Өгөгдөл алга
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.byBrand.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--hair)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "var(--text3)" }}
                  axisLine={{ stroke: "var(--hair)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--text3)" }}
                  allowDecimals={false}
                  axisLine={{ stroke: "var(--hair)" }}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: "var(--surface2)" }}
                />
                <Bar
                  dataKey="count"
                  fill="var(--primary2)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </GlassPanel>

        {/* Per company */}
        <GlassPanel className="lg:col-span-2 !rounded-[20px]">
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
            Компани тус бүр
          </h3>
          {data.byCompany.length === 0 ? (
            <p className="text-xs text-[var(--text3)] italic py-10 text-center">
              Өгөгдөл алга
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.byCompany.map((c, i) => {
                const max = Math.max(...data.byCompany.map((x) => x.count));
                const pct = (c.count / max) * 100;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-[12.5px] text-[var(--text2)] w-40 truncate">
                      {c.name}
                    </span>
                    <div className="flex-1 bg-[var(--surface2)] border border-[var(--hair2)] rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: PIE_COLORS[i % PIE_COLORS.length],
                        }}
                      />
                    </div>
                    <span className="text-[13px] font-bold text-[var(--text)] w-10 text-right">
                      {c.count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  sub,
  value,
  token,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  value: number;
  token: string;
}) {
  return (
    <GlassPanel padding="md" className="!rounded-[19px]">
      <div className="flex items-center gap-3">
        <div
          className="w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0"
          style={{
            background: `color-mix(in srgb, var(${token}) 12%, transparent)`,
            color: `var(${token})`,
          }}
        >
          {icon}
        </div>
        <div className="text-left leading-[1.25] min-w-0">
          <div className="text-sm font-bold text-[var(--text)]">{label}</div>
          <div className="text-[11.5px] text-[var(--text3)] truncate">
            {sub}
          </div>
        </div>
      </div>
      <div className="flex items-end justify-between mt-4">
        <div className="text-[30px] font-extrabold tracking-[-1px] text-[var(--text)]">
          {value}
        </div>
      </div>
    </GlassPanel>
  );
}

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex items-center gap-2.5 bg-[var(--surface2)] border border-[var(--hair)] rounded-[13px] px-3 py-2.5">
      <div className="text-[var(--primary2)]">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-[var(--text3)] uppercase font-semibold tracking-[.4px]">
          {label}
        </div>
        <div className="text-sm font-bold text-[var(--text)] truncate">
          {value}
        </div>
      </div>
    </div>
  );
}
