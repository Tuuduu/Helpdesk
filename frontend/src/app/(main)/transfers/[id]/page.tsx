"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  X,
  ArrowRight,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Clock,
  User as UserIcon,
  Inbox,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime } from "@/lib/utils";
import {
  TRANSFER_STATUS_LABELS,
  type TransferRequestStatus,
} from "@/lib/constants";
import { Button, Badge, Textarea, Spinner } from "@/components/ui";
import type {
  TransferRequestResponse,
  WorkflowStepProgress,
} from "@/types/computer";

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

const OK_GRADIENT =
  "linear-gradient(135deg, var(--ok), color-mix(in srgb, var(--ok) 70%, #000))";
const WARN_GRADIENT =
  "linear-gradient(135deg, var(--warn), color-mix(in srgb, var(--warn) 70%, #000))";
const MUT_GRADIENT =
  "linear-gradient(135deg, var(--mut), color-mix(in srgb, var(--mut) 70%, #000))";
const BLUE_GRADIENT =
  "linear-gradient(135deg, var(--blue), color-mix(in srgb, var(--blue) 70%, #000))";

export default function TransferDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user } = useAuth();

  const [transfer, setTransfer] = useState<TransferRequestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [note, setNote] = useState("");

  const fetch = useCallback(async () => {
    setLoading(true);
    const res = await api.get<TransferRequestResponse>(
      `/computer-transfers/${id}`
    );
    if (res.success && res.data) setTransfer(res.data);
    else toast.error(res.errors?.[0] || "Хүсэлт олдсонгүй");
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const act = async (action: string) => {
    setActing(true);
    const res = await api.post<TransferRequestResponse>(
      `/computer-transfers/${id}/${action}`,
      { note: note.trim() || undefined }
    );
    if (res.success && res.data) {
      toast.success("Боловсруулагдлаа");
      router.push("/transfers");
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setActing(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!transfer) return null;

  const status = transfer.status as TransferRequestStatus;
  const isReceiver = transfer.toUserId === user?.id;
  const currentStep = transfer.workflowSteps.find((s) => s.isCurrent);
  const canApproveStep =
    status === "PendingApproval" &&
    !!currentStep &&
    !!user &&
    currentStep.approverUserIds.includes(user.id);
  const canReceiverAct = isReceiver && status === "PendingReceiver";

  return (
    <div className="animate-float-up">
      <Button
        variant="secondary"
        className="mb-4"
        icon={<ArrowLeft className="w-4 h-4" />}
        onClick={() => router.push("/transfers")}
      >
        Буцах
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        {/* Main */}
        <div className="glass rounded-[20px] p-[22px]">
          <div className="flex items-start justify-between gap-3 mb-[22px]">
            <div className="flex items-center gap-3">
              <div
                className="w-[46px] h-[46px] rounded-[13px] shrink-0 flex items-center justify-center"
                style={{
                  background:
                    "color-mix(in srgb, var(--primary) 12%, transparent)",
                }}
              >
                <ArrowRightLeft className="w-[22px] h-[22px] text-[var(--primary2)]" />
              </div>
              <div>
                <h2 className="text-[19px] font-extrabold tracking-[-0.4px] text-[var(--text)]">
                  {transfer.computerLabel}
                </h2>
                <div className="font-mono text-[12.5px] font-semibold text-[var(--primary2)] mt-[3px]">
                  {transfer.assetCode}
                </div>
              </div>
            </div>
            <Badge variant={STATUS_BADGE_VARIANT[status]}>
              {TRANSFER_STATUS_LABELS[status]}
            </Badge>
          </div>

          {/* Workflow topology */}
          <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)] mb-3.5">
            Шилжүүлгийн урсгал
          </div>
          <WorkflowProgress
            steps={transfer.workflowSteps}
            fromName={transfer.fromUserName}
            toName={transfer.toUserName}
            status={status}
          />

          <div className="flex flex-col gap-[13px] mt-[22px]">
            <Field label="Шалтгаан">
              <p className="text-[13.5px] font-medium text-[var(--text)] leading-relaxed whitespace-pre-wrap">
                {transfer.reason}
              </p>
            </Field>
            <Field label="Хүсэлт гаргасан">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--text)]">
                <UserIcon className="w-3.5 h-3.5 text-[var(--text3)]" />
                {transfer.requestedByName}
                <span className="text-[var(--text3)]">·</span>
                <Calendar className="w-3.5 h-3.5 text-[var(--text3)]" />
                {formatDateTime(transfer.createdAt)}
              </div>
            </Field>

            {transfer.receiverActionAt && (
              <Field label="Хүлээн авагчийн үйлдэл">
                <div className="text-[13.5px] font-medium text-[var(--text)]">
                  {formatDateTime(transfer.receiverActionAt)}
                </div>
                {transfer.receiverNote && (
                  <p className="text-xs text-[var(--text3)] mt-1 italic">
                    {transfer.receiverNote}
                  </p>
                )}
              </Field>
            )}
          </div>
        </div>

        {/* Action panel */}
        <div className="glass rounded-[20px] p-[22px] lg:sticky lg:top-20">
          <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
            Үйлдэл
          </h3>

          {!canApproveStep && !canReceiverAct ? (
            <div className="px-3.5 py-[18px] text-center rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)]">
              <CheckCircle2 className="w-7 h-7 mx-auto mb-2 text-[var(--text3)]" />
              <div className="text-[12.5px] text-[var(--text2)] leading-relaxed">
                Танд энэ хүсэлт дээр одоогоор үйлдэл хийх эрх алга.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {canApproveStep && currentStep && (
                <p className="text-[12.5px] text-[var(--text2)] leading-relaxed">
                  Та <b className="text-[var(--text)]">{currentStep.name}</b>{" "}
                  алхмыг батлах эсэхээ шийдэхдэх боломжтой
                </p>
              )}
              {canReceiverAct && (
                <p className="text-[12.5px] text-[var(--text2)] leading-relaxed">
                  Бүх батлах шат дууссан. Та компьютерийг{" "}
                  <b className="text-[var(--text)]">хүлээн авах</b> уу?
                </p>
              )}

              <Textarea
                label="Тэмдэглэл (заавал биш)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Шалтгаан, нэмэлт мэдээлэл..."
              />

              {canApproveStep && currentStep && (
                <div className="space-y-2.5">
                  <Button
                    className="w-full h-11 rounded-[13px]"
                    style={{
                      background: OK_GRADIENT,
                      boxShadow: "0 10px 22px -10px var(--ok)",
                      color: "#fff",
                    }}
                    icon={<Check className="w-4 h-4" />}
                    loading={acting}
                    onClick={() => act("approve-step")}
                  >
                    Зөвшөөрөх
                  </Button>
                  <Button
                    variant="danger"
                    className="w-full h-11 rounded-[13px]"
                    style={{
                      background:
                        "color-mix(in srgb, var(--rose) 9%, transparent)",
                      border:
                        "1px solid color-mix(in srgb, var(--rose) 30%, transparent)",
                      color: "var(--rose)",
                      boxShadow: "none",
                    }}
                    icon={<X className="w-4 h-4" />}
                    loading={acting}
                    onClick={() => act("reject-step")}
                  >
                    Татгалзах
                  </Button>
                </div>
              )}

              {canReceiverAct && (
                <div className="space-y-2.5">
                  <Button
                    className="w-full h-11 rounded-[13px]"
                    style={{
                      background: OK_GRADIENT,
                      boxShadow: "0 10px 22px -10px var(--ok)",
                      color: "#fff",
                    }}
                    icon={<Check className="w-4 h-4" />}
                    loading={acting}
                    onClick={() => act("approve-receiver")}
                  >
                    Хүлээн авах
                  </Button>
                  <Button
                    variant="danger"
                    className="w-full h-11 rounded-[13px]"
                    style={{
                      background:
                        "color-mix(in srgb, var(--rose) 9%, transparent)",
                      border:
                        "1px solid color-mix(in srgb, var(--rose) 30%, transparent)",
                      color: "var(--rose)",
                      boxShadow: "none",
                    }}
                    icon={<X className="w-4 h-4" />}
                    loading={acting}
                    onClick={() => act("reject-receiver")}
                  >
                    Татгалзах
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WorkflowProgress({
  steps,
  fromName,
  toName,
  status,
}: {
  steps: WorkflowStepProgress[];
  fromName: string;
  toName: string;
  status: TransferRequestStatus;
}) {
  const allMiddleDone = steps.length > 0 && steps.every((s) => s.isCompleted);
  const receiverDone = status === "Approved";

  return (
    <div className="overflow-x-auto pb-1.5">
      <div className="flex items-start gap-1 min-w-max">
        <FlowNode
          icon={<UserIcon className="w-5 h-5" />}
          title={fromName}
          subtitle="Эзэмшигч"
          iconBg={MUT_GRADIENT}
        />

        {steps.map((s) => (
          <ApproverNode key={s.order} step={s} />
        ))}

        <Arrow active={allMiddleDone || steps.length === 0} />

        <FlowNode
          icon={<Inbox className="w-5 h-5" />}
          title={toName}
          subtitle="Хүлээн авагч"
          iconBg={receiverDone ? OK_GRADIENT : BLUE_GRADIENT}
          completed={receiverDone}
          current={status === "PendingReceiver"}
        />
      </div>
    </div>
  );
}

function FlowNode({
  icon,
  title,
  subtitle,
  iconBg,
  completed,
  current,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  iconBg: string;
  completed?: boolean;
  current?: boolean;
}) {
  return (
    <div className="flex flex-col items-center w-[120px] shrink-0">
      <div
        className="relative w-12 h-12 rounded-[14px] text-white flex items-center justify-center"
        style={{ background: iconBg, boxShadow: "0 8px 18px -8px rgba(0,0,0,.3)" }}
      >
        {completed ? <CheckCircle2 className="w-[22px] h-[22px]" /> : icon}
        {current && <PulseDot />}
      </div>
      <div className="text-[10px] text-[var(--text3)] mt-2">{subtitle}</div>
      <div className="text-[12px] font-semibold text-[var(--text)] text-center leading-tight truncate w-full">
        {title}
      </div>
    </div>
  );
}

function ApproverNode({ step }: { step: WorkflowStepProgress }) {
  const completed = step.isCompleted;
  const current = step.isCurrent;
  const iconBg = completed
    ? OK_GRADIENT
    : current
      ? WARN_GRADIENT
      : MUT_GRADIENT;

  return (
    <>
      <Arrow active={completed} />
      <div className="flex flex-col items-center w-[120px] shrink-0">
        <div
          className="relative w-12 h-12 rounded-[14px] text-white flex items-center justify-center"
          style={{
            background: iconBg,
            boxShadow: "0 8px 18px -8px rgba(0,0,0,.3)",
          }}
        >
          {completed ? (
            <CheckCircle2 className="w-[22px] h-[22px]" />
          ) : current ? (
            <Clock className="w-[22px] h-[22px]" />
          ) : (
            <span className="text-[15px] font-extrabold">{step.order + 1}</span>
          )}
          {current && <PulseDot />}
        </div>
        <div className="text-[10px] text-[var(--text3)] mt-2">Дунд шат</div>
        <div className="text-[12px] font-semibold text-[var(--text)] text-center leading-tight truncate w-full">
          {step.name}
        </div>
        <div className="text-[10px] text-[var(--text3)] text-center truncate w-full mt-0.5">
          {completed && step.approvedByName
            ? `✓ ${step.approvedByName}`
            : step.approverNames.slice(0, 2).join(", ")}
        </div>
      </div>
    </>
  );
}

function PulseDot() {
  return (
    <span
      className="absolute -top-[3px] -right-[3px] w-[13px] h-[13px] rounded-full"
      style={{
        background: "var(--warn)",
        border: "2.5px solid var(--surface)",
        animation: "ringPulse 1.6s ease-out infinite",
      }}
    />
  );
}

function Arrow({ active }: { active?: boolean }) {
  return (
    <div className="flex items-center pt-[18px] shrink-0">
      <ArrowRight
        className={`w-[18px] h-[18px] ${
          active ? "text-[var(--primary2)]" : "text-[var(--text3)]"
        }`}
      />
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[11px] text-[var(--text3)] mb-[3px]">{label}</div>
      {children}
    </div>
  );
}
