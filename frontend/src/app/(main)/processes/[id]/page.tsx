"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  X,
  ArrowRight,
  CheckCircle2,
  Clock,
  User as UserIcon,
  Wrench,
  Archive,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime } from "@/lib/utils";
import {
  GlassPanel,
  Button,
  Badge,
  Textarea,
  Spinner,
} from "@/components/ui";
import {
  PROCESS_TYPE_LABELS,
  PROCESS_STATUS_LABELS,
  type ProcessRequestResponse,
  type ProcessRequestStatus,
} from "@/types/computerProcess";
import type { WorkflowStepProgress } from "@/types/computer";

function endpointFor(type: string, suffix = "") {
  const base = type === "Repair" ? "computer-repairs" : "computer-retirements";
  return `/${base}${suffix}`;
}

const STATUS_BADGE_VARIANTS: Record<
  ProcessRequestStatus,
  "warning" | "success" | "danger" | "neutral"
> = {
  PendingApproval: "warning",
  Completed: "success",
  Rejected: "danger",
  Cancelled: "neutral",
};

const NODE_BG = {
  done: "linear-gradient(135deg, var(--ok), color-mix(in srgb, var(--ok) 70%, #000))",
  current:
    "linear-gradient(135deg, var(--warn), color-mix(in srgb, var(--warn) 70%, #000))",
  pending:
    "linear-gradient(135deg, var(--mut), color-mix(in srgb, var(--mut) 60%, #000))",
};

