"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileSpreadsheet,
  X,
  Ticket,
  Clock,
  CheckCircle,
  TrendingUp,
  Monitor,
  Filter,
  BarChart3,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime, cn } from "@/lib/utils";
import {
  TICKET_STATUS_LABELS,
  TICKET_PRIORITY_LABELS,
  CALL_TYPE_LABELS,
  type TicketStatus,
  type TicketPriority,
  type CallType,
} from "@/lib/constants";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import { Button, Table, Spinner, type Column } from "@/components/ui";
import { ComputerReportTab } from "@/components/reports/ComputerReportTab";
import type { ReportSummary, ReportRow } from "@/types/report";
import toast from "react-hot-toast";

type ReportTab = "ticket" | "computer";

const STATUS_OPTIONS = [
  { value: "", label: "Бүх төлөв" },
  { value: "New", label: "Шинэ" },
  { value: "Accepted", label: "Хүлээн авсан" },
  { value: "InProgress", label: "Шийдвэрлэж байна" },
  { value: "Closed", label: "Хаагдсан" },
];

const STATUS_TOKEN_COLORS: Record<TicketStatus, string> = {
  New: "var(--blue)",
  Accepted: "var(--warn)",
  InProgress: "var(--violet)",
  Closed: "var(--ok)",
};

const PRIORITY_TOKEN_COLORS: Record<TicketPriority, string> = {
  Low: "var(--mut)",
  Medium: "var(--blue)",
  High: "var(--warn)",
  Urgent: "var(--rose)",
};

const FILTER_CTL =
  "h-10 px-3 rounded-[11px] border border-[var(--hair)] bg-[var(--surface2)] text-[var(--text)] text-[12.5px] outline-none transition-colors focus:border-[var(--primary2)]";

