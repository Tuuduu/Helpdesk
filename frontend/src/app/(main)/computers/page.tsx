"use client";

import { useState, useEffect, useCallback, type CSSProperties } from "react";
import { useDebounced } from "@/hooks/useDebounced";
import { useRouter } from "next/navigation";
import {
  Monitor,
  Laptop,
  Layers,
  Building2,
  Archive,
  ArrowLeftRight,
  Plus,
  Search,
  Box,
  History,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";
import {
  COMPUTER_STATUS_LABELS,
  COMPUTER_KIND_LABELS,
  type ComputerStatus,
  type ComputerKind,
  type UserRole,
} from "@/lib/constants";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { Button, Table, Pagination, Spinner, type Column } from "@/components/ui";
import type { ComputerListItem, ReserveHistoryItem } from "@/types/computer";
import type { PagedResult } from "@/types/api";

// ── Scope + статус тохиргоо ─────────────────────────────────────────

type Scope = "mine" | "all" | "company" | "reserve";

/** Роль бүрд харагдах scope картууд */
const VISIBLE_SCOPES: Partial<Record<UserRole, Scope[]>> = {
  SuperAdmin: ["mine", "all", "company", "reserve"],
  Admin: ["mine", "all", "company", "reserve"],
  ITStorekeeper: ["mine", "all", "company", "reserve"],
  // Нягтлан — өөрийн компанийн хөрөнгө + МТА нөөц
  Accountant: ["mine", "company", "reserve"],
  // Хүний нөөц — нөөцөөс сонгож хуваарилах
  HRManager: ["mine", "reserve"],
};

/** Нөөцөөс ажилтанд хуваарилах хүсэлт үүсгэж чадах роль */
const CAN_ASSIGN_FROM_RESERVE: UserRole[] = [
  "SuperAdmin",
  "Admin",
  "ITStorekeeper",
  "HRManager",
];

const XL_COLS: Record<number, string> = {
  1: "xl:grid-cols-1",
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
};

const STATUS_TONES: Record<ComputerStatus, string> = {
  Active: "var(--ok)",
  InRepair: "var(--warn)",
  InTransfer: "var(--violet)",
  Retired: "var(--mut)",
};

/** Статус шүүлтүүр чипүүд (дизайн: өнгөт цэгтэй легенд) */
const STATUS_CHIPS: { value: ComputerStatus; label: string; color: string }[] = [
  { value: "Active", label: "Идэвхтэй", color: "var(--ok)" },
  { value: "InRepair", label: "Засварт", color: "var(--warn)" },
  { value: "InTransfer", label: "Шилжиж буй", color: "var(--violet)" },
  { value: "Retired", label: "Хасагдсан", color: "var(--mut)" },
];

/** Hero градиентийн палитр — asset code-оор тогтмол сонгоно */
const HERO_GRADIENTS: [string, string][] = [
  ["#3b82f6", "#1d4ed8"],
  ["#0d9488", "#0f766e"],
  ["#e0526a", "#be3a52"],
  ["#7b5cff", "#5b3fd6"],
  ["#6b7280", "#4b5563"],
  ["#0ea5e9", "#0369a1"],
];
function heroGrad(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h + code.charCodeAt(i)) % 997;
  const [a, b] = HERO_GRADIENTS[h % HERO_GRADIENTS.length];
  return `linear-gradient(140deg, ${a}, ${b})`;
}

function StatusPill({ status }: { status: ComputerStatus }) {
  const tone = STATUS_TONES[status] ?? "var(--mut)";
  return (
    <span
      className="inline-flex items-center px-2.5 py-1 text-[11px] font-bold rounded-full border whitespace-nowrap shrink-0"
      style={{
        color: tone,
        background: `color-mix(in srgb, ${tone} 12%, transparent)`,
        borderColor: `color-mix(in srgb, ${tone} 26%, transparent)`,
      }}
    >
      {COMPUTER_STATUS_LABELS[status]}
    </span>
  );
}

interface CompanyOption {
  id: string;
  name: string;
}

interface ScopeCounts {
  mine: number;
  mineActive: number;
  all: number;
  companies: number;
  company: number;
  companyActive: number;
  reserve: number;
}

