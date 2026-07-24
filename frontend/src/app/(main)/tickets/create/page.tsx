"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { CALL_TYPE_LABELS, TICKET_PRIORITY_LABELS, type TicketPriority } from "@/lib/constants";
import {
  GlassPanel,
  Button,
  Input,
  SelectMenu,
  Textarea,
} from "@/components/ui";
import { User, Ticket, Plus, Check } from "lucide-react";
import type { CreateTicketRequest } from "@/types/ticket";
import type { TicketResponse } from "@/types/ticket";
import type { ComputerListItem } from "@/types/computer";
import toast from "react-hot-toast";

interface CompanyOption {
  id: string;
  name: string;
}

interface CallTypeOption {
  value: string;
  label: string;
  defaultPriority: string;
}

interface DepartmentOption {
  id: string;
  name: string;
}

/** Зэрэглэл → semantic token өнгө (theme дагадаг) */
const PRIORITY_TOKENS: Record<TicketPriority, string> = {
  Low: "var(--mut)",
  Medium: "var(--blue)",
  High: "var(--warn)",
  Urgent: "var(--rose)",
};

export default function TicketCreatePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [callTypeOptions, setCallTypeOptions] = useState<CallTypeOption[]>([]);
  const [autoPriority, setAutoPriority] = useState("Medium");

  const [isGuest, setIsGuest] = useState(false);
  const [callType, setCallType] = useState("");
  const [companyId, setCompanyId] = useState(user?.companyId ?? "");
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [position, setPosition] = useState(user?.position ?? "");
  const [department, setDepartment] = useState(user?.departmentName ?? "");
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [computerNumber, setComputerNumber] = useState(user?.computerNumber ?? "");
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    async function loadOptions() {
      const [compRes, ctRes] = await Promise.all([
        api.get<CompanyOption[]>("/companies"),
        api.get<{ code: string; label: string; defaultPriority: string }[]>("/settings/call-types/active"),
      ]);
      if (compRes.success && compRes.data) setCompanies(compRes.data);
      if (ctRes.success && ctRes.data) {
        const opts = ctRes.data.map((ct) => ({
          value: ct.code,
          label: ct.label,
          defaultPriority: ct.defaultPriority ?? "Medium",
        }));
        setCallTypeOptions(opts);
        if (opts.length > 0) {
          setCallType(opts[0].value);
          setAutoPriority(opts[0].defaultPriority);
        }
      } else {
        const fallback = Object.entries(CALL_TYPE_LABELS).map(([value, label]) => ({
          value, label, defaultPriority: "Medium",
        }));
        setCallTypeOptions(fallback);
        setCallType(fallback[0]?.value ?? "");
        setAutoPriority("Medium");
      }
    }
    loadOptions();
  }, []);

  // Pre-fill from logged-in user when not guest
  useEffect(() => {
    if (!isGuest && user) {
      setFullName(user.fullName);
      setPosition(user.position ?? "");
      setDepartment(user.departmentName ?? "");
      setComputerNumber(user.computerNumber ?? "");
      setPhoneNumber(user.phoneNumber ?? "");
      setCompanyId(user.companyId);
    } else if (isGuest) {
      setFullName("");
      setPosition("");
      setDepartment("");
      setComputerNumber("");
      setPhoneNumber("");
      setCompanyId("");
    }
  }, [isGuest, user]);

  // Хэлтэс нийт компанид нийтлэг тул нэг удаа ачаална
  useEffect(() => {
    api.get<DepartmentOption[]>("/departments").then((res) => {
      if (res.success && res.data) setDepartments(res.data);
    });
  }, []);

  // Хэрэглэгчийн бүртгэлтэй компьютер байвал domain name-ыг "Компьютерийн дугаар"-т
  // автомат бөглөнө (зочин биш үед).
  useEffect(() => {
    if (isGuest || !user) return;
    api.get<ComputerListItem[]>("/computers/me").then((res) => {
      if (!res.success || !res.data || res.data.length === 0) return;
      // domainName байгаа эхний компьютер, эс байвал AssetCode-ыг
      const first =
        res.data.find((c) => c.domainName && c.domainName.trim()) ??
        res.data[0];
      const auto = first.domainName?.trim() || first.assetCode;
      // Хэрэглэгч өөрөө юм оруулаагүй бол л автомат бөглөнө
      setComputerNumber((prev) => prev || auto);
    });
  }, [user, isGuest]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const body: CreateTicketRequest = {
      callType,
      companyId,
      fullName,
      position: position || undefined,
      department: department || undefined,
      computerNumber: computerNumber || undefined,
      phoneNumber,
      title,
      description,
      isGuest,
    };

    const res = await api.post<TicketResponse>("/tickets", body);

    if (res.success && res.data) {
      toast.success("Тикет амжилттай үүсгэлээ");
      router.push(`/tickets/${res.data.id}`);
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }

    setLoading(false);
  };

  const priorityToken =
    PRIORITY_TOKENS[autoPriority as TicketPriority] ?? "var(--mut)";

  return (
    <form onSubmit={handleSubmit} className="animate-float-up">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Requester info */}
        <GlassPanel>
          <div className="flex items-center gap-[9px] mb-[18px]">
            <div
              className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center shrink-0"
              style={{
                background: "color-mix(in srgb, var(--primary) 13%, transparent)",
                color: "var(--primary2)",
              }}
            >
              <User className="w-4 h-4" strokeWidth={1.9} />
            </div>
            <h3 className="text-[14.5px] font-bold text-[var(--text)]">
              Хүсэлт гаргагчийн мэдээлэл
            </h3>
          </div>

          {/* Guest toggle */}
          <button
            type="button"
            onClick={() => setIsGuest(!isGuest)}
            className="flex items-center gap-[11px] w-full px-[13px] py-[11px] rounded-[13px] bg-[var(--surface2)] border border-[var(--hair)] cursor-pointer mb-4 transition-all hover:bg-[var(--surface3)]"
          >
            <span
              className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all"
              style={
                isGuest
                  ? {
                      background:
                        "linear-gradient(135deg, var(--primary), var(--primary2))",
                      color: "var(--on-primary)",
                    }
                  : {
                      background: "var(--surface)",
                      border: "1px solid var(--hair2)",
                    }
              }
            >
              {isGuest && <Check className="w-3.5 h-3.5" strokeWidth={2.8} />}
            </span>
            <span className="text-left flex-1">
              <span className="block text-[13px] font-semibold text-[var(--text)]">
                Зочин хэрэглэгч
              </span>
              <span className="block text-[11px] text-[var(--text3)]">
                Системд бүртгэлгүй хүний өмнөөс үүсгэх
              </span>
            </span>
          </button>

          <div className="flex flex-col gap-[13px]">
            <div>
              <SelectMenu
                label="Дуудлагын төрөл"
                options={callTypeOptions}
                value={callType}
                onChange={(v) => {
                  setCallType(v);
                  const selected = callTypeOptions.find((o) => o.value === v);
                  if (selected) setAutoPriority(selected.defaultPriority);
                }}
                required
              />
              {autoPriority && (
                <p className="mt-2 flex items-center gap-[7px] text-[11.5px] text-[var(--text3)]">
                  Анхдагч зэрэглэл:
                  <span
                    className="inline-flex items-center px-2.5 py-[3px] rounded-full text-[11px] font-bold"
                    style={{
                      color: priorityToken,
                      background: `color-mix(in srgb, ${priorityToken} 12%, transparent)`,
                      border: `1px solid color-mix(in srgb, ${priorityToken} 26%, transparent)`,
                    }}
                  >
                    {TICKET_PRIORITY_LABELS[autoPriority as TicketPriority] ?? autoPriority}
                  </span>
                </p>
              )}
            </div>

            {companies.length > 0 && (
              <SelectMenu
                label="Компани"
                options={companies.map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
                value={companyId}
                onChange={(v) => setCompanyId(v)}
                placeholder="Компани сонгох"
                required
              />
            )}

            {/* If no companies loaded, show hidden input for companyId */}
            {companies.length === 0 && companyId && (
              <input type="hidden" value={companyId} />
            )}

            <Input
              label="Овог нэр"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[13px]">
              <Input
                label="Албан тушаал"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
              />
              {departments.length > 0 ? (
                <SelectMenu
                  label="Хэлтэс"
                  options={[
                    { value: "", label: "Сонгох..." },
                    ...departments.map((d) => ({
                      value: d.name,
                      label: d.name,
                    })),
                  ]}
                  value={department}
                  onChange={(v) => setDepartment(v)}
                  placeholder="Сонгох..."
                />
              ) : (
                <Input
                  label="Хэлтэс"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Жишээ: НББ"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[13px]">
              <Input
                label="Компьютерийн дугаар"
                value={computerNumber}
                onChange={(e) => setComputerNumber(e.target.value)}
              />
              <Input
                label="Утасны дугаар"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>
          </div>
        </GlassPanel>

        {/* Ticket content */}
        <GlassPanel>
          <div className="flex items-center gap-[9px] mb-[18px]">
            <div
              className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center shrink-0"
              style={{
                background: "color-mix(in srgb, var(--violet) 14%, transparent)",
                color: "var(--violet)",
              }}
            >
              <Ticket className="w-4 h-4" strokeWidth={1.9} />
            </div>
            <h3 className="text-[14.5px] font-bold text-[var(--text)]">
              Тикетийн мэдээлэл
            </h3>
          </div>

          <div className="flex flex-col gap-[13px]">
            <Input
              label="Гарчиг"
              placeholder="Асуудлыг товч тайлбарлана уу"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <div>
              <label
                htmlFor="ticket-description"
                className="flex items-center justify-between text-[12px] font-semibold text-[var(--text2)] mb-1.5"
              >
                <span>
                  Дэлгэрэнгүй тайлбар{" "}
                  <span style={{ color: "var(--rose)" }}>*</span>
                </span>
                <span className="text-[var(--text3)] font-medium">
                  {description.length}
                </span>
              </label>
              <Textarea
                id="ticket-description"
                placeholder="Асуудлыг дэлгэрэнгүй бичнэ үү..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={8}
                required
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 mt-5 pt-[18px] border-t border-[var(--hair2)]">
            <Button
              type="submit"
              loading={loading}
              icon={<Plus className="w-4 h-4" strokeWidth={2.2} />}
            >
              Тикет үүсгэх
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.back()}
            >
              Буцах
            </Button>
          </div>
        </GlassPanel>
      </div>
    </form>
  );
}
