"use client";

import { useState, useEffect, useCallback, type CSSProperties } from "react";
import { useDebounced } from "@/hooks/useDebounced";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  X,
  Clock,
  User,
  Minus,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "@/hooks/useRealtime";
import { api } from "@/lib/api";
import { cn, formatDateTime, getInitials } from "@/lib/utils";
import {
  TICKET_STATUS_LABELS,
  TICKET_PRIORITY_LABELS,
  type TicketStatus,
  type TicketPriority,
} from "@/lib/constants";
import { Button, Pagination, Spinner } from "@/components/ui";
import { TicketDrawer } from "@/components/tickets/TicketDrawer";
import type { TicketListItem } from "@/types/ticket";
import type { PagedResult } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "", label: "Бүх төлөв" },
  { value: "New", label: "Шинэ" },
  { value: "Accepted", label: "Хүлээн авсан" },
  { value: "InProgress", label: "Шийдвэрлэж байна" },
  { value: "Closed", label: "Хаагдсан" },
];

/** Эрэмбэлэх chip-үүд (хуучин sortable багануудтай ижил key) */
const SORT_CHIPS: { key: string; label: string }[] = [
  { key: "createdAt", label: "Огноо" },
  { key: "ticketNumber", label: "Дугаар" },
  { key: "title", label: "Гарчиг" },
  { key: "priority", label: "Зэрэглэл" },
  { key: "status", label: "Төлөв" },
];

/** Дизайн: төлөв бүрийн semantic токен өнгө */
const STATUS_TOKEN: Record<TicketStatus, string> = {
  New: "var(--blue)",
  Accepted: "var(--warn)",
  InProgress: "var(--violet)",
  Closed: "var(--ok)",
};

/** Дизайн: зэрэглэл бүрийн токен өнгө */
const PRIORITY_TOKEN: Record<TicketPriority, string> = {
  Low: "var(--mut)",
  Medium: "var(--blue)",
  High: "var(--warn)",
  Urgent: "var(--rose)",
};

const PRIORITY_ICON: Record<TicketPriority, LucideIcon> = {
  Low: ChevronDown,
  Medium: Minus,
  High: ChevronUp,
  Urgent: AlertTriangle,
};

/** color-mix суурьтай pill style (дизайны хэл) */
function pillStyle(token: string): CSSProperties {
  return {
    color: token,
    background: `color-mix(in srgb, ${token} 12%, transparent)`,
    border: `1px solid color-mix(in srgb, ${token} 26%, transparent)`,
  };
}

/** Үүссэнээс хойшх хугацааны шошго + өнгө */
function ticketAge(createdAt: string, status: TicketStatus) {
  const mins = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000)
  );
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  const label =
    mins < 60 ? `${mins} мин` : hours < 24 ? `${hours} цаг` : `${days} хоног`;
  const color =
    status === "Closed"
      ? "var(--mut)"
      : hours >= 72
        ? "var(--rose)"
        : hours >= 24
          ? "var(--warn)"
          : "var(--ok)";
  return { label, color };
}