export default function ComputersListPage() {
  const router = useRouter();
  const { user, role, canAddComputers } = useAuth();

  const visibleScopes: Scope[] =
    (role && VISIBLE_SCOPES[role]) || ["mine", "all", "company", "reserve"];
  const canAssignFromReserve = !!role && CAN_ASSIGN_FROM_RESERVE.includes(role);

  // Анхдагч scope: Admin төрлийнхөнд "Бүгд", Нягтланд "Компани", ХН-д "Нөөц"
  const [scope, setScope] = useState<Scope>(() => {
    if (role === "Accountant") return "company";
    if (role === "HRManager") return "reserve";
    return visibleScopes.includes("all") ? "all" : "mine";
  });
  const [counts, setCounts] = useState<ScopeCounts | null>(null);

  const [data, setData] = useState<PagedResult<ComputerListItem> | null>(null);
  const [mineItems, setMineItems] = useState<ComputerListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  // Үсэг бүрээр биш, бичихээ зогсоход л хайна
  const debouncedSearch = useDebounced(search);
  const [statusFilter, setStatusFilter] = useState<ComputerStatus | "">("");
  const [page, setPage] = useState(1);

  // Нөөц данс: компьютерууд / хөдөлгөөний түүх харагдац
  const [reserveView, setReserveView] = useState<"items" | "history">("items");
  const [history, setHistory] = useState<ReserveHistoryItem[] | null>(null);

  // Нөөцийн хөдөлгөөний түүх ачаалах
  useEffect(() => {
    if (scope !== "reserve" || reserveView !== "history") return;
    let active = true;
    api.get<ReserveHistoryItem[]>("/computers/reserve/history").then((res) => {
      if (active && res.success && res.data) setHistory(res.data);
    });
    return () => {
      active = false;
    };
  }, [scope, reserveView]);

  // ── Scope тоонуудыг ачаалах (нэг удаа) ──
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function loadCounts() {
      const [mine, all, reserve, comp, compActive, companies] =
        await Promise.all([
          api.get<ComputerListItem[]>("/computers/me"),
          api.get<PagedResult<ComputerListItem>>("/computers", {
            page: 1,
            pageSize: 1,
          }),
          api.get<PagedResult<ComputerListItem>>("/computers", {
            reserveOnly: true,
            page: 1,
            pageSize: 1,
          }),
          api.get<PagedResult<ComputerListItem>>("/computers", {
            companyId: user!.companyId,
            page: 1,
            pageSize: 1,
          }),
          api.get<PagedResult<ComputerListItem>>("/computers", {
            companyId: user!.companyId,
            status: "Active",
            page: 1,
            pageSize: 1,
          }),
          api.get<CompanyOption[]>("/companies"),
        ]);
      if (!active) return;
      const mineList = mine.success && mine.data ? mine.data : [];
      setCounts({
        mine: mineList.length,
        mineActive: mineList.filter((c) => c.status === "Active").length,
        all: all.data?.totalCount ?? 0,
        companies: companies.data?.length ?? 0,
        company: comp.data?.totalCount ?? 0,
        companyActive: compActive.data?.totalCount ?? 0,
        reserve: reserve.data?.totalCount ?? 0,
      });
    }
    loadCounts();
    return () => {
      active = false;
    };
  }, [user]);

  // ── Идэвхтэй scope-ийн жагсаалт ачаалах ──
  const fetchList = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    if (scope === "mine") {
      const res = await api.get<ComputerListItem[]>("/computers/me");
      let items = res.success && res.data ? res.data : [];
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.trim().toLowerCase();
        items = items.filter(
          (c) =>
            c.assetCode.toLowerCase().includes(q) ||
            c.brand.toLowerCase().includes(q) ||
            c.model.toLowerCase().includes(q)
        );
      }
      if (statusFilter) items = items.filter((c) => c.status === statusFilter);
      setMineItems(items);
      setData(null);
      setLoading(false);
      return;
    }

    const params: Record<string, string | number | boolean> = {
      page,
      pageSize: 12,
    };
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (statusFilter) params.status = statusFilter;
    if (scope === "company") params.companyId = user.companyId;
    if (scope === "reserve") params.reserveOnly = true;

    const res = await api.get<PagedResult<ComputerListItem>>(
      "/computers",
      params
    );
    if (res.success && res.data) setData(res.data);
    setLoading(false);
  }, [scope, page, debouncedSearch, statusFilter, user]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // Санамж: хуудсын reset-ийг scope/шүүлтүүрийн handler дотор хийнэ

  const isCardView = scope === "mine" || scope === "reserve";
  const items = scope === "mine" ? mineItems : data?.items ?? [];

  // ── Scope картуудын тодорхойлолт ──
  const scopeCards: {
    key: Scope;
    label: string;
    sub: string;
    icon: typeof Monitor;
    count: number;
    foot: string;
  }[] = [
    {
      key: "mine",
      label: "Миний компьютер",
      sub: "Надад хариуцагдсан",
      icon: Monitor,
      count: counts?.mine ?? 0,
      foot: `${counts?.mineActive ?? 0} идэвхтэй`,
    },
    {
      key: "all",
      label: "Нийт хөрөнгө",
      sub: "Бүх компьютер",
      icon: Layers,
      count: counts?.all ?? 0,
      foot: `${counts?.companies ?? 0} компани`,
    },
    {
      key: "company",
      label: user?.companyName ?? "Миний компани",
      sub: "Миний компани",
      icon: Building2,
      count: counts?.company ?? 0,
      foot: `Идэвхтэй ${counts?.companyActive ?? 0}`,
    },
    {
      key: "reserve",
      label: "Нөөц данс",
      sub: "Сул чөлөөтэй",
      icon: Box,
      count: counts?.reserve ?? 0,
      foot: "Шилжүүлэхэд бэлэн",
    },
  ];

  const headingByScope: Record<Scope, string> = {
    mine: "Миний компьютер",
    all: "Бүх компьютер",
    company: user?.companyName ?? "Миний компани",
    reserve: "Сул чөлөөтэй компьютер",
  };
  const subHeadingByScope: Record<Scope, string> = {
    mine: "Надад хариуцагдсан",
    all: "Нийт хөрөнгө",
    company: "Компанийн хөрөнгө",
    reserve: "Шилжүүлэхэд бэлэн",
  };

  // ── Хүснэгтийн багана (all / company scope) ──
  const columns: Column<ComputerListItem>[] = [
    {
      key: "assetCode",
      header: "Код",
      width: "w-[130px]",
      render: (row) => (
        <span className="font-mono text-[11.5px] font-bold text-[var(--primary2)]">
          {row.assetCode}
        </span>
      ),
    },
    {
      key: "brand",
      header: "Брэнд / Загвар",
      render: (row) => (
        <div className="leading-[1.3] min-w-0">
          <div className="text-[13px] font-semibold text-t1">
            {row.brand} {row.model}
          </div>
          <div className="text-[11px] text-t3">
            {COMPUTER_KIND_LABELS[row.kind as ComputerKind]}
          </div>
        </div>
      ),
    },
    {
      key: "cpu",
      header: "CPU / RAM",
      render: (row) => (
        <div className="leading-[1.3] min-w-0">
          <div className="text-[12.5px] text-t1 line-clamp-1">{row.cpu}</div>
          <div className="text-[11px] text-t3">{row.ramGb} GB RAM</div>
        </div>
      ),
    },
    {
      key: "ownerName",
      header: "Эзэмшигч",
      render: (row) => (
        <div className="leading-[1.3] min-w-0">
          <div className="text-[12.5px] text-t1">{row.ownerName}</div>
          <div className="text-[11px] text-t3">{row.position}</div>
        </div>
      ),
    },
    {
      key: "companyName",
      header: "Компани",
      render: (row) => <span className="text-xs text-t2">{row.companyName}</span>,
    },
    {
      key: "status",
      header: "Төлөв",
      render: (row) => <StatusPill status={row.status as ComputerStatus} />,
    },
  ];

  const shownCards = scopeCards.filter((s) => visibleScopes.includes(s.key));

  return (
    <RoleGuard
      roles={["SuperAdmin", "Admin", "ITStorekeeper", "Accountant", "HRManager"]}
    >
    <div className="animate-float-up">
      {/* Scope картууд (рольд харагдах нь) */}
      <div
        className={`grid grid-cols-2 ${XL_COLS[shownCards.length] ?? "xl:grid-cols-4"} gap-3.5 mb-5`}
      >
        {shownCards.map((s) => {
          const active = scope === s.key;
          const Icon = s.icon;
          const cardStyle: CSSProperties = active
            ? {
                background:
                  "linear-gradient(140deg, var(--primary), var(--primary2))",
                boxShadow: "var(--shadow-lg)",
              }
            : {
                background: "var(--surface)",
                border: "1px solid var(--hair)",
                boxShadow: "var(--shadow)",
              };
          return (
            <button
              key={s.key}
              onClick={() => { setScope(s.key); setPage(1); }}
              className="text-left rounded-[18px] p-[18px] transition-transform hover:-translate-y-[3px]"
              style={cardStyle}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0"
                  style={{
                    background: active
                      ? "rgba(255,255,255,.16)"
                      : "color-mix(in srgb, var(--primary2) 12%, transparent)",
                  }}
                >
                  <Icon
                    className="w-[22px] h-[22px]"
                    style={{ color: active ? "#fff" : "var(--primary2)" }}
                    strokeWidth={1.85}
                  />
                </div>
                <div className="leading-[1.25] min-w-0">
                  <div
                    className="text-sm font-bold truncate"
                    style={{ color: active ? "#fff" : "var(--text)" }}
                  >
                    {s.label}
                  </div>
                  <div
                    className="text-[11.5px] truncate"
                    style={{
                      color: active ? "rgba(255,255,255,.72)" : "var(--text3)",
                    }}
                  >
                    {s.sub}
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between mt-4">
                <div
                  className="text-[30px] font-extrabold tracking-[-1px] leading-none"
                  style={{ color: active ? "#fff" : "var(--text)" }}
                >
                  {counts ? s.count : "—"}
                </div>
                <div
                  className="text-[11.5px] font-semibold"
                  style={{
                    color: active ? "rgba(255,255,255,.72)" : "var(--text3)",
                  }}
                >
                  {s.foot}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Header: гарчиг + count pill | хайлт + статус чипүүд */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h3 className="text-base font-bold tracking-[-0.3px] text-t1">
          {headingByScope[scope]}
        </h3>
        <span className="text-[11.5px] font-semibold text-t2 bg-[var(--surface2)] border border-[var(--hair)] px-2.5 py-[3px] rounded-full">
          {subHeadingByScope[scope]}
        </span>

        {/* Нөөц данс: компьютер / түүх сэлгэгч */}
        {scope === "reserve" && (
          <div className="flex gap-1 p-1 rounded-[11px] bg-[var(--surface2)] border border-[var(--hair)]">
            <button
              onClick={() => setReserveView("items")}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-lg text-[11.5px] font-semibold transition-all ${
                reserveView === "items"
                  ? "btn-primary-grad"
                  : "text-[var(--text2)] hover:text-[var(--text)]"
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              Компьютерууд
            </button>
            <button
              onClick={() => setReserveView("history")}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-lg text-[11.5px] font-semibold transition-all ${
                reserveView === "history"
                  ? "btn-primary-grad"
                  : "text-[var(--text2)] hover:text-[var(--text)]"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Хөдөлгөөний түүх
            </button>
          </div>
        )}

        <div className="flex-1" />

        {/* Хайлт */}
        <div className="flex items-center gap-2 h-9 px-3 rounded-[11px] bg-[var(--surface2)] border border-[var(--hair)] w-[220px] max-w-full">
          <Search className="w-4 h-4 shrink-0 text-[var(--text3)]" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Код, брэнд хайх..."
            className="flex-1 min-w-0 bg-transparent border-none outline-none text-[12.5px] text-t1 placeholder:text-[var(--text3)]"
          />
        </div>

        {/* Статус шүүлтүүр чипүүд */}
        <div className="hidden lg:flex items-center gap-[7px]">
          {STATUS_CHIPS.map((ch) => {
            const on = statusFilter === ch.value;
            return (
              <button
                key={ch.value}
                onClick={() => { setStatusFilter(on ? "" : ch.value); setPage(1); }}
                className="inline-flex items-center gap-1.5 px-[11px] py-[5px] rounded-full text-[11.5px] font-semibold transition-colors"
                style={
                  on
                    ? {
                        color: ch.color,
                        background: `color-mix(in srgb, ${ch.color} 16%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${ch.color} 32%, transparent)`,
                      }
                    : {
                        color: "var(--text2)",
                        background: "var(--surface2)",
                        border: "1px solid var(--hair)",
                      }
                }
              >
                <span
                  className="w-[7px] h-[7px] rounded-full"
                  style={{ background: ch.color }}
                />
                {ch.label}
              </button>
            );
          })}
        </div>

        {/* Шинэ компьютер бүртгэх — SuperAdmin эсвэл эрх олгогдсон хэрэглэгч */}
        {canAddComputers && (
          <Button
            icon={<Plus className="w-4 h-4" />}
            className="h-9 rounded-[11px]"
            onClick={() => router.push("/computers/new")}
          >
            Шинэ
          </Button>
        )}
      </div>

      {/* Нөөцийн хөдөлгөөний түүх */}
      {scope === "reserve" && reserveView === "history" ? (
        <ReserveHistoryPanel
          history={history}
          onOpenComputer={(cid) => router.push(`/computers/${cid}`)}
        />
      ) : loading ? (
        <div className="glass flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <div className="glass py-16 text-center text-[13px] text-t3">
          Компьютер олдсонгүй
        </div>
      ) : isCardView ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((c) => (
            <ComputerCard
              key={c.id}
              c={c}
              scope={scope}
              canTransfer={
                scope === "mine" ? true : canAssignFromReserve
              }
              transferHref={
                scope === "mine"
                  ? `/my-computers/${c.id}/transfer`
                  : `/computers/${c.id}/transfer`
              }
              onDetail={() => router.push(`/computers/${c.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="glass overflow-hidden">
          <Table
            columns={columns}
            data={items}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.push(`/computers/${row.id}`)}
            emptyMessage="Компьютер олдсонгүй"
          />
        </div>
      )}

      {/* Pagination (paged scope-ууд) */}
      {!isCardView && data && data.totalPages > 1 && (
        <Pagination
          page={data.page}
          pageSize={data.pageSize}
          totalCount={data.totalCount}
          totalPages={data.totalPages}
          onPageChange={setPage}
        />
      )}
    </div>
    </RoleGuard>
  );
}

// ── Нөөцийн хөдөлгөөний түүх (хэнээс орсон / хэнд гарсан) ──

function ReserveHistoryPanel({
  history,
  onOpenComputer,
}: {
  history: ReserveHistoryItem[] | null;
  onOpenComputer: (computerId: string) => void;
}) {
  if (history === null) {
    return (
      <div className="glass flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="glass py-16 text-center text-[13px] text-t3">
        Нөөцийн хөдөлгөөний түүх алга — шилжүүлэг бүртгэгдмэгц энд гарна
      </div>
    );
  }

  return (
    <div className="glass overflow-hidden">
      {history.map((h, i) => {
        const isIn = h.direction === "In";
        const tone = isIn ? "var(--ok)" : "var(--blue)";
        const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
        return (
          <div
            key={h.id}
            onClick={() => onOpenComputer(h.computerId)}
            className={`flex items-start gap-3.5 px-5 py-4 cursor-pointer transition-colors hover:bg-[var(--surface2)] ${
              i < history.length - 1 ? "border-b border-[var(--hair2)]" : ""
            }`}
          >
            {/* Чиглэлийн тэмдэг */}
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{
                background: `color-mix(in srgb, ${tone} 13%, transparent)`,
                color: tone,
              }}
            >
              <Icon className="w-5 h-5" strokeWidth={2} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-[10.5px] font-bold px-2 py-px rounded-full"
                  style={{
                    color: tone,
                    background: `color-mix(in srgb, ${tone} 12%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${tone} 26%, transparent)`,
                  }}
                >
                  {isIn ? "Нөөцөд орсон" : "Нөөцөөс гарсан"}
                </span>
                <span className="font-mono text-[11.5px] font-bold text-[var(--primary2)]">
                  {h.assetCode}
                </span>
                <span className="text-[13.5px] font-bold text-t1 truncate">
                  {h.computerLabel}
                </span>
              </div>

              {/* Хэнээс → хэнд */}
              <div className="flex items-center gap-2 text-[12.5px] text-t2 mt-1.5 min-w-0">
                <span className={isIn ? "font-semibold text-t1" : ""}>
                  {h.fromUserName ?? "—"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 rotate-45 shrink-0 text-[var(--text3)]" />
                <span className={!isIn ? "font-semibold text-t1" : ""}>
                  {h.toUserName}
                </span>
              </div>

              {h.reason && (
                <div className="text-[11.5px] text-t3 mt-1 truncate max-w-[560px]">
                  Шалтгаан: {h.reason}
                </div>
              )}
              {h.note && (
                <div className="text-[11.5px] text-t3 mt-0.5 italic truncate max-w-[560px]">
                  Тэмдэглэл: {h.note}
                </div>
              )}
            </div>

            <span className="text-[11px] text-t3 whitespace-nowrap shrink-0 mt-1">
              {formatDateTime(h.transferredAt)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Компьютерийн карт (дизайн: hero градиент + код + спек + үйлдэл) ──

function ComputerCard({
  c,
  scope,
  canTransfer,
  transferHref,
  onDetail,
}: {
  c: ComputerListItem;
  scope: Scope;
  canTransfer: boolean;
  transferHref: string;
  onDetail: () => void;
}) {
  const router = useRouter();
  const KindIcon = c.kind === "Laptop" ? Laptop : Monitor;

  return (
    <div className="glass glass-hover p-0 overflow-hidden">
      {/* Hero */}
      <div
        className="relative h-[118px] flex items-center justify-center"
        style={{ background: heroGrad(c.assetCode) }}
      >
        <KindIcon
          className="w-12 h-12"
          style={{ color: "rgba(255,255,255,.92)" }}
          strokeWidth={1.4}
        />
        <span
          className="absolute top-[9px] left-2.5 text-[10.5px] font-bold text-white px-[9px] py-[3px] rounded-full"
          style={{ background: "rgba(0,0,0,.28)", backdropFilter: "blur(6px)" }}
        >
          {c.assetCode}
        </span>
      </div>

      {/* Body */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="leading-[1.3] min-w-0">
            <div className="text-[14.5px] font-bold text-t1 truncate">
              {c.brand} {c.model}
            </div>
            <div className="text-[11.5px] text-t3 truncate">
              {COMPUTER_KIND_LABELS[c.kind as ComputerKind]} · {c.companyName}
            </div>
          </div>
          <StatusPill status={c.status as ComputerStatus} />
        </div>

        {/* Спек чипүүд */}
        <div className="flex flex-wrap gap-[7px] my-3.5">
          {[c.cpu, `${c.ramGb} GB`].filter(Boolean).map((spec, i) => (
            <span
              key={i}
              className="text-[11px] font-medium text-t2 bg-[var(--surface2)] border border-[var(--hair2)] px-2 py-1 rounded-lg"
            >
              {spec}
            </span>
          ))}
        </div>

        {/* Огноо */}
        <div className="flex items-center gap-2 text-[11.5px] text-t3 pt-[11px] border-t border-[var(--hair2)] mb-3">
          <Archive className="w-3.5 h-3.5 shrink-0" />
          <span>
            {scope === "reserve" ? "Нөөцөд орсон" : "Бүртгэсэн"}:{" "}
            {formatDate(c.createdAt)}
          </span>
        </div>

        {/* Үйлдлүүд */}
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" className="flex-1" onClick={onDetail}>
            Дэлгэрэнгүй
          </Button>
          {canTransfer && c.status === "Active" && (
            <Button
              size="sm"
              className="flex-1"
              icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
              onClick={() => router.push(transferHref)}
            >
              Шилжүүлэх
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
