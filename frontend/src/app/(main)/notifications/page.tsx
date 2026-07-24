"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, ChevronRight, ArrowRightLeft, Ticket } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { useRealtime } from "@/hooks/useRealtime";
import { Button, Spinner } from "@/components/ui";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  relatedTicketId?: string;
  relatedTransferId?: string;
  createdAt: string;
}

/** Мэдэгдлийн төрлөөс дүрс + өнгө сонгоно */
function iconFor(n: NotificationItem) {
  if (n.relatedTransferId || n.type.startsWith("ComputerTransfer"))
    return { Icon: ArrowRightLeft, tone: "var(--violet)" };
  if (n.relatedTicketId || n.type.startsWith("Ticket"))
    return { Icon: Ticket, tone: "var(--blue)" };
  return { Icon: Bell, tone: "var(--primary2)" };
}

/** Дизайн: Танд ирсэн бүх мэдэгдлийн inbox */
export default function NotificationsInboxPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchAll = useCallback(async () => {
    const res = await api.get<NotificationItem[]>("/notifications", {
      limit: 100,
    });
    if (res.success && res.data) setItems(res.data);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Шинэ мэдэгдэл push ирмэгц жагсаалт шинэчлэгдэнэ
  useRealtime("notifications-changed", fetchAll);

  const unread = items?.filter((n) => !n.isRead).length ?? 0;

  const markAll = async () => {
    setMarkingAll(true);
    await api.patch("/notifications/read-all", {});
    setItems((prev) => prev?.map((n) => ({ ...n, isRead: true })) ?? null);
    setMarkingAll(false);
  };

  const open = async (n: NotificationItem) => {
    if (!n.isRead) {
      await api.patch(`/notifications/${n.id}/read`, {});
      setItems((prev) =>
        prev?.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) ?? null
      );
    }
    if (n.relatedTransferId) router.push(`/transfers/${n.relatedTransferId}`);
    else if (n.relatedTicketId) router.push(`/tickets/${n.relatedTicketId}`);
  };

  return (
    <div className="animate-float-up max-w-[760px]">
      {/* Толгой */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <h3 className="text-base font-bold text-t1">Танд ирсэн мэдэгдэл</h3>
        {unread > 0 && (
          <span
            className="text-[11px] font-bold text-white px-[9px] py-[2px] rounded-full"
            style={{ background: "var(--rose)" }}
          >
            {unread} шинэ
          </span>
        )}
        <div className="flex-1" />
        {unread > 0 && (
          <Button
            variant="secondary"
            size="sm"
            icon={<Check className="w-[15px] h-[15px]" />}
            loading={markingAll}
            onClick={markAll}
          >
            Бүгдийг уншсан болгох
          </Button>
        )}
      </div>

      {/* Жагсаалт */}
      {items === null ? (
        <div className="glass flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <div className="glass py-[60px] text-center text-[13px] text-t3">
          Мэдэгдэл алга
        </div>
      ) : (
        <div className="flex flex-col gap-[11px]">
          {items.map((n) => {
            const { Icon, tone } = iconFor(n);
            return (
              <div
                key={n.id}
                onClick={() => open(n)}
                className="glass glass-hover flex items-start gap-3.5 p-4 cursor-pointer"
                style={
                  !n.isRead
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--primary2) 30%, transparent)",
                      }
                    : undefined
                }
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: `color-mix(in srgb, ${tone} 13%, transparent)`,
                    color: tone,
                  }}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.9} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-t1">{n.title}</span>
                    {!n.isRead && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: "var(--rose)" }}
                      />
                    )}
                  </div>
                  <div className="text-[12.5px] text-t2 mt-[3px] leading-[1.5]">
                    {n.message}
                  </div>
                  <div className="text-[11px] text-t3 mt-[5px]">
                    {formatDateTime(n.createdAt)}
                  </div>
                </div>
                <ChevronRight className="w-[18px] h-[18px] shrink-0 self-center text-[var(--text3)]" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
