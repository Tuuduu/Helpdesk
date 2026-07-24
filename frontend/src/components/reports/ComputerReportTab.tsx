"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileSpreadsheet,
  X,
  Monitor,
  HardDrive,
  Cpu,
  Calendar,
  Filter,
  BarChart3,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, cn } from "@/lib/utils";
import {
  COMPUTER_STATUS_LABELS,
  COMPUTER_KIND_LABELS,
  type ComputerStatus,
  type ComputerKind,
} from "@/lib/constants";
import { Button, Table, Spinner, type Column } from "@/components/ui";
import type {
  ComputerReportSummary,
  ComputerReportRow,
} from "@/types/computer";
import toast from "react-hot-toast";

const STATUS_OPTIONS = [
  { value: "", label: "Бүх төлөв" },
  { value: "Active", label: "Идэвхтэй" },
  { value: "InRepair", label: "Засварт" },
  { value: "InTransfer", label: "Шилжиж буй" },
  { value: "Retired", label: "Хасагдсан" },
];

const KIND_OPTIONS = [
  { value: "", label: "Бүх төрөл" },
  { value: "Desktop", label: "Суурин" },
  { value: "Laptop", label: "Зөөврийн" },
];

const STATUS_TOKEN_COLORS: Record<ComputerStatus, string> = {
  Active: "var(--ok)",
  InRepair: "var(--warn)",
  InTransfer: "var(--violet)",
  Retired: "var(--mut)",
};

