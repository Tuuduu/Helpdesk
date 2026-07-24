"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeftRight, Send, Info, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  GlassPanel,
  Button,
  SearchableSelect,
  Textarea,
  Spinner,
} from "@/components/ui";
import type {
  ComputerResponse,
  CreateTransferRequestRequest,
  TransferRequestResponse,
} from "@/types/computer";

interface CompanyOption {
  id: string;
  name: string;
}

interface UserOption {
  id: string;
  fullName: string;
  position?: string;
  companyId: string;
  departmentName?: string;
}

/** Нөөц данснаас шилжүүлэх эрхтэй роль (сервер давхар шалгана) */
const CAN_ASSIGN_ROLES = ["SuperAdmin", "Admin", "ITStorekeeper", "HRManager"];

/**
 * Нөөц данс болон бусад компьютерээс ажилтанд хуваарилах хүсэлт үүсгэх
 * (Хүний нөөц шинэ ажилтанд нөөцөөс компьютер сонгож өгөх урсгал).
 */
export default function AssignFromReservePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user, role } = useAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [computer, setComputer] = useState<ComputerResponse | null>(null);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);

  const [toCompanyId, setToCompanyId] = useState("");
  const [toUserId, setToUserId] = useState("");
  const [reason, setReason] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [cRes, compRes] = await Promise.all([
      api.get<ComputerResponse>(`/computers/${id}`),
      api.get<CompanyOption[]>("/companies"),
    ]);
    if (cRes.success && cRes.data) {
      setComputer(cRes.data);
      setToCompanyId(cRes.data.companyId);
    } else {
      toast.error(cRes.errors?.[0] || "Компьютер олдсонгүй");
    }
    if (compRes.success && compRes.data) setCompanies(compRes.data);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Хүлээн авагчийн нэр дэвшигчид — сонгосон компаниар
  useEffect(() => {
    if (!toCompanyId || !computer) {
      setUsers([]);
      return;
    }
    api
      .get<UserOption[]>("/users/colleagues", { companyId: toCompanyId })
      .then((res) => {
        if (res.success && res.data) {
          setUsers(res.data.filter((u) => u.id !== computer.ownerUserId));
        } else {
          setUsers([]);
        }
      });
  }, [toCompanyId, computer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const body: CreateTransferRequestRequest = {
      computerId: id,
      toUserId,
      reason,
    };

    const res = await api.post<TransferRequestResponse>(
      "/computer-transfers",
      body
    );

    if (res.success && res.data) {
      toast.success("Шилжүүлгийн хүсэлт илгээгдлээ");
      router.push("/transfers");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!computer) return null;

  // Guard: эзэмшигч өөрөө эсвэл нөөцөөс хуваарилах эрхтэй роль
  const isOwner = computer.ownerUserId === user?.id;
  const canAssign = isOwner || (role && CAN_ASSIGN_ROLES.includes(role));
  if (!canAssign) {
    return (
      <div className="max-w-[560px] mx-auto animate-float-up">
        <GlassPanel>
          <div className="text-center py-10">
            <p className="text-sm text-[var(--text2)]">
              Энэ компьютер дээр шилжүүлэх хүсэлт үүсгэх эрхгүй байна.
            </p>
            <Button
              variant="ghost"
              className="mt-4"
              onClick={() => router.push("/computers")}
            >
              Буцах
            </Button>
          </div>
        </GlassPanel>
      </div>
    );
  }

  return (
    <div className="max-w-[560px] mx-auto animate-float-up">
      <form onSubmit={handleSubmit}>
        <GlassPanel padding="none" className="overflow-visible">
          {/* Header — дизайн: gradient icon tile + гарчиг + хаах товч */}
          <div className="flex items-center gap-[13px] px-6 pt-[22px] pb-4">
            <div
              className="w-[46px] h-[46px] rounded-[14px] flex items-center justify-center shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, var(--primary), var(--primary2))",
                boxShadow: "0 10px 22px -10px var(--primary)",
              }}
            >
              <ArrowLeftRight className="w-[22px] h-[22px] text-[var(--on-primary)]" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-[17px] font-bold tracking-[-0.3px] text-[var(--text)]">
                Ажилтанд хуваарилах хүсэлт
              </h3>
              <p className="text-xs text-[var(--text2)] mt-0.5 truncate">
                {computer.assetCode} · {computer.brand} {computer.model} ·{" "}
                {computer.ownerName}
              </p>
            </div>
            <button
              type="button"
              aria-label="Буцах"
              onClick={() => router.back()}
              className="w-8 h-8 rounded-[9px] border border-[var(--hair)] bg-[var(--surface2)] text-[var(--text2)] flex items-center justify-center hover:bg-[var(--surface)] transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6">
            {/* Info banner */}
            <div
              className="flex items-start gap-[9px] px-3.5 py-3 rounded-[13px] mb-[18px]"
              style={{
                background: "color-mix(in srgb, var(--blue) 9%, transparent)",
                border:
                  "1px solid color-mix(in srgb, var(--blue) 22%, transparent)",
              }}
            >
              <Info
                className="w-4 h-4 shrink-0 mt-[1px]"
                style={{ color: "var(--blue)" }}
              />
              <span className="text-[11.5px] leading-relaxed text-[var(--text2)]">
                Хүсэлт илгээсний дараа компьютер{" "}
                <b className="text-[var(--text)]">Шилжиж буй (InTransfer)</b>{" "}
                төлөвт орох ба батлах урсгал болон хүлээн авагчийн зөвшөөрлийн
                дараа шилжүүлэг бүртгэгдэнэ.
              </span>
            </div>

            <div className="space-y-4">
              <SearchableSelect
                label="Компани"
                options={companies.map((c) => ({ value: c.id, label: c.name }))}
                value={toCompanyId}
                onChange={(val) => {
                  setToCompanyId(val);
                  setToUserId("");
                }}
                placeholder="Компани сонгох"
                emptyMessage="Компани олдсонгүй"
                required
              />

              <SearchableSelect
                label="Хүлээн авагч ажилтан"
                options={users.map((u) => ({
                  value: u.id,
                  label: u.fullName,
                  sublabel: [u.departmentName, u.position]
                    .filter(Boolean)
                    .join(" · "),
                }))}
                value={toUserId}
                onChange={setToUserId}
                placeholder={
                  toCompanyId
                    ? "Ажилтан сонгох (хайж болно)"
                    : "Эхлээд компани сонгоно уу"
                }
                emptyMessage="Ажилтан олдсонгүй"
                disabled={!toCompanyId}
                required
              />

              <Textarea
                label="Шалтгаан"
                placeholder="Жишээ: Шинээр ажилд орсон ажилтанд нөөцөөс хуваарилах"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 px-6 pt-4 pb-[22px] mt-1.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.back()}
            >
              Цуцлах
            </Button>
            <Button
              type="submit"
              loading={submitting}
              icon={<Send className="w-4 h-4" />}
            >
              Хүсэлт илгээх
            </Button>
          </div>
        </GlassPanel>
      </form>
    </div>
  );
}
