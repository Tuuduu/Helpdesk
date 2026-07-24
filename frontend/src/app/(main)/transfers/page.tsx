"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Inbox,
  CheckCircle2,
  ArrowRightLeft,
  ArrowRight,
  ChevronRight,
  Layers,
} from "lucide-react";
import { api } from "@/lib/api";
import { useRealtime } from "@/hooks/useRealtime";
import { formatDateTime, cn } from "@/lib/utils";
import {
  TRANSFER_STATUS_LABELS,
  type TransferRequestStatus,
} from "@/lib/constants";
import { Badge, Spinner, Pagination } from "@/components/ui";
import type { TransferRequestListItem } from "@/types/computer";

type Tab = "all" | "receiver" | "approver";

const PAGE_SIZE = 20;

const STATUS_BADGE_VARIANT: Record<
  TransferRequestStatus,
  "success" | "warning" | "danger" | "info" | "neutral"
> = {
  PendingApproval: "warning",
  PendingReceiver: "info",
  Approved: "success",
  Rejected: "danger",
  Cancelled: "neutral",
};

export default function TransfersHubPage() {
  const router = useRouter();

  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<TransferRequestListItem[]>([]);
  const [receiverCount, setReceiverCount] = useState(0);
  const [approverCount, setApproverCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  // Таб солиход эсвэл жагсаалт богиносоход хуудсыг эхнээс
  useEffect(() => {
    setPage(1);
  }, [tab]);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const fetch = useCallback(async () => {
    setLoading(true);
    const endpoint =
      tab === "all"
        ? "/computer-transfers"
        : tab === "receiver"
          ? "/computer-transfers/pending-receiver"
          : "/computer-transfers/pending-my-approval";
    const res = await api.get<TransferRequestListItem[]>(endpoint);
    if (res.success && res.data) setItems(res.data);
    else setItems([]);
    setLoading(false);
  }, [tab]);

  // Хүлээн авах / батлах табуудын count-ыг ачаалах
  useEffect(() => {
    api
      .get<TransferRequestListItem[]>("/computer-transfers/pending-receiver")
      .then((res) => {
        if (res.success && res.data) setReceiverCount(res.data.length);
      });
    api
      .get<TransferRequestListItem[]>("/computer-transfers/pending-my-approval")
      .then((res) => {
        if (res.success && res.data) setApproverCount(res.data.length);
      });
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  // Бодит цагийн шинэчлэлт: шилжүүлгийн өөрчлөлтөд жагсаалт + табын тоо шинэчлэгдэнэ
  useRealtime("transfers-changed", () => {
    fetch();
    api
      .get<TransferRequestListItem[]>("/computer-transfers/pending-receiver")
      .then((res) => {
        if (res.success && res.data) setReceiverCount(res.data.length);
      });
    api
      .get<TransferRequestListItem[]>("/computer-transfers/pending-my-approval")
      .then((res) => {
        if (res.success && res.data) setApproverCount(res.data.length);
      });
  });

  return (
    <div className="animate-float-up">
      {/* Tabs (дизайн: Бүгд + Хүлээн авах + Миний батлах) */}
      <div className="flex gap-1 p-1 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] w-fit mb-[18px] flex-wrap">
        <TabButton
          active={tab === "all"}
          onClick={() => setTab("all")}
          icon={<Layers className="w-4 h-4" />}
          label="Бүгд"
        />
        <TabButton
          active={tab === "receiver"}
          onClick={() => setTab("receiver")}
          icon={<Inbox className="w-4 h-4" />}
          label="Хүлээн авах"
          count={receiverCount > 0 ? receiverCount : undefined}
        />
        {approverCount > 0 && (
          <TabButton
            active={tab === "approver"}
            onClick={() => setTab("approver")}
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Миний батлах"
            count={approverCount}
          />
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <div className="glass px-10 py-[60px] text-center">
          <div
            className="w-[60px] h-[60px] mx-auto mb-3.5 rounded-[18px] flex items-center justify-center"
            style={{
              background: "color-mix(in srgb, var(--primary) 9%, transparent)",
            }}
          >
            <Inbox className="w-[30px] h-[30px] text-[var(--text3)]" />
          </div>
          <p className="text-[13.5px] text-[var(--text3)]">
            {tab === "all"
              ? "Шилжүүлгийн хүсэлт алга — шинэ хүсэлт үүсвэл энд гарна."
              : tab === "receiver"
                ? "Хүлээн авах хүсэлт алга — шинэ хүсэлт ирвэл энд гарна."
                : "Танаас батлах хүсэлт алга — шинэ хүсэлт ирвэл энд гарна."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {pageItems.map((item) => (
            <div
              key={item.id}
              onClick={() => router.push(`/transfers/${item.id}`)}
              className="glass glass-hover flex items-center gap-4 p-4 cursor-pointer hover:border-[var(--ring)]"
            >
              <div
                className="w-[46px] h-[46px] rounded-[13px] shrink-0 flex items-center justify-center"
                style={{
                  background:
                    "color-mix(in srgb, var(--primary) 12%, transparent)",
                }}
              >
                <ArrowRightLeft className="w-[22px] h-[22px] text-[var(--primary2)]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-[11.5px] font-bold text-[var(--primary2)]">
                    {item.assetCode}
                  </span>
                  <span className="text-[14px] font-bold text-[var(--text)]">
                    {item.computerLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[12.5px] text-[var(--text2)] mt-[5px] min-w-0">
                  <span>{item.fromUserName}</span>
                  <ArrowRight className="w-[15px] h-[15px] shrink-0 text-[var(--primary2)]" />
                  <span className="font-semibold text-[var(--text)]">
                    {item.toUserName}
                  </span>
                  {item.toUserDepartment && (
                    <span className="text-[var(--text3)] truncate">
                      · {item.toUserDepartment}
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] text-[var(--text3)] mt-1 truncate max-w-[520px]">
                  Шалтгаан: {item.reason}
                </div>
              </div>
              <div className="flex flex-col items-end gap-[7px] shrink-0">
                <Badge
                  variant={
                    STATUS_BADGE_VARIANT[item.status as TransferRequestStatus]
                  }
                  size="sm"
                >
                  {TRANSFER_STATUS_LABELS[item.status as TransferRequestStatus]}
                </Badge>
                <span className="text-[11px] text-[var(--text3)] whitespace-nowrap">
                  {formatDateTime(item.createdAt)}
                </span>
              </div>
              <ChevronRight className="w-[18px] h-[18px] shrink-0 text-[var(--text3)]" />
            </div>
          ))}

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
        "inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-[12.5px] font-semibold transition-all",
        active
          ? "btn-primary-grad shadow-sm"
          : "text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--surface2)]"
      )}
    >
      {icon}
      {label}
      {typeof count === "number" && (
        <span
          className={cn(
            "min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center",
            active
              ? "bg-white/25"
              : "bg-[var(--surface3)] text-[var(--text2)] border border-[var(--hair)]"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
