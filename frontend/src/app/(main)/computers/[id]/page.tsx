"use client";

import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft,
  Edit,
  Trash2,
  Upload,
  History,
  Monitor as MonitorIcon,
  Laptop,
  ArrowLeftRight,
  Wrench,
  Archive,
  Warehouse,
  Star,
  X,
} from "lucide-react";
import { Modal, Textarea, SelectMenu } from "@/components/ui";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { api, getAccessToken } from "@/lib/api";
import { formatDateTime, getImageUrl } from "@/lib/utils";
import {
  COMPUTER_STATUS_LABELS,
  COMPUTER_KIND_LABELS,
  STORAGE_TYPE_LABELS,
  MAC_TYPE_LABELS,
  type ComputerStatus,
  type ComputerKind,
  type StorageType,
  type MacAddressType,
} from "@/lib/constants";
import {
  GlassPanel,
  Button,
  Badge,
  Spinner,
  ConfirmDialog,
} from "@/components/ui";
import type {
  ComputerResponse,
  ComputerImageDto,
} from "@/types/computer";
import {
  PROCESS_TYPE_LABELS,
  PROCESS_STATUS_LABELS,
  type ProcessRequestListItem,
  type ProcessRequestStatus,
} from "@/types/computerProcess";

/** /users/reserve-accounts-ийн буцаах бүтэц */
interface ReserveAccountOption {
  id: string;
  fullName: string;
  companyId: string;
  companyName: string;
}

/** Дизайн: статус → семантик токен */
const STATUS_TOKEN: Record<ComputerStatus, string> = {
  Active: "--ok",
  InRepair: "--warn",
  InTransfer: "--violet",
  Retired: "--mut",
};

/** Дизайн: төрөл → семантик токен */
const KIND_TOKEN: Record<ComputerKind, string> = {
  Desktop: "--blue",
  Laptop: "--violet",
};

/** Дизайн: MAC төрөл → семантик токен */
const MAC_TOKEN: Record<MacAddressType, string> = {
  Lan: "--blue",
  Wifi: "--ok",
  Bluetooth: "--violet",
  Other: "--mut",
};

/** Дизайн: процессын статус → семантик токен */
const PROCESS_STATUS_TOKEN: Record<ProcessRequestStatus, string> = {
  PendingApproval: "--warn",
  Completed: "--ok",
  Rejected: "--rose",
  Cancelled: "--mut",
};

/** Дизайн: hero градиент (төрлөөр) */
const KIND_GRADIENT: Record<ComputerKind, [string, string]> = {
  Desktop: ["var(--blue)", "var(--violet)"],
  Laptop: ["var(--teal)", "var(--blue)"],
};

