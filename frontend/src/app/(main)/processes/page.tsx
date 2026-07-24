"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Inbox,
  Wrench,
  Archive,
  ChevronRight,
  User as UserIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime, cn } from "@/lib/utils";
import { GlassPanel, Badge, Spinner, EmptyState, Pagination } from "@/components/ui";

const PAGE_SIZE = 20;
type ProcessView = "pending" | "history";
import {
  PROCESS_TYPE_LABELS,
  PROCESS_STATUS_LABELS,
  type ProcessType,
  type ProcessRequestListItem,
  type ProcessRequestStatus,
} from "@/types/computerProcess";

const STATUS_BADGE_VARIANTS: Record<
  ProcessRequestStatus,
  "warning" | "success" | "danger" | "neutral"
> = {
  PendingApproval: "warning",
  Completed: "success",
  Rejected: "danger",
  Cancelled: "neutral",
};

const TYPE_COLORS: Record<ProcessType, string> = {
  Repair: "var(--blue)",
  Retirement: "var(--violet)",
};

export default function ProcessesHubPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialType = (searchParams.get("type") as ProcessType) || "Repair";

  const [type, setType] = useState<ProcessType>(initialType);
  const [view, setView] = useState<ProcessView>("pending");
  const [items, setItems] = useState<ProcessRequestListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    const base =
      type === "Repair" ? "/computer-repairs" : "/computer-retirements";
    const endpoint = view === "pending" ? `${base}/pending-my-approval` : base;
    const res = await api.get<ProcessRequestListItem[]>(endpoint);
    if (res.success && res.data) setItems(res.data);
    else setItems([]);
    setLoading(false);
  }, [type, view]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Төрөл/харагдац солиход хуудсыг эхнээс
  useEffect(() => {
    setPage(1);
  }, [type, view]);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="animate-float-up">
      <div className="flex items-center justify-between gap-3 mb-[18px] flex-wrap">
        <div className="flex gap-1 p-1 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] w-fit">
          <TabButton
            active={type === "Repair"}
            onClick={() => setType("Repair")}
            icon={<Wrench className="w-4 h-4" />}
            label="Засвар"
          />
          <TabButton
            active={type === "Retirement"}
            onClick={() => setType("Retirement")}
            icon={<Archive className="w-4 h-4" />}
            label="Акт хасагдалт"
          />
        </div>

        {/* Хүлээгдэж буй / Түүх харагдац */}
        <div className="flex gap-1 p-1 rounded-[12px] bg-[var(--surface2)] border border-[var(--hair)] w-fit">
          <ViewButton
            active={view === "pending"}
            onClick={() => setView("pending")}
            label="Хүлээгдэж буй"
          />
          <ViewButton
            active={view === "history"}
            onClick={() => setView("history")}
            label="Түүх"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={<Inbox className="w-10 h-10" />}
            message={
              view === "pending"
                ? `Танаас ${PROCESS_TYPE_LABELS[type]} батлах хүсэлт алга`
                : `${PROCESS_TYPE_LABELS[type]}-ын түүх алга`
            }
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-3">
          {pageItems.map((item) => {
            const color = TYPE_COLORS[item.type];
            const TypeIcon = item.type === "Repair" ? Wrench : Archive;
            return (
              <div
                key={item.id}
                onClick={() => router.push(`/processes/${item.id}`)}
                className="glass glass-hover p-4 flex items-center gap-4 cursor-pointer hover:border-[var(--ring)]"
              >
                <div
                  className="w-[46px] h-[46px] rounded-[13px] flex items-center justify-center shrink-0"
                  style={{
                    background: `color-mix(in srgb, ${color} 14%, transparent)`,
                    color,
                  }}
                >
                  <TypeIcon className="w-[22px] h-[22px]" strokeWidth={1.85} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-[11.5px] font-bold text-[var(--primary2)]">
                      {item.assetCode}
                    </span>
                    <span className="text-[14px] font-bold text-[var(--text)]">
                      {item.computerLabel}
                    </span>
                    <Badge variant="info" size="sm">
                      {PROCESS_TYPE_LABELS[item.type]}
                    </Badge>
                  </div>
                  <div className="text-[12px] text-[var(--text2)] mt-1 truncate max-w-[520px]">
                    {item.description}
                  </div>
                  <div className="flex items-center gap-[7px] text-[11.5px] text-[var(--text3)] mt-1.5">
                    <UserIcon className="w-[13px] h-[13px]" strokeWidth={1.9} />
                    <span>{item.requestedByName}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-[7px] shrink-0">
                  <Badge
                    variant={
                      STATUS_BADGE_VARIANTS[
                        item.status as ProcessRequestStatus
                      ]
                    }
                    size="sm"
                  >
                    {
                      PROCESS_STATUS_LABELS[
                        item.status as ProcessRequestStatus
                      ]
                    }
                  </Badge>
                  <span className="text-[11px] text-[var(--text3)] whitespace-nowrap">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <ChevronRight className="w-[18px] h-[18px] text-[var(--text3)] shrink-0" />
              </div>
            );
          })}

          {items.length > PAGE_SIZE && (
            <div className="mt-1">
              <Pagination
                page={currentPage}
                pageSize={PAGE_SIZE}
                totalCount={items.length}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ViewButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-3.5 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-all",
        active
          ? "btn-primary-grad"
          : "text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--surface3)]"
      )}
    >
      {label}
    </button>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-[13px] font-semibold transition-all",
        active
          ? "btn-primary-grad"
          : "text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--surface3)]"
      )}
    >
      {icon}
      {label}
      {typeof count === "number" && (
        <span
          className="min-w-[20px] h-5 px-1.5 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center"
          style={
            active
              ? { background: "rgba(255,255,255,.22)", color: "var(--on-primary)" }
              : { background: "var(--surface3)", color: "var(--text2)" }
          }
        >
          {count}
        </span>
      )}
    </button>
  );
}
