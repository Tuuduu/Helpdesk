"use client";

import { useState, useEffect, useCallback, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  User,
  Building2,
  Phone,
  Monitor,
  Briefcase,
  UserCheck,
  Clock,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import {
  TICKET_STATUS_LABELS,
  TICKET_PRIORITY_LABELS,
  CALL_TYPE_LABELS,
  type TicketStatus,
  type TicketPriority,
  type CallType,
} from "@/lib/constants";
import {
  GlassPanel,
  Button,
  SelectMenu,
  Textarea,
  Modal,
  Spinner,
} from "@/components/ui";
import { FeedbackPanel } from "@/components/tickets/FeedbackPanel";
import type { TicketResponse, TicketHistoryItem } from "@/types/ticket";
import toast from "react-hot-toast";

interface EngineerOption {
  id: string;
  fullName: string;
}

const STATUS_OPTIONS = [
  { value: "New", label: "Шинэ" },
  { value: "Accepted", label: "Хүлээн авсан" },
  { value: "InProgress", label: "Шийдвэрлэж байна" },
  { value: "Closed", label: "Хаагдсан" },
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

/** color-mix суурьтай pill style (дизайны хэл) */
function pillStyle(token: string): CSSProperties {
  return {
    color: token,
    background: `color-mix(in srgb, ${token} 12%, transparent)`,
    border: `1px solid color-mix(in srgb, ${token} 26%, transparent)`,
  };
}

export default function TicketDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const router = useRouter();
  const { user, isAdminOrAbove, isSuperAdmin } = useAuth();

  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Status update modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<TicketStatus>("Accepted");
  const [statusNote, setStatusNote] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);

  // Assign modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [engineers, setEngineers] = useState<EngineerOption[]>([]);
  const [selectedEngineer, setSelectedEngineer] = useState("");
  const [assignLoading, setAssignLoading] = useState(false);
  const [claimLoading, setClaimLoading] = useState(false);

  const fetchTicket = useCallback(async () => {
    const res = await api.get<TicketResponse>(`/tickets/${params.id}`);
    if (res.success && res.data) {
      setTicket(res.data);
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    fetchTicket();
  }, [fetchTicket]);

  const handleUpdateStatus = async () => {
    setStatusLoading(true);
    const res = await api.patch<TicketResponse>(
      `/tickets/${params.id}/status`,
      { newStatus, note: statusNote || undefined }
    );
    if (res.success && res.data) {
      setTicket(res.data);
      setStatusModalOpen(false);
      setStatusNote("");
      toast.success("Төлөв амжилттай өөрчлөгдлөө");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setStatusLoading(false);
  };

  const handleAssign = async () => {
    if (!selectedEngineer) return;
    setAssignLoading(true);
    const res = await api.patch<TicketResponse>(
      `/tickets/${params.id}/assign`,
      { assignToId: selectedEngineer }
    );
    if (res.success && res.data) {
      setTicket(res.data);
      setAssignModalOpen(false);
      setSelectedEngineer("");
      toast.success("Инженер хуваарилагдлаа");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setAssignLoading(false);
  };

  const handleClaim = async () => {
    if (!user) return;
    setClaimLoading(true);
    const res = await api.patch<TicketResponse>(
      `/tickets/${params.id}/assign`,
      { assignToId: user.id }
    );
    if (res.success && res.data) {
      setTicket(res.data);
      toast.success("Тикет таньд хуваарилагдлаа");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
      // Өөр хүн түрүүлж авсан байж болзошгүй — бодит төлвийг дахин татна
      const fresh = await api.get<TicketResponse>(`/tickets/${params.id}`);
      if (fresh.success && fresh.data) setTicket(fresh.data);
    }
    setClaimLoading(false);
  };

  const openAssignModal = async () => {
    setAssignModalOpen(true);
    if (engineers.length === 0) {
      const res = await api.get<EngineerOption[]>("/users/engineers");
      if (res.success && res.data) {
        setEngineers(res.data);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="animate-float-up glass py-[60px] text-center text-[13px] text-t3">
        Тикет олдсонгүй
      </div>
    );
  }

  return (
    <div className="animate-float-up">
      {/* Toolbar — буцах */}
      <div className="flex items-center justify-between mb-4">
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowLeft className="w-4 h-4" />}
          onClick={() => router.push("/tickets")}
        >
          Буцах
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-5">
          {/* Толгой: дугаар + pill-үүд + гарчиг + үйлдлүүд (drawer header хэв маяг) */}
          <GlassPanel>
            <div className="flex items-start gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-[9px] flex-wrap">
                  <span className="font-mono text-[13px] font-bold text-[var(--primary2)]">
                    {ticket.ticketNumber}
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={pillStyle(STATUS_TOKEN[ticket.status])}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: STATUS_TOKEN[ticket.status] }}
                    />
                    {TICKET_STATUS_LABELS[ticket.status]}
                  </span>
                  <span
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={pillStyle(PRIORITY_TOKEN[ticket.priority])}
                  >
                    {TICKET_PRIORITY_LABELS[ticket.priority]}
                  </span>
                  <span
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={pillStyle("var(--mut)")}
                  >
                    {CALL_TYPE_LABELS[ticket.callType as CallType]}
                  </span>
                </div>
                <h3 className="mt-2 text-[17px] font-bold tracking-[-0.3px] leading-[1.3] text-t1">
                  {ticket.title}
                </h3>
              </div>

              {isAdminOrAbove && ticket.status !== "Closed" && (() => {
                const isAssignedToMe = !!user && ticket.assignedToId === user.id;
                const isUnassigned = !ticket.assignedToId;
                const canChangeStatus = isSuperAdmin || isAssignedToMe;
                // Admin зөвхөн өөртөө авна; SuperAdmin бусдад хуваарилахаас гадна түргэн өөртөө авна
                const canAssignToOthers = isSuperAdmin;
                const canClaim = isUnassigned;
                return (
                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    {canChangeStatus && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setNewStatus(ticket.status as TicketStatus);
                          setStatusModalOpen(true);
                        }}
                      >
                        Төлөв өөрчлөх
                      </Button>
                    )}
                    {canAssignToOthers && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<UserCheck className="w-3.5 h-3.5" />}
                        onClick={openAssignModal}
                      >
                        Хуваарилах
                      </Button>
                    )}
                    {canClaim && (
                      <Button
                        size="sm"
                        icon={<UserCheck className="w-3.5 h-3.5" />}
                        loading={claimLoading}
                        onClick={handleClaim}
                      >
                        Хуваарилж авах
                      </Button>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Дэлгэрэнгүй тайлбар (drawer-ийн surface2 хайрцаг) */}
            <div className="mt-4 px-4 py-3.5 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)]">
              <div className="text-[11px] text-t3 mb-1">Дэлгэрэнгүй тайлбар</div>
              <p className="text-[13px] text-t2 whitespace-pre-wrap leading-[1.6]">
                {ticket.description}
              </p>
            </div>
          </GlassPanel>

          {/* Хүсэлт гаргагчийн мэдээлэл (drawer-ийн fields grid) */}
          <GlassPanel>
            <h3 className="text-[14.5px] font-bold text-t1 mb-4">
              Хүсэлт гаргагчийн мэдээлэл
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[18px] gap-y-[13px]">
              <InfoRow icon={User} label="Нэр" value={ticket.fullName} />
              <InfoRow icon={Building2} label="Компани" value={ticket.companyName} />
              <InfoRow icon={Phone} label="Утас" value={ticket.phoneNumber} />
              <InfoRow icon={Briefcase} label="Албан тушаал" value={ticket.position} />
              <InfoRow icon={Monitor} label="Компьютер" value={ticket.computerNumber} />
              <InfoRow
                icon={UserCheck}
                label="Хариуцагч"
                value={ticket.assignedToName}
              />
            </div>
          </GlassPanel>
        </div>

        {/* Sidebar — History (drawer-ийн үйл явцын түүх) */}
        <div>
          <GlassPanel>
            <div className="flex items-center gap-[9px] mb-3.5">
              <Clock className="w-4 h-4 text-[var(--primary2)] shrink-0" />
              <h3 className="text-[13.5px] font-bold text-t1 m-0">Түүх</h3>
            </div>
            {ticket.history.length === 0 ? (
              <p className="text-[13px] text-t3 text-center py-4">
                Түүх байхгүй
              </p>
            ) : (
              <div className="pl-1">
                {ticket.history.map((item, index) => (
                  <HistoryEntry
                    key={item.id}
                    item={item}
                    isLast={index === ticket.history.length - 1}
                  />
                ))}
              </div>
            )}

            {/* Meta info */}
            <div className="mt-4 pt-4 border-t border-[var(--hair2)] space-y-2">
              <MetaRow label="Үүсгэсэн огноо" value={formatDateTime(ticket.createdAt)} />
              {ticket.closedAt && (
                <MetaRow label="Хаасан огноо" value={formatDateTime(ticket.closedAt)} />
              )}
              {ticket.closedByName && (
                <MetaRow label="Хаасан" value={ticket.closedByName} />
              )}
              {ticket.isGuest && (
                <MetaRow label="Төрөл" value="Зочин хэрэглэгч" />
              )}
            </div>
          </GlassPanel>
        </div>
      </div>

      {/* Feedback panel — shown when ticket is Closed */}
      {ticket.status === "Closed" && (
        <div className="mt-5">
          <FeedbackPanel
            ticketId={ticket.id}
            canRate={!!user && ticket.requestedById === user.id}
          />
        </div>
      )}

      {/* Status update modal */}
      <Modal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        title="Төлөв өөрчлөх"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setStatusModalOpen(false)}
            >
              Болих
            </Button>
            <Button loading={statusLoading} onClick={handleUpdateStatus}>
              Хадгалах
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SelectMenu
            label="Шинэ төлөв"
            options={STATUS_OPTIONS}
            value={newStatus}
            onChange={(v) => setNewStatus(v as TicketStatus)}
          />
          <Textarea
            label="Тэмдэглэл"
            placeholder="Нэмэлт тэмдэглэл..."
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            rows={3}
          />
        </div>
      </Modal>

      {/* Assign modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Инженер хуваарилах"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setAssignModalOpen(false)}
            >
              Болих
            </Button>
            <Button
              loading={assignLoading}
              onClick={handleAssign}
              disabled={!selectedEngineer}
            >
              Хуваарилах
            </Button>
          </>
        }
      >
        <SelectMenu
          label="Инженер сонгох"
          placeholder="Инженер сонгоно уу"
          options={engineers.map((e) => ({
            value: e.id,
            label: e.fullName,
          }))}
          value={selectedEngineer}
          onChange={(v) => setSelectedEngineer(v)}
        />
      </Modal>
    </div>
  );
}

// ── Sub-components ──

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[var(--surface2)] border border-[var(--hair)]">
        <Icon className="w-3.5 h-3.5 text-[var(--text3)]" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] text-t3 mb-0.5">{label}</div>
        <div className="text-[13px] font-semibold text-t1 truncate">
          {value || "—"}
        </div>
      </div>
    </div>
  );
}

function HistoryEntry({
  item,
  isLast,
}: {
  item: TicketHistoryItem;
  isLast: boolean;
}) {
  return (
    <div className="relative flex gap-[13px] pb-4 last:pb-1">
      {/* Timeline тэмдэглэгээ */}
      <div className="flex flex-col items-center shrink-0">
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center z-[1]"
          style={{
            background: "color-mix(in srgb, var(--primary2) 14%, transparent)",
          }}
        >
          <span
            className="w-[9px] h-[9px] rounded-full"
            style={{ background: "var(--primary2)" }}
          />
        </div>
        {!isLast && (
          <div className="w-[2px] flex-1 min-h-[12px] bg-[var(--hair)] my-[2px]" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 pb-[2px]">
        <div className="text-[13px] font-semibold text-t1">{item.action}</div>
        {item.fromValue && item.toValue && (
          <div className="text-[11.5px] text-t3 mt-0.5">
            {item.fromValue} → {item.toValue}
          </div>
        )}
        {!item.fromValue && item.toValue && (
          <div className="text-[11.5px] text-t3 mt-0.5">{item.toValue}</div>
        )}
        {item.note && (
          <div className="text-xs text-t2 mt-[3px] italic">{item.note}</div>
        )}
        <div className="text-[11.5px] text-t3 mt-0.5">
          {item.performedByName} · {formatDateTime(item.createdAt)}
        </div>
      </div>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-t3">{label}</span>
      <span className="text-t2 font-medium text-right">{value}</span>
    </div>
  );
}

// FeedbackPanel — дундын компонент (@/components/tickets/FeedbackPanel),
// drawer болон энэ хуудас хоёуланд ашиглагдана.