/** color-mix суурьтай токен pill */
function TokenPill({
  token,
  size = "md",
  children,
}: {
  token: string;
  size?: "sm" | "md";
  children: React.ReactNode;
}) {
  return (
    <span
      className={
        size === "sm"
          ? "inline-flex items-center font-bold rounded-full border px-2 py-0.5 text-[10.5px] whitespace-nowrap"
          : "inline-flex items-center font-bold rounded-full border px-2.5 py-1 text-xs whitespace-nowrap"
      }
      style={{
        color: `var(${token})`,
        background: `color-mix(in srgb, var(${token}) 12%, transparent)`,
        borderColor: `color-mix(in srgb, var(${token}) 26%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}

export default function ComputerDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { isSuperAdmin, isAdminOrAbove, user } = useAuth();

  const [computer, setComputer] = useState<ComputerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Засвар / Акт хасах хүсэлт modal
  const [processType, setProcessType] = useState<"Repair" | "Retirement" | null>(null);
  const [processDescription, setProcessDescription] = useState("");
  const [processSubmitting, setProcessSubmitting] = useState(false);

  // Process түүх (Засвар + Акт)
  const [processes, setProcesses] = useState<ProcessRequestListItem[]>([]);

  // Супер админ: шууд нөөц данс руу шилжүүлэх modal
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveAccounts, setReserveAccounts] = useState<ReserveAccountOption[]>([]);
  const [reserveUserId, setReserveUserId] = useState("");
  const [reserveReason, setReserveReason] = useState("");
  const [reserveSubmitting, setReserveSubmitting] = useState(false);
  const [reserveLoading, setReserveLoading] = useState(false);

  const fetchComputer = useCallback(async () => {
    setLoading(true);
    const [cRes, pRes] = await Promise.all([
      api.get<ComputerResponse>(`/computers/${id}`),
      api.get<ProcessRequestListItem[]>(`/computers/${id}/processes`),
    ]);
    if (cRes.success && cRes.data) setComputer(cRes.data);
    else toast.error(cRes.errors?.[0] || "Олдсонгүй");
    if (pRes.success && pRes.data) setProcesses(pRes.data);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchComputer();
  }, [fetchComputer]);

  const handleUpload = async (file: File, isPrimary: boolean) => {
    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("isPrimary", String(isPrimary));

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "/api"}/computers/${id}/images`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${getAccessToken() ?? ""}`,
          },
          body: formData,
        }
      );
      const data = await res.json();
      if (data.success) {
        toast.success("Зураг хадгалагдлаа");
        fetchComputer();
      } else {
        toast.error(data.errors?.[0] || "Алдаа");
      }
    } catch {
      toast.error("Сүлжээний алдаа");
    }
    setUploading(false);
  };

  const handleDeleteImage = async (imageId: string) => {
    const res = await api.delete(`/computers/${id}/images/${imageId}`);
    if (res.success) {
      toast.success("Зураг устгагдлаа");
      fetchComputer();
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
  };

  const handleDelete = async () => {
    const res = await api.delete(`/computers/${id}`);
    if (res.success) {
      toast.success("Компьютер устгагдлаа");
      router.push("/computers");
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setDeleteOpen(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!computer) return null;

  const isOwner = user?.id === computer.ownerUserId;
  const canTransfer = isOwner && computer.status === "Active";
  const canRequestProcess = isOwner && computer.status === "Active";

  const submitProcessRequest = async () => {
    if (!processType || !processDescription.trim()) {
      toast.error("Тайлбар бичнэ үү");
      return;
    }
    setProcessSubmitting(true);
    const url =
      processType === "Repair" ? "/computer-repairs" : "/computer-retirements";
    const res = await api.post(url, {
      computerId: id,
      description: processDescription.trim(),
    });
    if (res.success) {
      toast.success(
        processType === "Repair"
          ? "Засварын хүсэлт илгээгдлээ"
          : "Акт хасагдалтын хүсэлт илгээгдлээ"
      );
      setProcessType(null);
      setProcessDescription("");
      fetchComputer();
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setProcessSubmitting(false);
  };

  const openReserveModal = async () => {
    setReserveOpen(true);
    setReserveReason("");
    setReserveUserId("");
    setReserveLoading(true);
    const res = await api.get<ReserveAccountOption[]>("/users/reserve-accounts");
    if (res.success && res.data) {
      setReserveAccounts(res.data);
      // Компьютерийн компанийн нөөц дансыг эхэнд нь автоматаар сонгоно
      const sameCompany = res.data.find((a) => a.companyId === computer.companyId);
      setReserveUserId(sameCompany?.id ?? res.data[0]?.id ?? "");
    } else {
      toast.error(res.errors?.[0] || "Нөөц данс уншиж чадсангүй");
    }
    setReserveLoading(false);
  };

  const submitReserveTransfer = async () => {
    if (!reserveUserId) {
      toast.error("Нөөц данс сонгоно уу");
      return;
    }
    if (!reserveReason.trim()) {
      toast.error("Шалтгаанаа бичнэ үү");
      return;
    }
    setReserveSubmitting(true);
    const res = await api.post("/computer-transfers/direct-to-reserve", {
      computerId: id,
      toUserId: reserveUserId,
      reason: reserveReason.trim(),
    });
    if (res.success) {
      toast.success("Компьютер нөөц данс руу шилжлээ");
      setReserveOpen(false);
      setReserveReason("");
      fetchComputer();
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setReserveSubmitting(false);
  };

  const kind = (computer.kind ?? "Desktop") as ComputerKind;
  const [gA, gB] = KIND_GRADIENT[kind];
  const KindIcon = kind === "Laptop" ? Laptop : MonitorIcon;

  return (
    <div className="animate-float-up">
      {/* Toolbar: буцах + үйлдлүүд */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowLeft className="w-[15px] h-[15px]" />}
          onClick={() => router.push("/computers")}
          className="!rounded-[11px]"
        >
          Буцах
        </Button>
        <div className="flex-1" />
        {isAdminOrAbove && (
          <Button
            variant="secondary"
            icon={<History className="w-4 h-4" />}
            onClick={() => router.push(`/computers/${id}/history`)}
          >
            Түүх
          </Button>
        )}
        {canTransfer && (
          <Button
            icon={<ArrowLeftRight className="w-4 h-4" />}
            onClick={() => router.push(`/my-computers/${id}/transfer`)}
          >
            Шилжүүлэх
          </Button>
        )}
        {canRequestProcess && (
          <>
            <Button
              variant="secondary"
              icon={<Wrench className="w-4 h-4" />}
              onClick={() => {
                setProcessType("Repair");
                setProcessDescription("");
              }}
            >
              Засвар хүсэх
            </Button>
            <Button
              variant="secondary"
              icon={<Archive className="w-4 h-4" />}
              onClick={() => {
                setProcessType("Retirement");
                setProcessDescription("");
              }}
            >
              Акт хасах
            </Button>
          </>
        )}
        {isSuperAdmin && (
          <>
            {/* Нөөцөд байхгүй, идэвхтэй компьютерийг шууд нөөцөд буцаах */}
            {!computer.ownerIsReserveAccount && computer.status === "Active" && (
              <Button
                variant="secondary"
                icon={<Warehouse className="w-4 h-4" />}
                onClick={openReserveModal}
              >
                Нөөц рүү шилжүүлэх
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<Edit className="w-4 h-4" />}
              onClick={() => router.push(`/computers/${id}/edit`)}
            >
              Засах
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="w-4 h-4" />}
              onClick={() => setDeleteOpen(true)}
            >
              Устгах
            </Button>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4 items-start">
        {/* Main info */}
        <GlassPanel className="!rounded-[20px]">
          {/* Hero */}
          <div className="flex items-start gap-4 mb-5">
            <div
              className="w-[84px] h-[84px] rounded-[18px] shrink-0 flex items-center justify-center shadow-[var(--shadow)]"
              style={{ background: `linear-gradient(140deg, ${gA}, ${gB})` }}
            >
              <KindIcon
                className="w-11 h-11"
                strokeWidth={1.4}
                style={{ color: "rgba(255,255,255,.92)" }}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="m-0 text-[21px] font-extrabold tracking-[-0.5px] text-[var(--text)]">
                  {computer.brand} {computer.model}
                </h2>
                <TokenPill
                  token={STATUS_TOKEN[computer.status as ComputerStatus] ?? "--mut"}
                >
                  {COMPUTER_STATUS_LABELS[computer.status as ComputerStatus]}
                </TokenPill>
                {computer.kind && (
                  <TokenPill token={KIND_TOKEN[kind] ?? "--mut"}>
                    {COMPUTER_KIND_LABELS[kind]}
                  </TokenPill>
                )}
              </div>
              <div className="font-mono text-[12.5px] font-semibold text-[var(--primary2)] mt-[5px]">
                {computer.assetCode}
              </div>
              <div className="text-[12.5px] text-[var(--text2)] mt-[3px]">
                {computer.kind ? `${COMPUTER_KIND_LABELS[kind]} · ` : ""}
                {computer.companyName}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-[13px]">
            <Field label="Хөрөнгийн дугаар" value={computer.assetNumber || "—"} />
            <Field label="Брэнд" value={computer.brand} />
            <Field label="Загвар" value={computer.model} />
            <Field label="CPU" value={computer.cpu} />
            <Field label="RAM" value={`${computer.ramGb} GB`} />
            <Field label="GPU" value={computer.gpu || "—"} />
            <Field label="Дэлгэц" value={computer.monitor || "—"} />
            <Field label="Домэйн" value={computer.domainName || "—"} />
            <Field label="Эзэмшигч" value={computer.ownerName} />
            <Field label="Албан тушаал" value={computer.position} />
            <Field label="Компани" value={computer.companyName} />
            <Field
              label="Бүртгэсэн"
              value={formatDateTime(computer.createdAt)}
            />
          </dl>

          <h3 className="text-[14.5px] font-bold text-[var(--text)] mt-6 mb-3">
            MAC хаягууд
          </h3>
          {computer.macAddresses.length === 0 ? (
            <p className="text-sm text-[var(--text3)] italic">Бүртгэгдээгүй</p>
          ) : (
            <ul className="space-y-2 mb-2">
              {computer.macAddresses.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-3 bg-[var(--surface2)] border border-[var(--hair2)] rounded-[10px] px-3 py-2 text-sm"
                >
                  <TokenPill
                    token={MAC_TOKEN[m.type as MacAddressType] ?? "--mut"}
                    size="sm"
                  >
                    {MAC_TYPE_LABELS[m.type as MacAddressType]}
                  </TokenPill>
                  <span className="font-mono text-[12.5px] text-[var(--text)]">
                    {m.address}
                  </span>
                  {m.label && (
                    <span className="text-xs text-[var(--text3)]">
                      — {m.label}
                    </span>
                  )}
                  {m.isPrimary && (
                    <span
                      className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap"
                      style={{
                        color: "var(--warn)",
                        background:
                          "color-mix(in srgb, var(--warn) 12%, transparent)",
                        borderColor:
                          "color-mix(in srgb, var(--warn) 26%, transparent)",
                      }}
                    >
                      <Star className="w-2.5 h-2.5" /> ҮНДСЭН
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          <h3 className="text-[14.5px] font-bold text-[var(--text)] mt-6 mb-3">
            Хадгалах төхөөрөмж
          </h3>
          {computer.storages.length === 0 ? (
            <p className="text-sm text-[var(--text3)] italic">Бүртгэгдээгүй</p>
          ) : (
            <ul className="space-y-2">
              {computer.storages.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between bg-[var(--surface2)] border border-[var(--hair2)] rounded-[10px] px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <Badge variant="info" size="sm">
                      {STORAGE_TYPE_LABELS[s.type as StorageType]}
                    </Badge>
                    <span className="text-[13px] font-semibold text-[var(--text)]">
                      {s.capacityGb} GB
                    </span>
                    {s.modelName && (
                      <span className="text-xs text-[var(--text3)]">
                        ({s.modelName})
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Дагалдах хэрэгсэл */}
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mt-6 mb-3">
            Дагалдах хэрэгсэл ({computer.accessories?.length ?? 0})
          </h3>
          {!computer.accessories || computer.accessories.length === 0 ? (
            <p className="text-sm text-[var(--text3)] italic">Бүртгэгдээгүй</p>
          ) : (
            <ul className="space-y-2">
              {computer.accessories.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start gap-3 bg-[var(--surface2)] border border-[var(--hair2)] rounded-[10px] px-3 py-2 text-sm"
                >
                  <span>📦</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[13px] text-[var(--text)]">
                        {a.name}
                      </span>
                      {a.assetNumber && (
                        <span className="font-mono text-[10.5px] font-bold text-[var(--primary2)] bg-[var(--surface3)] border border-[var(--hair)] px-2 py-px rounded-full">
                          {a.assetNumber}
                        </span>
                      )}
                    </div>
                    {a.note && (
                      <div className="text-xs text-[var(--text3)]">
                        {a.note}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Засвар + Акт-н түүх */}
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mt-6 mb-3 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[var(--primary2)]" />
            Засвар &amp; Акт түүх ({processes.length})
          </h3>
          {processes.length === 0 ? (
            <p className="text-sm text-[var(--text3)] italic">
              Засварын болон актын бичлэг алга
            </p>
          ) : (
            <ul className="space-y-2">
              {processes.map((p) => (
                <li
                  key={p.id}
                  className="bg-[var(--surface2)] border border-[var(--hair2)] rounded-[12px] px-3 py-2.5 text-sm cursor-pointer hover:bg-[var(--surface3)] transition-colors"
                  onClick={() => router.push(`/processes/${p.id}`)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge
                          variant={p.type === "Repair" ? "info" : "warning"}
                          size="sm"
                        >
                          {PROCESS_TYPE_LABELS[p.type]}
                        </Badge>
                        <TokenPill
                          token={
                            PROCESS_STATUS_TOKEN[
                              p.status as ProcessRequestStatus
                            ] ?? "--mut"
                          }
                          size="sm"
                        >
                          {
                            PROCESS_STATUS_LABELS[
                              p.status as ProcessRequestStatus
                            ]
                          }
                        </TokenPill>
                      </div>
                      <p className="text-xs text-[var(--text2)] line-clamp-2">
                        {p.description}
                      </p>
                      <div className="text-[11px] text-[var(--text3)] mt-1">
                        Хүсэлт гаргасан:{" "}
                        <span className="font-medium text-[var(--text2)]">
                          {p.requestedByName}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-[var(--text3)] whitespace-nowrap">
                      {formatDateTime(p.createdAt)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        {/* Images */}
        <GlassPanel className="!rounded-[20px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[14.5px] font-bold text-[var(--text)]">
              Зураг
            </h3>
            {isSuperAdmin && (
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(f, computer.images.length === 0);
                    e.target.value = "";
                  }}
                />
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary2)] hover:brightness-110">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? "Илгээж байна..." : "Зураг нэмэх"}
                </span>
              </label>
            )}
          </div>

          {computer.images.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-[var(--text3)]">
              <MonitorIcon className="w-10 h-10 mb-2" />
              <p className="text-xs">Зураг ороогүй</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {computer.images.map((img) => (
                <ImageThumb
                  key={img.id}
                  image={img}
                  canDelete={isSuperAdmin}
                  onClick={() => setLightboxUrl(img.imageUrl)}
                  onDelete={() => handleDeleteImage(img.id)}
                />
              ))}
            </div>
          )}
        </GlassPanel>
      </div>

      {/* Lightbox — transform-той ancestor-аас гарахын тулд body руу portal */}
      {lightboxUrl &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              className="absolute top-4 right-4 text-white/80 hover:text-white"
              onClick={() => setLightboxUrl(null)}
              aria-label="Хаах"
            >
              <X className="w-8 h-8" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getImageUrl(lightboxUrl)}
              alt=""
              className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Компьютер устгах уу?"
        description={`${computer.assetCode} компьютерийг устгасны дараа сэргээх боломжгүй.`}
        confirmLabel="Устгах"
        variant="danger"
      />

      <Modal
        open={processType !== null}
        onClose={() => setProcessType(null)}
        title={
          processType === "Repair"
            ? "Засварын хүсэлт"
            : "Акт хасагдалтын хүсэлт"
        }
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setProcessType(null)}
              disabled={processSubmitting}
            >
              Цуцлах
            </Button>
            <Button onClick={submitProcessRequest} loading={processSubmitting}>
              Илгээх
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div
            className="border rounded-[12px] p-3 text-xs text-[var(--text2)]"
            style={{
              background: "color-mix(in srgb, var(--blue) 8%, transparent)",
              borderColor: "color-mix(in srgb, var(--blue) 24%, transparent)",
            }}
          >
            <b className="text-[var(--text)]">Анхааруулга:</b> Хүсэлт
            илгээсний дараа компьютер{" "}
            <b className="text-[var(--text)]">
              {processType === "Repair" ? "Засварт" : "Шилжиж буй"}
            </b>{" "}
            төлөвт орох ба workflow-ын алхам бүрийг батлуулсны дараа эцсийнхэд
            компьютер{" "}
            <b className="text-[var(--text)]">
              {processType === "Repair" ? "Идэвхтэй" : "Хасагдсан"}
            </b>{" "}
            болно.
          </div>
          <Textarea
            label={
              processType === "Repair"
                ? "Гэмтлийн тайлбар"
                : "Акт хасагдах шалтгаан"
            }
            value={processDescription}
            onChange={(e) => setProcessDescription(e.target.value)}
            rows={4}
            placeholder={
              processType === "Repair"
                ? "Жишээ: Дэлгэц асахгүй болсон, хатуу диск алдаа гаргаж буй..."
                : "Жишээ: Уртын хугацааны эвдрэл, хуучирсан..."
            }
            required
          />
        </div>
      </Modal>

      {/* Супер админ: батлах урсгалгүйгээр шууд нөөц данс руу */}
      <Modal
        open={reserveOpen}
        onClose={() => setReserveOpen(false)}
        title="Нөөц данс руу шилжүүлэх"
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setReserveOpen(false)}
              disabled={reserveSubmitting}
            >
              Цуцлах
            </Button>
            <Button
              onClick={submitReserveTransfer}
              loading={reserveSubmitting}
              disabled={reserveLoading || reserveAccounts.length === 0}
            >
              Шилжүүлэх
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div
            className="border rounded-[12px] p-3 text-xs text-[var(--text2)]"
            style={{
              background: "color-mix(in srgb, var(--warn) 8%, transparent)",
              borderColor: "color-mix(in srgb, var(--warn) 24%, transparent)",
            }}
          >
            <b className="text-[var(--text)]">Анхаар:</b> Энэ үйлдэл батлах
            урсгал дамжихгүй. {computer.assetCode} компьютер{" "}
            <b className="text-[var(--text)]">{computer.ownerName}</b>-с шууд
            сонгосон нөөц данс руу шилжиж, эзэмшигч нь тухайн даруй солигдоно.
          </div>

          {reserveLoading ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : reserveAccounts.length === 0 ? (
            <div className="text-[13px] text-[var(--text2)] text-center py-4">
              Идэвхтэй нөөц данс алга. Тохиргоо → Хэрэглэгч хэсэгт нөөц данс
              үүсгэнэ үү.
            </div>
          ) : (
            <SelectMenu
              label="Хүлээн авах нөөц данс"
              value={reserveUserId}
              onChange={setReserveUserId}
              options={reserveAccounts.map((a) => ({
                value: a.id,
                label: `${a.fullName} — ${a.companyName}`,
              }))}
              required
            />
          )}

          <Textarea
            label="Шилжүүлэх шалтгаан"
            value={reserveReason}
            onChange={(e) => setReserveReason(e.target.value)}
            rows={3}
            placeholder="Жишээ: Ажилтан ажлаас гарсан тул нөөцөд хүлээлгэн өглөө"
            required
          />
        </div>
      </Modal>
    </div>
  );
}

function Field({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-[11px] text-[var(--text3)] mb-0.5">{label}</dt>
      <dd className="text-[13.5px] font-semibold text-[var(--text)]">
        {value}
      </dd>
    </div>
  );
}

function ImageThumb({
  image,
  canDelete,
  onClick,
  onDelete,
}: {
  image: ComputerImageDto;
  canDelete: boolean;
  onClick: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="relative group">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={getImageUrl(image.imageUrl)}
        alt=""
        onClick={onClick}
        className="w-full h-28 object-cover rounded-[12px] border border-[var(--hair)] cursor-pointer"
      />
      {image.isPrimary && (
        <span
          className="absolute top-1 left-1 inline-flex items-center gap-0.5 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md"
          style={{ background: "var(--warn)" }}
        >
          <Star className="w-2.5 h-2.5 fill-white" /> Үндсэн
        </span>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="absolute top-1 right-1 text-white p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ background: "var(--rose)" }}
          aria-label="Устгах"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