export default function TicketsPage() {
  const router = useRouter();
  const { isAdminOrAbove } = useAuth();

  const [data, setData] = useState<PagedResult<TicketListItem> | null>(null);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortDesc, setSortDesc] = useState(true);

  // Тикетийн баруун слайд drawer
  const [drawerId, setDrawerId] = useState<string | null>(null);

  // Үсэг бүрээр биш, бичихээ зогсоход л хайна
  const debouncedSearch = useDebounced(search);

  const fetchTickets = useCallback(
    async (silent = false) => {
      // silent = ард талын автомат шинэчлэлт (spinner үзүүлэхгүй)
      if (!silent) setLoading(true);
      const params: Record<string, string | number | boolean> = {
        page,
        pageSize: 20,
        sortBy,
        sortDescending: sortDesc,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (statusFilter) params.status = statusFilter;

      const endpoint = isAdminOrAbove ? "/tickets" : "/tickets/my";
      const res = await api.get<PagedResult<TicketListItem>>(endpoint, params);

      if (res.success && res.data) {
        setData(res.data);
      }
      setLoading(false);
    },
    [page, sortBy, sortDesc, debouncedSearch, statusFilter, isAdminOrAbove]
  );

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Бодит цагийн шинэчлэлт: сервер SignalR-ээр түлхэхэд шууд шинэчилнэ
  // (шинэ дуудлага, төлөв/хуваарилалтын өөрчлөлт — polling-гүй)
  useRealtime("tickets-changed", () => fetchTickets(true));

  // Fallback: цонх фокус авахад шинэчилнэ (холболт түр тасарсан үеийн даатгал)
  useEffect(() => {
    const onFocus = () => fetchTickets(true);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchTickets]);

  // Санамж: шүүлтүүр солигдоход хуудсыг ТУХАЙН handler дотор нь 1 болгоно
  // (нэг render-т багцлагдаж, хуучин хуудсаар нэмэлт хүсэлт явахгүй)

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortDesc(!sortDesc);
    } else {
      setSortBy(key);
      setSortDesc(true);
    }
  };

  const items = data?.items ?? [];
  const hasFilter = Boolean(search || statusFilter);

  return (
    <div className="animate-float-up">
      {/* Status tabs + search + үйлдлүүд */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="flex gap-1 p-1 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] w-fit flex-wrap">
          {STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.value);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] text-[12.5px] font-semibold transition-all",
                  active
                    ? "btn-primary-grad"
                    : "text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--surface2)]"
                )}
              >
                {opt.value && (
                  <span
                    className="w-[7px] h-[7px] rounded-full shrink-0"
                    style={{
                      background: active
                        ? "var(--on-primary)"
                        : STATUS_TOKEN[opt.value as TicketStatus],
                    }}
                  />
                )}
                {opt.label}
                {active && data && (
                  <span
                    className="min-w-[20px] px-1.5 py-px rounded-full text-[10.5px] font-bold text-center"
                    style={{
                      background:
                        "color-mix(in srgb, var(--on-primary) 22%, transparent)",
                    }}
                  >
                    {data.totalCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2 h-10 px-[13px] min-w-[240px] rounded-xl bg-[var(--surface2)] border border-[var(--hair)] transition-colors focus-within:border-[var(--primary2)]">
          <Search className="w-4 h-4 text-[var(--text3)] shrink-0" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Дугаар, гарчиг, нэрээр хайх..."
            className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13px] text-t1 placeholder:text-[var(--text3)]"
          />
        </div>

        {hasFilter && (
          <Button
            variant="secondary"
            icon={<X className="w-3.5 h-3.5" />}
            className="h-10 rounded-xl"
            onClick={() => {
              setSearch("");
              setStatusFilter("");
              setPage(1);
            }}
          >
            Цэвэрлэх
          </Button>
        )}

        <Button
          icon={<Plus className="w-4 h-4" />}
          className="h-10 rounded-xl"
          onClick={() => router.push("/tickets/create")}
        >
          Тикет үүсгэх
        </Button>
      </div>

      {/* Sort chips + нийт тоо */}
      <div className="flex items-center gap-[9px] mb-3.5 flex-wrap">
        <span className="text-xs font-semibold text-t3">Эрэмбэлэх:</span>
        <div className="flex gap-[7px] flex-wrap">
          {SORT_CHIPS.map((c) => {
            const active = sortBy === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => handleSort(c.key)}
                className={cn(
                  "inline-flex items-center gap-1 h-7 px-3 rounded-full text-xs font-semibold border transition-colors",
                  active
                    ? "text-[var(--primary2)]"
                    : "bg-[var(--surface2)] border-[var(--hair)] text-[var(--text2)] hover:bg-[var(--surface3)] hover:text-[var(--text)]"
                )}
                style={
                  active
                    ? {
                        background:
                          "color-mix(in srgb, var(--primary2) 12%, transparent)",
                        borderColor:
                          "color-mix(in srgb, var(--primary2) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {c.label}
                {active && <span>{sortDesc ? "↓" : "↑"}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex-1" />
        <span className="text-xs text-t3">
          Нийт <b className="font-bold text-t2">{data?.totalCount ?? 0}</b> тикет
        </span>
      </div>

      {loading ? (
        <div className="glass flex items-center justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <div className="glass py-[60px] text-center text-[13px] text-t3">
          Тикет олдсонгүй
        </div>
      ) : (
        <>
          {/* DESKTOP хүснэгт */}
          <div className="hidden md:block glass overflow-hidden">
            <div className="grid grid-cols-[44px_minmax(0,1fr)_150px_150px_104px] gap-2.5 items-center px-4 h-[46px] text-[10.5px] font-bold uppercase tracking-[0.5px] text-t3 border-b border-[var(--hair)] bg-[var(--surface2)]">
              <span className="text-center">Зэрэг</span>
              <span>Тикет / Хүсэлт гаргагч</span>
              <span>Төлөв</span>
              <span>Хариуцагч</span>
              <span className="text-right">Хугацаа</span>
            </div>
            {items.map((t) => {
              const PrIcon = PRIORITY_ICON[t.priority];
              const age = ticketAge(t.createdAt, t.status);
              return (
                <div
                  key={t.id}
                  onClick={() => setDrawerId(t.id)}
                  className="relative grid grid-cols-[44px_minmax(0,1fr)_150px_150px_104px] gap-2.5 items-center px-4 py-3 border-b border-[var(--hair2)] last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--surface2)]"
                >
                  {/* Зэрэглэлийн accent зураас */}
                  <div
                    className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full"
                    style={{ background: PRIORITY_TOKEN[t.priority] }}
                  />
                  {/* Зэрэглэлийн tinted tile */}
                  <div
                    title={TICKET_PRIORITY_LABELS[t.priority]}
                    className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center mx-auto"
                    style={{
                      background: `color-mix(in srgb, ${PRIORITY_TOKEN[t.priority]} 12%, transparent)`,
                      color: PRIORITY_TOKEN[t.priority],
                    }}
                  >
                    <PrIcon className="w-[17px] h-[17px]" />
                  </div>
                  {/* Тикет / хүсэлт гаргагч */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-[var(--primary2)] shrink-0">
                        {t.ticketNumber}
                      </span>
                      <span className="text-[13.5px] font-semibold text-t1 truncate shrink-0 max-w-[56%]">
                        {t.title}
                      </span>
                      {t.description && (
                        <>
                          <span className="w-[3px] h-[3px] rounded-full bg-[var(--text3)] shrink-0" />
                          <span className="text-xs text-t3 truncate flex-1 min-w-0">
                            {t.description}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-[7px] mt-[3px] min-w-0">
                      <span className="text-[11px] text-t2 truncate max-w-[48%]">
                        {t.fullName}
                      </span>
                      <span className="w-[3px] h-[3px] rounded-full bg-[var(--text3)] shrink-0" />
                      <span className="text-[11px] text-t3 truncate">
                        {t.companyName}
                      </span>
                    </div>
                  </div>
                  {/* Төлөв pill */}
                  <span
                    className="inline-flex items-center gap-1.5 w-fit max-w-full px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={pillStyle(STATUS_TOKEN[t.status])}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: STATUS_TOKEN[t.status] }}
                    />
                    <span className="truncate">
                      {TICKET_STATUS_LABELS[t.status]}
                    </span>
                  </span>
                  {/* Хариуцагч */}
                  <div className="flex items-center gap-2 min-w-0">
                    {t.assignedToName ? (
                      <>
                        <div
                          className="w-[29px] h-[29px] rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                          style={{
                            background:
                              "linear-gradient(135deg, var(--violet), var(--primary2))",
                          }}
                        >
                          {getInitials(t.assignedToName)}
                        </div>
                        <span className="text-xs text-t2 truncate">
                          {t.assignedToName}
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="w-[29px] h-[29px] rounded-full border-[1.5px] border-dashed border-[var(--hair)] flex items-center justify-center shrink-0">
                          <User className="w-[13px] h-[13px] text-[var(--text3)]" />
                        </div>
                        <span className="text-[11.5px] italic text-t3 truncate">
                          Хариуцагчгүй
                        </span>
                      </>
                    )}
                  </div>
                  {/* Хугацаа */}
                  <div
                    className="flex flex-col items-end gap-1"
                    title={formatDateTime(t.createdAt)}
                  >
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
                      style={pillStyle(age.color)}
                    >
                      <Clock className="w-3 h-3 opacity-90 shrink-0" />
                      {age.label}
                    </span>
                    <span className="text-[10px] text-t3 whitespace-nowrap tracking-[0.2px]">
                      {formatDateTime(t.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* MOBILE карт grid */}
          <div className="grid md:hidden grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-[13px]">
            {items.map((t) => {
              const PrIcon = PRIORITY_ICON[t.priority];
              const age = ticketAge(t.createdAt, t.status);
              return (
                <div
                  key={t.id}
                  onClick={() => setDrawerId(t.id)}
                  className="glass relative overflow-hidden p-4 flex flex-col gap-3 cursor-pointer transition-all duration-200 hover:shadow-[var(--shadow-lg)] hover:border-[var(--ring)]"
                >
                  <div
                    className="absolute left-0 right-0 top-0 h-[3px]"
                    style={{
                      background: `linear-gradient(90deg, ${PRIORITY_TOKEN[t.priority]}, transparent)`,
                    }}
                  />
                  {/* Дээд хэсэг: зэрэглэлийн tile + дугаар + гарчиг */}
                  <div className="flex items-start gap-3">
                    <div
                      className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                      style={{
                        background: `color-mix(in srgb, ${PRIORITY_TOKEN[t.priority]} 12%, transparent)`,
                        color: PRIORITY_TOKEN[t.priority],
                      }}
                    >
                      <PrIcon className="w-[17px] h-[17px]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-[7px]">
                        <span className="font-mono text-[11px] font-bold text-[var(--primary2)]">
                          {t.ticketNumber}
                        </span>
                        <span className="w-[3px] h-[3px] rounded-full bg-[var(--text3)]" />
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: age.color }}
                        >
                          {age.label}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-t1 mt-[3px] leading-[1.35] line-clamp-2">
                        {t.title}
                      </div>
                    </div>
                  </div>
                  {/* Badge мөр */}
                  <div className="flex items-center gap-[7px] flex-wrap">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
                      style={pillStyle(STATUS_TOKEN[t.status])}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ background: STATUS_TOKEN[t.status] }}
                      />
                      {TICKET_STATUS_LABELS[t.status]}
                    </span>
                    <span
                      className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold"
                      style={pillStyle(PRIORITY_TOKEN[t.priority])}
                    >
                      {TICKET_PRIORITY_LABELS[t.priority]}
                    </span>
                  </div>
                  {/* Хүсэлт гаргагч + хариуцагч */}
                  <div className="flex flex-col gap-[5px] pt-[11px] border-t border-[var(--hair2)]">
                    <div className="flex items-center gap-[7px] text-xs text-t2 min-w-0">
                      <User className="w-[13px] h-[13px] text-[var(--text3)] shrink-0" />
                      <span className="truncate">{t.fullName}</span>
                      <span className="text-[var(--text3)]">·</span>
                      <span className="text-t3 truncate">{t.companyName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {t.assignedToName ? (
                        <div className="flex items-center gap-[7px]">
                          <div
                            className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-white text-[9.5px] font-bold shrink-0"
                            style={{
                              background:
                                "linear-gradient(135deg, var(--violet), var(--primary2))",
                            }}
                          >
                            {getInitials(t.assignedToName)}
                          </div>
                          <span className="text-xs text-t2">
                            {t.assignedToName}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-[7px]">
                          <span className="w-[22px] h-[22px] rounded-full border-[1.5px] border-dashed border-[var(--hair)] flex items-center justify-center shrink-0">
                            <User className="w-3 h-3 text-[var(--text3)]" />
                          </span>
                          <span className="text-[11.5px] italic text-t3">
                            Хариуцагчгүй
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Pagination */}
      {data && data.totalPages > 1 && (
        <Pagination
          page={data.page}
          pageSize={data.pageSize}
          totalCount={data.totalCount}
          totalPages={data.totalPages}
          onPageChange={setPage}
        />
      )}

      {/* Тикетийн баруун слайд drawer (жагсаалт дээр) */}
      <TicketDrawer
        ticketId={drawerId}
        onClose={() => setDrawerId(null)}
        onChanged={() => fetchTickets(true)}
      />
    </div>
  );
}