const KIND_TOKEN_COLORS: Record<ComputerKind, string> = {
  Desktop: "var(--blue)",
  Laptop: "var(--violet)",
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

interface CompanyOption {
  id: string;
  name: string;
}

export function ComputerReportTab() {
  const [report, setReport] = useState<ComputerReportSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [brand, setBrand] = useState("");
  const [department, setDepartment] = useState("");

  const [companies, setCompanies] = useState<CompanyOption[]>([]);

  useEffect(() => {
    api.get<CompanyOption[]>("/companies").then((res) => {
      if (res.success && res.data) setCompanies(res.data);
    });
  }, []);

  const buildParams = useCallback(() => {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    if (companyId) params.companyId = companyId;
    if (status) params.status = status;
    if (kind) params.kind = kind;
    if (brand.trim()) params.brand = brand.trim();
    if (department.trim()) params.department = department.trim();
    return params;
  }, [dateFrom, dateTo, companyId, status, kind, brand, department]);

  const handlePreview = useCallback(async () => {
    setLoading(true);
    const res = await api.get<ComputerReportSummary>(
      "/computers/report/preview",
      buildParams()
    );
    if (res.success && res.data) setReport(res.data);
    else toast.error("Тайлан ачаалахад алдаа гарлаа");
    setLoading(false);
  }, [buildParams]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.download(
        "/computers/report/export",
        buildParams()
      );
      if (res.success && res.data) {
        const url = window.URL.createObjectURL(res.data);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Компьютер_тайлан_${new Date()
          .toISOString()
          .slice(0, 10)}.xlsx`;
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
    setCompanyId("");
    setStatus("");
    setKind("");
    setBrand("");
    setDepartment("");
    setReport(null);
  };

  const hasFilters =
    dateFrom || dateTo || companyId || status || kind || brand || department;

  // ── Derived viz data (presentation only) ──
  const reportRows = report?.rows ?? [];

  const statusBreakdown = (
    [
      ["Active", "var(--ok)"],
      ["InRepair", "var(--warn)"],
      ["InTransfer", "var(--violet)"],
      ["Retired", "var(--mut)"],
    ] as [ComputerStatus, string][]
  ).map(([key, color]) => ({
    key,
    color,
    label: COMPUTER_STATUS_LABELS[key],
    count: reportRows.filter((r) => r.status === key).length,
  }));
  const statusTotal = statusBreakdown.reduce((sum, b) => sum + b.count, 0);
  let donutAcc = 0;
  const donutSegments = statusBreakdown
    .filter((b) => b.count > 0)
    .map((b) => {
      const from = (donutAcc / Math.max(statusTotal, 1)) * 360;
      donutAcc += b.count;
      const to = (donutAcc / Math.max(statusTotal, 1)) * 360;
      return `${b.color} ${from.toFixed(1)}deg ${to.toFixed(1)}deg`;
    });
  const statusDonut =
    donutSegments.length > 0
      ? `conic-gradient(${donutSegments.join(", ")})`
      : "var(--surface2)";

  const brandCounts = new Map<string, number>();
  for (const r of reportRows) {
    const name = r.brand || "Бусад";
    brandCounts.set(name, (brandCounts.get(name) ?? 0) + 1);
  }
  const brandBars = Array.from(brandCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));
  const brandMax = brandBars.length > 0 ? brandBars[0].count : 1;
  const BRAND_BAR_COLORS = [
    "var(--primary2)",
    "var(--blue)",
    "var(--violet)",
    "var(--teal)",
    "var(--warn)",
  ];

  const summaryCards = report
    ? [
        {
          label: "Нийт",
          value: String(report.totalCount),
          icon: Monitor,
          color: "var(--blue)",
        },
        {
          label: "Идэвхтэй",
          value: String(report.activeCount),
          icon: Monitor,
          color: "var(--ok)",
        },
        {
          label: "Засварт",
          value: String(report.inRepairCount),
          icon: HardDrive,
          color: "var(--warn)",
        },
        {
          label: "Дундаж RAM",
          value: `${report.averageRamGb} GB`,
          icon: Cpu,
          color: "var(--violet)",
        },
        {
          label: "Дундаж нас",
          value: `${Math.round(report.averageAgeDays)} хоног`,
          icon: Calendar,
          color: "var(--teal)",
        },
      ]
    : [];

  const columns: Column<ComputerReportRow>[] = [
    {
      key: "assetCode",
      header: "Код",
      width: "w-[130px]",
      render: (r) => (
        <span className="font-mono text-xs font-bold text-[var(--primary2)]">
          {r.assetCode}
        </span>
      ),
    },
    {
      key: "kind",
      header: "Төрөл",
      render: (r) => (
        <TokenPill
          color={KIND_TOKEN_COLORS[r.kind as ComputerKind] ?? "var(--mut)"}
        >
          {COMPUTER_KIND_LABELS[r.kind as ComputerKind] ?? r.kind}
        </TokenPill>
      ),
    },
    {
      key: "brand",
      header: "Брэнд / Загвар",
      render: (r) => (
        <div className="min-w-0">
          <div className="font-semibold text-[var(--text)] text-[13px] truncate">
            {r.brand}
          </div>
          <div className="text-[11px] text-[var(--text3)] truncate">
            {r.model}
          </div>
          {r.monitor && (
            <div className="text-[11px] text-[var(--text3)] mt-0.5 truncate">
              Дэлгэц: {r.monitor}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "cpu",
      header: "CPU / RAM / GPU",
      render: (r) => (
        <div className="min-w-0">
          <div className="text-xs text-[var(--text2)] line-clamp-1">
            {r.cpu}
          </div>
          <div className="text-[11px] text-[var(--text3)]">{r.ramGb} GB</div>
          {r.gpu && (
            <div className="text-[11px] text-[var(--text3)] line-clamp-1">
              {r.gpu}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "storages",
      header: "Storage",
      render: (r) => (
        <span className="text-xs text-[var(--text2)]">
          {r.storages || "—"}
        </span>
      ),
    },
    {
      key: "macAddress",
      header: "MAC / Домайн",
      render: (r) => (
        <div>
          <span className="font-mono text-[11px] text-[var(--text3)] line-clamp-2">
            {r.macAddress || "—"}
          </span>
          {r.domainName && (
            <div className="font-mono text-[11px] text-[var(--primary2)] mt-0.5">
              {r.domainName}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "ownerName",
      header: "Эзэмшигч",
      render: (r) => (
        <div className="min-w-0">
          <div className="text-[13px] text-[var(--text)] truncate">
            {r.ownerName}
          </div>
          <div className="text-[11px] text-[var(--text3)] truncate">
            {r.position}
          </div>
          {r.department && (
            <div className="text-[11px] text-[var(--text3)] truncate">
              {r.department}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "companyName",
      header: "Компани",
      render: (r) => (
        <span className="text-[var(--text2)] text-[13px]">
          {r.companyName}
        </span>
      ),
    },
    {
      key: "accessories",
      header: "Дагалдах",
      render: (r) => (
        <span className="text-xs text-[var(--text2)] line-clamp-2">
          {r.accessories || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Төлөв",
      render: (r) => (
        <TokenPill
          color={
            STATUS_TOKEN_COLORS[r.status as ComputerStatus] ?? "var(--mut)"
          }
        >
          {COMPUTER_STATUS_LABELS[r.status as ComputerStatus] ?? r.status}
        </TokenPill>
      ),
    },
    {
      key: "createdAt",
      header: "Бүртгэсэн",
      render: (r) => (
        <span className="text-[var(--text3)] text-xs">
          {formatDate(r.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <>
      {/* Compact filter bar */}
      <div className="glass flex flex-wrap items-center gap-2.5 px-4 py-3.5 mb-[18px]">
        <div className="flex items-center gap-2 pr-1 text-[var(--text2)]">
          <Filter className="w-4 h-4" style={{ color: "var(--primary2)" }} />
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
        {companies.length > 0 && (
          <select
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className={cn(FILTER_CTL, "cursor-pointer")}
          >
            <option value="">Бүх компани</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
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
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className={cn(FILTER_CTL, "cursor-pointer")}
        >
          {KIND_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Брэнд..."
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className={cn(FILTER_CTL, "w-[130px] placeholder:text-[var(--text3)]")}
        />
        <input
          type="text"
          placeholder="Хэлтэс..."
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className={cn(FILTER_CTL, "w-[120px] placeholder:text-[var(--text3)]")}
        />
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

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : report ? (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-4">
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
                    <div className="text-[26px] font-extrabold tracking-[-1px] text-[var(--text)] whitespace-nowrap">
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
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-4 mb-4">
            <div className="glass px-[22px] py-5">
              <h3 className="text-sm font-bold text-[var(--text)] mb-4">
                Төлөвөөр
              </h3>
              <div className="flex items-center gap-[18px]">
                <div
                  className="relative w-[110px] h-[110px] flex-shrink-0 rounded-full"
                  style={{ background: statusDonut }}
                >
                  <div className="absolute inset-[19px] rounded-full flex flex-col items-center justify-center bg-[var(--surface3)]">
                    <span className="text-[22px] font-extrabold text-[var(--text)]">
                      {statusTotal}
                    </span>
                    <span className="text-[9.5px] text-[var(--text3)]">
                      нийт
                    </span>
                  </div>
                </div>
                <div className="flex-1 flex flex-col gap-2">
                  {statusBreakdown.map((l) => (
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
            <div className="glass px-[22px] py-5">
              <h3 className="text-sm font-bold text-[var(--text)] mb-4">
                Брэндээр
              </h3>
              {brandBars.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {brandBars.map((b, i) => (
                    <div key={b.name} className="flex items-center gap-3">
                      <span className="w-16 text-xs font-medium text-[var(--text2)] truncate">
                        {b.name}
                      </span>
                      <div className="flex-1 h-[9px] rounded-full bg-[var(--surface2)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.round(
                              (b.count / Math.max(brandMax, 1)) * 100
                            )}%`,
                            background:
                              BRAND_BAR_COLORS[i % BRAND_BAR_COLORS.length],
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
                <p className="text-[13px] text-[var(--text3)]">
                  Мэдээлэл алга
                </p>
              )}
            </div>
          </div>

          {/* Data table */}
          <Table
            columns={columns}
            data={report.rows}
            rowKey={(row) => row.assetCode}
            emptyMessage="Компьютер олдсонгүй"
          />

          {report.rows.length > 0 && (
            <div className="flex items-center justify-between mt-3 px-1">
              <span className="text-xs text-[var(--text3)]">
                Нийт {report.rows.length} компьютер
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
              background: "color-mix(in srgb, var(--primary) 10%, transparent)",
            }}
          >
            <Monitor className="w-9 h-9" style={{ color: "var(--primary2)" }} />
          </div>
          <h3 className="text-base font-bold text-[var(--text)] mb-1">
            Тайлан үүсгэхэд бэлэн
          </h3>
          <p className="text-[13px] text-[var(--text3)]">
            Шүүлтүүрээ тохируулаад{" "}
            <b className="text-[var(--text2)]">&quot;Тайлан гаргах&quot;</b>{" "}
            товчийг дарна уу
          </p>
        </div>
      )}
    </>
  );
}