export default function ProcessDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user } = useAuth();

  const [data, setData] = useState<ProcessRequestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [note, setNote] = useState("");
  // Type-ыг detail хариунаас авна (Repair эсвэл Retirement)

  // Эхлээд аль endpoint-аар байгаа эсэхийг тогтоохын тулд хоёуланг туршина
  const fetchData = useCallback(async () => {
    setLoading(true);
    const r1 = await api.get<ProcessRequestResponse>(`/computer-repairs/${id}`);
    if (r1.success && r1.data) {
      setData(r1.data);
      setLoading(false);
      return;
    }
    const r2 = await api.get<ProcessRequestResponse>(
      `/computer-retirements/${id}`
    );
    if (r2.success && r2.data) {
      setData(r2.data);
    } else {
      toast.error(r2.errors?.[0] || r1.errors?.[0] || "Хүсэлт олдсонгүй");
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const act = async (action: "approve-step" | "reject-step") => {
    if (!data) return;
    setActing(true);
    const url = endpointFor(data.type, `/${id}/${action}`);
    const res = await api.post<ProcessRequestResponse>(url, {
      note: note.trim() || undefined,
    });
    if (res.success && res.data) {
      toast.success("Боловсруулагдлаа");
      router.push("/processes");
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

  if (!data) return null;

  const status = data.status as ProcessRequestStatus;
  const currentStep = data.workflowSteps.find((s) => s.isCurrent);
  const canApproveStep =
    status === "PendingApproval" &&
    !!currentStep &&
    !!user &&
    currentStep.approverUserIds.includes(user.id);

  const TypeIcon = data.type === "Repair" ? Wrench : Archive;
  const typeColor = data.type === "Repair" ? "var(--blue)" : "var(--violet)";

  return (
    <div className="animate-float-up">
      <Button
        variant="secondary"
        size="sm"
        icon={<ArrowLeft className="w-[15px] h-[15px]" />}
        onClick={() => router.push("/processes")}
        className="mb-4 !rounded-[11px]"
      >
        Буцах
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        <GlassPanel padding="none" className="p-[22px] rounded-[20px]">
          <div className="flex items-start justify-between gap-3 mb-[22px]">
            <div className="flex items-center gap-3">
              <div
                className="w-[46px] h-[46px] rounded-[13px] flex items-center justify-center shrink-0"
                style={{
                  background: `color-mix(in srgb, ${typeColor} 14%, transparent)`,
                  color: typeColor,
                }}
              >
                <TypeIcon className="w-[22px] h-[22px]" strokeWidth={1.85} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="m-0 text-[19px] font-extrabold tracking-[-0.4px] text-[var(--text)]">
                    {data.computerLabel}
                  </h2>
                  <Badge variant="info" size="sm">
                    {PROCESS_TYPE_LABELS[data.type]}
                  </Badge>
                </div>
                <div className="font-mono text-[12.5px] font-semibold text-[var(--primary2)] mt-[3px]">
                  {data.assetCode}
                </div>
              </div>
            </div>
            <Badge variant={STATUS_BADGE_VARIANTS[status]}>
              {PROCESS_STATUS_LABELS[status]}
            </Badge>
          </div>

          <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)] mb-3.5">
            Батлах урсгал
          </div>
          <WorkflowProgressView
            steps={data.workflowSteps}
            requestedByName={data.requestedByName}
            type={data.type}
            status={status}
          />

          <div className="text-[11px] text-[var(--text3)] mb-[5px]">
            Тайлбар
          </div>
          <p className="m-0 mb-[18px] text-[13.5px] leading-relaxed text-[var(--text2)] whitespace-pre-wrap px-[15px] py-[13px] bg-[var(--surface2)] border border-[var(--hair)] rounded-[13px]">
            {data.description}
          </p>

          <div className="flex flex-wrap gap-6">
            <div>
              <div className="text-[11px] text-[var(--text3)] mb-[2px]">
                Хүсэлт гаргасан
              </div>
              <div className="text-[13px] font-semibold text-[var(--text)]">
                {data.requestedByName}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text3)] mb-[2px]">
                Огноо
              </div>
              <div className="text-[13px] font-semibold text-[var(--text)]">
                {formatDateTime(data.createdAt)}
              </div>
            </div>
            {data.completedAt && (
              <div>
                <div className="text-[11px] text-[var(--text3)] mb-[2px]">
                  Дууссан
                </div>
                <div className="text-[13px] font-semibold text-[var(--text)]">
                  {formatDateTime(data.completedAt)}
                </div>
                {data.completionNote && (
                  <p className="m-0 mt-1 text-[11px] text-[var(--text3)] italic">
                    {data.completionNote}
                  </p>
                )}
              </div>
            )}
          </div>
        </GlassPanel>

        <GlassPanel
          padding="none"
          className="p-[22px] rounded-[20px] lg:sticky lg:top-20"
        >
          <h3 className="m-0 mb-4 text-[14.5px] font-bold text-[var(--text)]">
            Үйлдэл
          </h3>

          {!canApproveStep ? (
            <div className="px-3.5 py-[18px] text-center rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)]">
              <CheckCircle2
                className="w-7 h-7 text-[var(--text3)] mx-auto mb-2"
                strokeWidth={1.8}
              />
              <div className="text-[12.5px] text-[var(--text2)] leading-normal">
                Танд энэ хүсэлт дээр одоогоор үйлдэл хийх эрх алга.
              </div>
            </div>
          ) : (
            <div>
              <p className="m-0 mb-3.5 text-[12.5px] text-[var(--text2)] leading-normal">
                Та{" "}
                <b className="text-[var(--text)]">{currentStep?.name}</b>{" "}
                алхмыг батлах эсвэл татгалзах боломжтой
              </p>
              <div className="mb-3.5">
                <Textarea
                  label="Тэмдэглэл (заавал биш)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Тэмдэглэл..."
                />
              </div>
              <Button
                className="w-full h-11 !rounded-[13px]"
                style={{
                  background:
                    "linear-gradient(135deg, var(--ok), color-mix(in srgb, var(--ok) 70%, #000))",
                  boxShadow: "0 10px 22px -10px var(--ok)",
                  color: "#fff",
                }}
                icon={<Check className="w-4 h-4" />}
                loading={acting}
                onClick={() => act("approve-step")}
              >
                {currentStep && data.workflowSteps.indexOf(currentStep) === data.workflowSteps.length - 1
                  ? data.type === "Repair"
                    ? "Засвар дуусгах"
                    : "Акт хасагдалт батлах"
                  : "Зөвшөөрөх"}
              </Button>
              <Button
                variant="danger"
                className="w-full h-11 !rounded-[13px] mt-2.5"
                style={{
                  background: "color-mix(in srgb, var(--rose) 9%, transparent)",
                  color: "var(--rose)",
                  border:
                    "1px solid color-mix(in srgb, var(--rose) 30%, transparent)",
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
        </GlassPanel>
      </div>
    </div>
  );
}

function WorkflowProgressView({
  steps,
  requestedByName,
  type,
  status,
}: {
  steps: WorkflowStepProgress[];
  requestedByName: string;
  type: "Repair" | "Retirement";
  status: ProcessRequestStatus;
}) {
  const completed = status === "Completed";
  return (
    <div className="overflow-x-auto pb-1.5 mb-[22px]">
      <div className="flex items-start gap-1 min-w-max">
        <FlowNode
          icon={<UserIcon className="w-[21px] h-[21px]" strokeWidth={2} />}
          title={requestedByName}
          subtitle="Хүсэлт гаргасан"
          background={NODE_BG.pending}
        />

        {steps.map((s) => (
          <ApproverNode key={s.order} step={s} />
        ))}

        {completed && (
          <>
            <Arrow active />
            <FlowNode
              icon={<CheckCircle2 className="w-[22px] h-[22px]" />}
              title={type === "Repair" ? "Засвар хийгдсэн" : "Акт хасагдсан"}
              subtitle="Дууссан"
              background={NODE_BG.done}
            />
          </>
        )}
      </div>
    </div>
  );
}

function FlowNode({
  icon,
  title,
  subtitle,
  background,
  approverText,
  pulse,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  background: string;
  approverText?: string;
  pulse?: boolean;
}) {
  return (
    <div className="flex flex-col items-center w-[118px] shrink-0">
      <div
        className="relative w-12 h-12 rounded-[14px] flex items-center justify-center text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,.3)]"
        style={{ background }}
      >
        {icon}
        {pulse && (
          <span
            className="absolute -top-[3px] -right-[3px] w-[13px] h-[13px] rounded-full"
            style={{
              background: "var(--warn)",
              border: "2.5px solid var(--surface)",
              animation: "ringPulse 1.6s ease-out infinite",
            }}
          />
        )}
      </div>
      <div className="text-[10px] text-[var(--text3)] mt-2">{subtitle}</div>
      <div className="text-[12px] font-semibold text-[var(--text)] text-center leading-[1.25] mt-[1px] w-full truncate">
        {title}
      </div>
      {approverText && (
        <div className="text-[10px] text-[var(--text3)] text-center mt-[2px] w-full truncate">
          {approverText}
        </div>
      )}
    </div>
  );
}

function ApproverNode({ step }: { step: WorkflowStepProgress }) {
  const completed = step.isCompleted;
  const current = step.isCurrent;
  const background = completed
    ? NODE_BG.done
    : current
      ? NODE_BG.current
      : NODE_BG.pending;

  return (
    <>
      <Arrow active={completed} />
      <FlowNode
        icon={
          completed ? (
            <Check className="w-[22px] h-[22px]" strokeWidth={2.6} />
          ) : current ? (
            <Clock className="w-[22px] h-[22px]" strokeWidth={2.2} />
          ) : (
            <span className="text-[15px] font-extrabold">
              {step.order + 1}
            </span>
          )
        }
        title={step.name}
        subtitle="Алхам"
        background={background}
        pulse={current}
        approverText={
          completed && step.approvedByName
            ? `✓ ${step.approvedByName}`
            : step.approverNames.slice(0, 2).join(", ")
        }
      />
    </>
  );
}

function Arrow({ active }: { active?: boolean }) {
  return (
    <div className="flex items-center self-start pt-[18px] shrink-0">
      <ArrowRight
        className="w-[18px] h-[18px]"
        strokeWidth={2.2}
        style={{
          color: active ? "var(--ok)" : "var(--text3)",
          opacity: active ? 1 : 0.55,
        }}
      />
    </div>
  );
}
