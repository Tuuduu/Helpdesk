"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Trash2,
  Save,
  ArrowRight,
  User,
  CheckCircle2,
  Inbox,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  GlassPanel,
  Button,
  Input,
  Select,
  Spinner,
} from "@/components/ui";
import type {
  TransferWorkflowStep,
  WorkflowStepInput,
  SaveWorkflowRequest,
  WorkflowTypeValue,
} from "@/types/transferWorkflow";

const WORKFLOW_TYPE_LABELS: Record<WorkflowTypeValue, string> = {
  Transfer: "Шилжүүлэг",
  Repair: "Засвар",
  Retirement: "Акт хасагдалт",
};

/** Дизайн: алхмын дугаарын tile өнгөнүүд */
const STEP_COLORS = [
  "var(--blue)",
  "var(--violet)",
  "var(--teal)",
  "var(--warn)",
  "var(--rose)",
];

interface CompanyOption {
  id: string;
  name: string;
}

interface UserOption {
  id: string;
  fullName: string;
  position?: string;
  companyId: string;
  companyName?: string;
}

interface PagedUsers {
  items: UserOption[];
}

export function TransferWorkflowTab() {
  const { isSuperAdmin } = useAuth();

  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [workflowType, setWorkflowType] = useState<WorkflowTypeValue>("Transfer");
  const [steps, setSteps] = useState<WorkflowStepInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Companies load
  useEffect(() => {
    api.get<CompanyOption[]>("/companies").then((res) => {
      if (res.success && res.data) {
        setCompanies(res.data);
        if (!companyId && res.data.length > 0) setCompanyId(res.data[0].id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Users load when company changes — include selected company's users PLUS
  // global approvers (SuperAdmins + Admins flagged as IsGlobalApprover) so
  // cross-company approvers can be assigned without creating per-company accounts.
  useEffect(() => {
    if (!companyId) {
      setUsers([]);
      return;
    }
    Promise.all([
      api.get<PagedUsers>("/users", {
        companyId,
        pageSize: 200,
        isActive: true,
      }),
      api.get<UserOption[]>("/users/global-approvers"),
    ]).then(([companyRes, globalRes]) => {
      const companyUsers = companyRes.success && companyRes.data ? companyRes.data.items : [];
      const globalApprovers = globalRes.success && globalRes.data ? globalRes.data : [];
      const map = new Map<string, UserOption>();
      for (const u of companyUsers) map.set(u.id, u);
      for (const u of globalApprovers) if (!map.has(u.id)) map.set(u.id, u);
      setUsers(Array.from(map.values()));
    });
  }, [companyId]);

  // Workflow load when company / type changes
  const fetchWorkflow = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const res = await api.get<TransferWorkflowStep[]>("/transfer-workflows", {
      companyId,
      type: workflowType,
    });
    if (res.success && res.data) {
      setSteps(
        res.data.map((s) => ({
          name: s.name,
          approverUserIds: s.approvers.map((a) => a.userId),
        }))
      );
    } else {
      setSteps([]);
    }
    setLoading(false);
  }, [companyId, workflowType]);

  useEffect(() => {
    fetchWorkflow();
  }, [fetchWorkflow]);

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      { name: prev.length === 0 ? "Нярвын батлах" : "Менежерийн батлах", approverUserIds: [] },
    ]);
  };

  const removeStep = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const updateStepName = (index: number, name: string) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, name } : s)));
  };

  const toggleApprover = (stepIndex: number, userId: string) => {
    setSteps((prev) =>
      prev.map((s, i) => {
        if (i !== stepIndex) return s;
        const has = s.approverUserIds.includes(userId);
        return {
          ...s,
          approverUserIds: has
            ? s.approverUserIds.filter((id) => id !== userId)
            : [...s.approverUserIds, userId],
        };
      })
    );
  };

  const handleSave = async () => {
    if (!companyId) return;
    for (const s of steps) {
      if (!s.name.trim()) {
        toast.error("Алхам бүрд нэр оруулна уу");
        return;
      }
      if (s.approverUserIds.length === 0) {
        toast.error(`'${s.name}' алхамд дор хаяж нэг батлагч сонгоно уу`);
        return;
      }
    }
    setSaving(true);
    const body: SaveWorkflowRequest = { companyId, workflowType, steps };
    const res = await api.put<TransferWorkflowStep[]>(
      "/transfer-workflows",
      body
    );
    if (res.success) {
      toast.success("Workflow хадгалагдлаа");
      fetchWorkflow();
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setSaving(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div className="w-60">
          <Select
            label="Компани"
            options={companies.map((c) => ({ value: c.id, label: c.name }))}
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
          />
        </div>
        <div className="w-48">
          <Select
            label="Урсгалын төрөл"
            options={(Object.keys(WORKFLOW_TYPE_LABELS) as WorkflowTypeValue[]).map(
              (t) => ({ value: t, label: WORKFLOW_TYPE_LABELS[t] })
            )}
            value={workflowType}
            onChange={(e) => setWorkflowType(e.target.value as WorkflowTypeValue)}
          />
        </div>
        {isSuperAdmin && (
          <Button
            icon={<Save className="w-4 h-4" />}
            onClick={handleSave}
            loading={saving}
          >
            Хадгалах
          </Button>
        )}
      </div>

      {!isSuperAdmin && (
        <p className="text-[11px] text-[var(--text3)] mb-3 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" />
          Зөвхөн SuperAdmin workflow засах эрхтэй (доорх форм read-only).
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <>
          {/* Topology preview */}
          <GlassPanel className="mb-6">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-1">
              Шилжүүлгийн урсгал
            </h3>
            <p className="text-xs text-[var(--text2)] mb-3">
              Компьютер шилжүүлэхэд дамжих алхмууд
            </p>
            <TopologyView steps={steps} users={users} />
          </GlassPanel>

          {/* Step editor */}
          <GlassPanel>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[14.5px] font-bold text-[var(--text)]">
                Дунд шатны алхмууд ({steps.length})
              </h3>
              {isSuperAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={addStep}
                  disabled={steps.length >= 5}
                >
                  Алхам нэмэх
                </Button>
              )}
            </div>

            {steps.length === 0 ? (
              <div className="text-center py-10 text-[var(--text3)] text-[13px]">
                Алхам тохируулаагүй байна. Шилжүүлгийн хүсэлт User-аас Receiver
                руу шууд очно.
              </div>
            ) : (
              <div className="space-y-4">
                {steps.map((step, i) => (
                  <div
                    key={i}
                    className="rounded-[14px] border border-[var(--hair)] bg-[var(--surface2)] p-4"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div
                        className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-white font-extrabold text-[15px] shrink-0"
                        style={{ background: STEP_COLORS[i % STEP_COLORS.length] }}
                      >
                        {i + 1}
                      </div>
                      <Input
                        value={step.name}
                        onChange={(e) => updateStepName(i, e.target.value)}
                        placeholder="Алхмын нэр"
                        disabled={!isSuperAdmin}
                        className="flex-1"
                      />
                      {isSuperAdmin && (
                        <button
                          onClick={() => removeStep(i)}
                          title="Устгах"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[color-mix(in_srgb,var(--rose)_12%,transparent)] hover:text-[var(--rose)] transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="text-[11px] text-[var(--text3)] mb-2">
                      Батлагчдыг сонгоно ({step.approverUserIds.length} сонгосон)
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                      {users.length === 0 ? (
                        <span className="text-xs text-[var(--text3)] italic">
                          Эхлээд компани сонгоно уу
                        </span>
                      ) : (
                        users.map((u) => {
                          const selected = step.approverUserIds.includes(u.id);
                          const isCrossCompany = u.companyId !== companyId;
                          const chipStyle: React.CSSProperties = selected
                            ? {
                                background:
                                  "linear-gradient(135deg, var(--primary), var(--primary2))",
                                color: "var(--on-primary)",
                                borderColor: "transparent",
                              }
                            : isCrossCompany
                            ? {
                                background:
                                  "color-mix(in srgb, var(--warn) 10%, transparent)",
                                color: "var(--warn)",
                                borderColor:
                                  "color-mix(in srgb, var(--warn) 30%, transparent)",
                              }
                            : {
                                background: "var(--surface2)",
                                color: "var(--text2)",
                                borderColor: "var(--hair)",
                              };
                          return (
                            <button
                              key={u.id}
                              type="button"
                              disabled={!isSuperAdmin}
                              onClick={() => toggleApprover(i, u.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                                !isSuperAdmin ? "opacity-60 cursor-default" : ""
                              }`}
                              style={chipStyle}
                              title={
                                isCrossCompany
                                  ? `${u.companyName ?? "Бусад компани"} (Супер админ)`
                                  : undefined
                              }
                            >
                              {selected && (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              {u.fullName}
                              {isCrossCompany && (
                                <span className="opacity-70">
                                  · {u.companyName ?? "Бусад"}
                                </span>
                              )}
                              {!isCrossCompany && u.position && (
                                <span className="opacity-70">
                                  · {u.position}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassPanel>
        </>
      )}
    </>
  );
}

function TopologyView({
  steps,
  users,
}: {
  steps: WorkflowStepInput[];
  users: UserOption[];
}) {
  const userMap = new Map(users.map((u) => [u.id, u.fullName]));

  return (
    <div className="overflow-x-auto">
      <div className="flex items-stretch gap-2 min-w-max py-3">
        {/* Requester node */}
        <Node
          icon={<User className="w-5 h-5" />}
          title="Хүсэлт гаргагч"
          color="var(--mut)"
          subtitle="Эзэмшигч"
        />

        {steps.map((step, i) => (
          <ArrowAndNode
            key={i}
            step={step}
            stepIndex={i}
            userMap={userMap}
          />
        ))}

        {/* Arrow before receiver */}
        <ArrowOnly />

        {/* Receiver node */}
        <Node
          icon={<Inbox className="w-5 h-5" />}
          title="Хүлээн авагч"
          color="var(--blue)"
          subtitle="ToUser"
        />
      </div>
    </div>
  );
}

function Node({
  icon,
  title,
  subtitle,
  color,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  color: string;
  body?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center w-44 flex-shrink-0">
      <div
        className="w-[42px] h-[42px] rounded-xl text-white flex items-center justify-center shadow-md"
        style={{ background: color }}
      >
        {icon}
      </div>
      <div className="text-[11px] text-[var(--text3)] mt-2">{subtitle}</div>
      <div className="text-[13px] font-semibold text-[var(--text)] text-center">
        {title}
      </div>
      {body && <div className="mt-2 w-full">{body}</div>}
    </div>
  );
}

function ArrowOnly() {
  return (
    <div className="flex items-center justify-center px-2 self-start mt-[14px]">
      <ArrowRight className="w-5 h-5 text-[var(--text3)]" />
    </div>
  );
}

function ArrowAndNode({
  step,
  stepIndex,
  userMap,
}: {
  step: WorkflowStepInput;
  stepIndex: number;
  userMap: Map<string, string>;
}) {
  return (
    <>
      <ArrowOnly />
      <Node
        icon={
          <span className="text-base font-bold">{`${stepIndex + 1}`}</span>
        }
        title={step.name || `Алхам ${stepIndex + 1}`}
        subtitle="Дунд шат"
        color={`linear-gradient(135deg, var(--violet), var(--primary2))`}
        body={
          <div className="text-[10px] text-center text-[var(--text2)] max-h-12 overflow-hidden">
            {step.approverUserIds.length === 0 ? (
              <span className="text-[var(--warn)] italic">
                Батлагч сонгоогүй
              </span>
            ) : (
              step.approverUserIds
                .map((id) => userMap.get(id) ?? "?")
                .join(", ")
            )}
          </div>
        }
      />
    </>
  );
}