function TokenPill({
  color,
  children,
}: {
  color: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-bold whitespace-nowrap"
      style={{
        color,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        borderColor: `color-mix(in srgb, ${color} 26%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}

interface FilterOption {
  id: string;
  name?: string;
  fullName?: string;
}

export default function ReportsPage() {
  const { isAdminOrAbove } = useAuth();
  const [tab, setTab] = useState<ReportTab>("ticket");
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [engineerId, setEngineerId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [status, setStatus] = useState("");

  // Filter options
  const [engineers, setEngineers] = useState<FilterOption[]>([]);
  const [companies, setCompanies] = useState<FilterOption[]>([]);

  // Load filter options on mount
  // (инженерийн жагсаалт Admin+ policy-той тул бусад рольд fetch хийхгүй)
  useEffect(() => {
    async function loadOptions() {
      const [engRes, compRes] = await Promise.all([
        isAdminOrAbove
          ? api.get<FilterOption[]>("/users/engineers")
          : Promise.resolve(null),
        api.get<FilterOption[]>("/companies"),
      ]);
      if (engRes?.success && engRes.data) setEngineers(engRes.data);
      if (compRes.success && compRes.data) setCompanies(compRes.data);
    }
    loadOptions();
  }, [isAdminOrAbove]);

  const buildParams = useCallback(() => {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    if (engineerId) params.engineerId = engineerId;
    if (companyId) params.companyId = companyId;
    if (status) params.status = status;
    return params;
  }, [dateFrom, dateTo, engineerId, companyId, status]);

  const handlePreview = useCallback(async () => {
    setLoading(true);
    const res = await api.get<ReportSummary>("/reports/preview", buildParams());
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      toast.error("Тайлан ачаалахад алдаа гарлаа");
    }
    setLoading(false);
  }, [buildParams]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.download("/reports/export", buildParams());
      if (res.success && res.data) {
        const url = window.URL.createObjectURL(res.data);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Тайлан_${new Date().toISOString().slice(0, 10)}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
        toast.success("Excel файл татагдлаа");
      }
    } catch {
      toast.error("Экспорт хийхэд алдаа гарлаа");
    }
    setExporting(false);
  };

  const clearFilters = () => {
    setDateFrom("");
    setDateTo("");
    setEngineerId("");
    setCompanyId("");
    setStatus("");
    setReport(null);
  };

  const hasFilters = dateFrom || dateTo || engineerId || companyId || status;

  // ── Derived viz data (presentation only) ──
  const reportRows = report?.rows ?? [];

  const statusBreakdown = (
    [
      ["New", "var(--blue)"],
      ["Accepted", "var(--warn)"],
      ["InProgress", "var(--violet)"],
      ["Closed", "var(--ok)"],
    ] as [TicketStatus, string][]
  ).map(([key, color]) => {
    const count = reportRows.filter((r) => r.status === key).length;
    return {
      key,
      color,
      label: TICKET_STATUS_LABELS[key],
      count,
      pct: reportRows.length
        ? Math.round((count / reportRows.length) * 100)
        : 0,
    };
  });

  const priorityBreakdown = (
    [
      ["Urgent", "var(--rose)"],
      ["High", "var(--warn)"],
      ["Medium", "var(--blue)"],
      ["Low", "var(--mut)"],
    ] as [TicketPriority, string][]
  ).map(([key, color]) => ({
    key,
    color,
    label: TICKET_PRIORITY_LABELS[key],
    count: reportRows.filter((r) => r.priority === key).length,
  }));
  const priorityTotal = priorityBreakdown.reduce((sum, p) => sum + p.count, 0);
  let donutAcc = 0;
  const donutSegments = priorityBreakdown
    .filter((p) => p.count > 0)
    .map((p) => {
      const from = (donutAcc / Math.max(priorityTotal, 1)) * 360;
      donutAcc += p.count;
      const to = (donutAcc / Math.max(priorityTotal, 1)) * 360;
      return `${p.color} ${from.toFixed(1)}deg ${to.toFixed(1)}deg`;
    });
  const priorityDonut =
    donutSegments.length > 0
      ? `conic-gradient(${donutSegments.join(", ")})`
      : "var(--surface2)";

  const summaryCards = report
    ? [
        {
          label: "Нийт тикет",
          value: report.totalTickets,
          icon: Ticket,
          color: "var(--blue)",
        },
        {
          label: "Нээлттэй",
          value: report.openTickets,
          icon: Clock,
          color: "var(--warn)",
        },
        {
          label: "Хаагдсан",
          value: report.closedTickets,
          icon: CheckCircle,
          color: "var(--ok)",
        },
        {
          label: "Дундаж хугацаа",
          value: `${report.avgResolutionHours}ц`,
          icon: TrendingUp,
          color: "var(--violet)",
        },
      ]
    : [];

  const columns: Column<ReportRow>[] = [
    {
      key: "ticketNumber",
      header: "Дугаар",
      width: "w-[130px]",
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[var(--primary2)]">
          {row.ticketNumber}
        </span>
      ),
    },
    {
      key: "title",
      header: "Гарчиг",
      render: (row) => (
        <span className="text-[var(--text)] font-semibold line-clamp-1 text-[13px]">
          {row.title}
        </span>
      ),
    },
    {
      key: "companyName",
      header: "Компани",
      render: (row) => (
        <span className="text-[var(--text2)] text-[13px]">
          {row.companyName}
        </span>
      ),
    },
    {
      key: "requesterName",
      header: "Хүсэлт гаргагч",
      render: (row) => (
        <span className="text-[var(--text2)] text-[13px]">
          {row.requesterName}
        </span>
      ),
    },
    {
      key: "callType",
      header: "Төрөл",
      render: (row) => (
        <span className="text-[var(--text3)] text-xs">
          {CALL_TYPE_LABELS[row.callType as CallType] ?? row.callType}
        </span>
      ),
    },
    {
      key: "status",
      header: "Төлөв",
      render: (row) => (
        <TokenPill
          color={STATUS_TOKEN_COLORS[row.status as TicketStatus] ?? "var(--mut)"}
        >
          {TICKET_STATUS_LABELS[row.status as TicketStatus] ?? row.status}
        </TokenPill>
      ),
    },
    {
      key: "priority",
      header: "Зэрэглэл",
      render: (row) => (
        <TokenPill
          color={
            PRIORITY_TOKEN_COLORS[row.priority as TicketPriority] ??
            "var(--mut)"
          }
        >
          {TICKET_PRIORITY_LABELS[row.priority as keyof typeof TICKET_PRIORITY_LABELS] ?? row.priority}
        </TokenPill>
      ),
    },
    {
      key: "assignedTo",
      header: "Хариуцагч",
      render: (row) => (
        <span className="text-[var(--text2)] text-[13px]">
          {row.assignedTo || "—"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Үүсгэсэн",
      render: (row) => (
        <span className="text-[var(--text3)] text-xs">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "resolutionHours",
      header: "Шийдсэн (цаг)",
      align: "right" as const,
      render: (row) => (
        <span className="text-[var(--text2)] text-[13px]">
          {row.resolutionHours != null ? `${row.resolutionHours}ц` : "—"}
        </span>
      ),
    },
  ];

  return (
    <RoleGuard
      roles={["SuperAdmin", "Admin", "Accountant", "HRManager"]}
      permission="canViewReports"
    >
      <div className="animate-float-up">
        {/* Header: tabs + actions */}
        <div className="flex flex-wrap items-center gap-3 mb-[18px]">
          <div className="flex gap-1 p-1 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] w-fit">
            <button
              type="button"
              onClick={() => setTab("ticket")}
              className={cn(
                "inline-flex items-center gap-2 h-9 px-4 rounded-[10px] text-[13px] transition-all",
                tab === "ticket"
                  ? "btn-primary-grad font-bold"
                  : "font-semibold text-[var(--text2)] hover:text-[var(--text)]"
              )}
            >
              <Ticket className="w-4 h-4" />
              Тикет
            </button>
            <button
              type="button"
              onClick={() => setTab("computer")}
              className={cn(
                "inline-flex items-center gap-2 h-9 px-4 rounded-[10px] text-[13px] transition-all",
                tab === "computer"
                  ? "btn-primary-grad font-bold"
                  : "font-semibold text-[var(--text2)] hover:text-[var(--text)]"
              )}
            >
              <Monitor className="w-4 h-4" />
              Компьютер
            </button>
          </div>
          <div className="flex-1" />
          {tab === "ticket" && (
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl text-[13px] font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                border:
                  "1px solid color-mix(in srgb, var(--ok) 28%, transparent)",
                background: "color-mix(in srgb, var(--ok) 10%, transparent)",
                color: "var(--ok)",
              }}
            >
              {exporting ? (
                <Spinner size="sm" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Excel татах
            </button>
          )}
        </div>

        {tab === "computer" ? (
          <ComputerReportTab />
        ) : (
          <>
            {/* Compact filter bar */}
            <div className="glass flex flex-wrap items-center gap-2.5 px-4 py-3.5 mb-[18px]">
              <div className="flex items-center gap-2 pr-1 text-[var(--text2)]">
                <Filter
                  className="w-4 h-4"
                  style={{ color: "var(--primary2)" }}
                />
                <span className="text-[12.5px] font-semibold">Шүүлт:</span>
              </div>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className={FILTER_CTL}
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className={FILTER_CTL}
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={cn(FILTER_CTL, "cursor-pointer")}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {companies.length > 0 && (
                <select
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className={cn(FILTER_CTL, "cursor-pointer")}
                >
                  <option value="">Бүх компани</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name ?? ""}
                    </option>
                  ))}
                </select>
              )}
              {engineers.length > 0 && (
                <select
                  value={engineerId}
                  onChange={(e) => setEngineerId(e.target.value)}
                  className={cn(FILTER_CTL, "cursor-pointer")}
                >
                  <option value="">Бүх инженер</option>
                  {engineers.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName ?? ""}
                    </option>
                  ))}
                </select>
              )}
              <div className="flex-1" />
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-[11px] border border-[var(--hair)] bg-transparent text-[var(--text3)] text-xs font-semibold transition-colors hover:bg-[var(--surface2)] hover:text-[var(--text)]"
                >
                  <X className="w-3.5 h-3.5" />
                  Цэвэрлэх
                </button>
              )}
              <Button
                icon={<BarChart3 className="w-4 h-4" />}
                onClick={handlePreview}
                loading={loading}
              >
                Тайлан гаргах
              </Button>
            </div>

            {/* Results */}
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Spinner size="lg" />
              </div>
            ) : report ? (
              <>
                {/* Summary cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
                  {summaryCards.map((s) => {
                    const Icon = s.icon;
                    const tint = `color-mix(in srgb, ${s.color} 12%, transparent)`;
                    return (
                      <div
                        key={s.label}
                        className="glass relative overflow-hidden p-5"
                      >
                        <div
                          className="absolute top-0 right-0 w-20 h-20 rounded-full opacity-60 blur-[20px] translate-x-[30%] -translate-y-[30%]"
                          style={{ background: tint }}
                        />
                        <div className="relative">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                            style={{ background: tint, color: s.color }}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="text-[30px] font-extrabold tracking-[-1px] text-[var(--text)]">
                            {s.value}
                          </div>
                          <div className="text-xs text-[var(--text2)] mt-px">
                            {s.label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Viz row */}
                <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4 mb-4">
                  <div className="glass px-[22px] py-5">
                    <h3 className="text-sm font-bold text-[var(--text)] mb-[18px]">
                      Төлөвөөр задаргаа
                    </h3>
                    <div className="flex flex-col gap-3.5">
                      {statusBreakdown.map((b) => (
                        <div key={b.key}>
                          <div className="flex justify-between text-[12.5px] mb-1.5">
                            <span className="inline-flex items-center gap-[7px] font-medium text-[var(--text2)]">
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ background: b.color }}
                              />
                              {b.label}
                            </span>
                            <span className="font-bold text-[var(--text)]">
                              {b.count}{" "}
                              <span className="font-medium text-[var(--text3)]">
                                · {b.pct}%
                              </span>
                            </span>
                          </div>
                          <div className="h-[9px] rounded-full bg-[var(--surface2)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${b.pct}%`,
                                background: b.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="glass px-[22px] py-5">
                    <h3 className="text-sm font-bold text-[var(--text)] mb-3.5">
                      Зэрэглэлээр
                    </h3>
                    <div className="flex items-center gap-[18px]">
                      <div
                        className="relative w-[104px] h-[104px] flex-shrink-0 rounded-full"
                        style={{ background: priorityDonut }}
                      >
                        <div className="absolute inset-[18px] rounded-full flex flex-col items-center justify-center bg-[var(--surface3)]">
                          <span className="text-xl font-extrabold text-[var(--text)]">
                            {priorityTotal}
                          </span>
                          <span className="text-[9.5px] text-[var(--text3)]">
                            нийт
                          </span>
                        </div>
                      </div>
                      <div className="flex-1 flex flex-col gap-2">
                        {priorityBreakdown.map((l) => (
                          <div key={l.key} className="flex items-center gap-2">
                            <span
                              className="w-[9px] h-[9px] rounded-full flex-shrink-0"
                              style={{ background: l.color }}
                            />
                            <span className="flex-1 text-xs text-[var(--text2)]">
                              {l.label}
                            </span>
                            <span className="text-[12.5px] font-bold text-[var(--text)]">
                              {l.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Data table */}
                <Table
                  columns={columns}
                  data={report.rows}
                  rowKey={(row) => row.ticketNumber}
                  emptyMessage="Тикет олдсонгүй"
                />

                {report.rows.length > 0 && (
                  <div className="flex items-center justify-between mt-3 px-1">
                    <span className="text-xs text-[var(--text3)]">
                      Нийт {report.rows.length} тикет
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<FileSpreadsheet className="w-4 h-4" />}
                      onClick={handleExport}
                      loading={exporting}
                    >
                      Excel татах
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <div className="glass px-10 py-[70px] text-center">
                <div
                  className="w-[72px] h-[72px] mx-auto mb-4 rounded-[20px] flex items-center justify-center"
                  style={{
                    background:
                      "color-mix(in srgb, var(--primary) 10%, transparent)",
                  }}
                >
                  <BarChart3
                    className="w-9 h-9"
                    style={{ color: "var(--primary2)" }}
                  />
                </div>
                <h3 className="text-base font-bold text-[var(--text)] mb-1">
                  Тайлан үүсгэхэд бэлэн
                </h3>
                <p className="text-[13px] text-[var(--text3)]">
                  Шүүлтүүрээ тохируулаад{" "}
                  <b className="text-[var(--text2)]">
                    &quot;Тайлан гаргах&quot;
                  </b>{" "}
                  товчийг дарна уу
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </RoleGuard>
  );
}
