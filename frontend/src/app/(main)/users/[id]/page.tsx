"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Monitor,
  Calendar,
  Save,
  KeyRound,
  Pencil,
  CheckCircle2,
  BadgeCheck,
  Archive,
  FileBarChart,
  BookUser,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatDateTime, getInitials } from "@/lib/utils";
import { USER_ROLE_LABELS, type UserRole } from "@/lib/constants";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  Button,
  Input,
  Select,
  Badge,
  Spinner,
  ConfirmDialog,
  Modal,
} from "@/components/ui";
import type { UserResponse, UpdateUserRequest } from "@/types/user";
import toast from "react-hot-toast";

const ROLE_OPTIONS = [
  { value: "User", label: "Хэрэглэгч" },
  { value: "ITStorekeeper", label: "МТ инженер" },
  { value: "Accountant", label: "Нягтлан бодогч" },
  { value: "HRManager", label: "Хүний нөөцийн менежер" },
  { value: "Admin", label: "Админ" },
  { value: "SuperAdmin", label: "Супер админ" },
];

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, var(--blue), var(--violet))",
  "linear-gradient(135deg, var(--violet), var(--rose))",
  "linear-gradient(135deg, var(--teal), var(--blue))",
  "linear-gradient(135deg, var(--ok), var(--teal))",
  "linear-gradient(135deg, var(--warn), var(--rose))",
  "linear-gradient(135deg, var(--primary), var(--primary2))",
];

function avatarBg(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h + name.charCodeAt(i)) % 997;
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
}

interface CompanyOption {
  id: string;
  name: string;
}

interface DepartmentOption {
  id: string;
  name: string;
}

export default function UserDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const router = useRouter();
  const { isSuperAdmin, isAdmin } = useAuth();

  const [user, setUser] = useState<UserResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    companyId: "",
    departmentId: "",
    position: "",
    phoneNumber: "",
    computerNumber: "",
    role: "User" as UserRole,
    isActive: true,
    isGlobalApprover: false,
    showOnLoginPage: false,
    isReserveAccount: false,
    canAddComputers: false,
    canViewReports: false,
    canViewVendors: false,
  });
  const [saveLoading, setSaveLoading] = useState(false);

  // Deactivate confirm
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateLoading, setDeactivateLoading] = useState(false);

  // Hard delete confirm
  const [hardDeleteOpen, setHardDeleteOpen] = useState(false);
  const [hardDeleteLoading, setHardDeleteLoading] = useState(false);

  // Reset password modal
  const [pwOpen, setPwOpen] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");

  const fetchUser = useCallback(async () => {
    const res = await api.get<UserResponse>(`/users/${params.id}`);
    if (res.success && res.data) {
      setUser(res.data);
      setForm({
        fullName: res.data.fullName,
        companyId: res.data.companyId,
        departmentId: res.data.departmentId ?? "",
        position: res.data.position ?? "",
        phoneNumber: res.data.phoneNumber ?? "",
        computerNumber: res.data.computerNumber ?? "",
        role: res.data.role,
        isActive: res.data.isActive,
        isGlobalApprover: res.data.isGlobalApprover ?? false,
        showOnLoginPage: res.data.showOnLoginPage ?? false,
        isReserveAccount: res.data.isReserveAccount ?? false,
        canAddComputers: res.data.canAddComputers ?? false,
        canViewReports: res.data.canViewReports ?? false,
        canViewVendors: res.data.canViewVendors ?? false,
      });
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (editing && companies.length === 0) {
      api.get<CompanyOption[]>("/companies").then((res) => {
        if (res.success && res.data) setCompanies(res.data);
      });
    }
  }, [editing, companies.length]);

  // Load departments once when editing starts — global list
  useEffect(() => {
    if (!editing || departments.length > 0) return;
    api.get<DepartmentOption[]>("/departments").then((res) => {
      if (res.success && res.data) setDepartments(res.data);
    });
  }, [editing, departments.length]);

  // Эрхийн флагууд зөвхөн эдгээр рольд утга учиртай (SuperAdmin үргэлж бүрэн эрхтэй)
  const permissionEligible = (r: UserRole) =>
    r === "Admin" || r === "Accountant" || r === "HRManager";

  const handleSave = async () => {
    setSaveLoading(true);
    const eligible = permissionEligible(form.role);
    const body: UpdateUserRequest = {
      fullName: form.fullName,
      companyId: form.companyId,
      departmentId: form.departmentId || undefined,
      position: form.position || undefined,
      phoneNumber: form.phoneNumber || undefined,
      computerNumber: form.computerNumber || undefined,
      role: form.role,
      isActive: form.isActive,
      isGlobalApprover: form.role === "Admin" ? form.isGlobalApprover : false,
      showOnLoginPage:
        form.role === "Admin" || form.role === "SuperAdmin"
          ? form.showOnLoginPage
          : false,
      isReserveAccount: form.isReserveAccount,
      canAddComputers: eligible ? form.canAddComputers : false,
      canViewReports: eligible ? form.canViewReports : false,
      canViewVendors: eligible ? form.canViewVendors : false,
    };
    const res = await api.put<UserResponse>(`/users/${params.id}`, body);
    if (res.success && res.data) {
      setUser(res.data);
      // Form-ыг серверийн бодит утгаар sync хийнэ — сервер талд цэвэрлэгдсэн
      // эрхийн флагууд дараагийн засварт хуучин утгаараа буцаж ирэхээс сэргийлнэ
      setForm({
        fullName: res.data.fullName,
        companyId: res.data.companyId,
        departmentId: res.data.departmentId ?? "",
        position: res.data.position ?? "",
        phoneNumber: res.data.phoneNumber ?? "",
        computerNumber: res.data.computerNumber ?? "",
        role: res.data.role,
        isActive: res.data.isActive,
        isGlobalApprover: res.data.isGlobalApprover ?? false,
        showOnLoginPage: res.data.showOnLoginPage ?? false,
        isReserveAccount: res.data.isReserveAccount ?? false,
        canAddComputers: res.data.canAddComputers ?? false,
        canViewReports: res.data.canViewReports ?? false,
        canViewVendors: res.data.canViewVendors ?? false,
      });
      setEditing(false);
      toast.success("Хэрэглэгч шинэчлэгдлээ");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setSaveLoading(false);
  };

  const handleResetPassword = async () => {
    if (pwNew.length < 6) {
      toast.error("Нууц үг хамгийн багадаа 6 тэмдэгт байх ёстой");
      return;
    }
    if (pwNew !== pwConfirm) {
      toast.error("Нууц үг тохирохгүй байна");
      return;
    }
    setPwLoading(true);
    const res = await api.post(`/users/${params.id}/reset-password`, {
      newPassword: pwNew,
    });
    if (res.success) {
      toast.success("Нууц үг амжилттай шинэчлэгдлээ");
      setPwOpen(false);
      setPwNew("");
      setPwConfirm("");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setPwLoading(false);
  };

  const handleDeactivate = async () => {
    setDeactivateLoading(true);
    const res = await api.delete(`/users/${params.id}`);
    if (res.success) {
      toast.success("Хэрэглэгч идэвхгүй болгогдлоо");
      router.push("/users");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setDeactivateLoading(false);
    setDeactivateOpen(false);
  };

  const handleHardDelete = async () => {
    setHardDeleteLoading(true);
    const res = await api.delete(`/users/${params.id}/permanent`);
    if (res.success) {
      toast.success("Хэрэглэгч бүрмөсөн устгагдлаа");
      router.push("/users");
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setHardDeleteLoading(false);
    setHardDeleteOpen(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-20 text-[13px] text-[var(--text3)]">
        Хэрэглэгч олдсонгүй
      </div>
    );
  }

  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        {/* Back to list */}
        <button
          onClick={() => router.push("/users")}
          className="inline-flex items-center gap-[7px] mb-4 px-3.5 py-2 rounded-[11px] border border-[var(--hair)] bg-[var(--surface2)] text-[12.5px] font-semibold text-[var(--text2)] transition-colors hover:bg-[var(--surface3)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="w-[15px] h-[15px]" /> Жагсаалт руу буцах
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">
          {/* Profile card */}
          <div className="glass px-[22px] py-6">
            <div className="flex flex-col items-center text-center">
              <div
                className="w-20 h-20 rounded-full text-white text-[28px] font-bold flex items-center justify-center mb-3.5 shadow-[var(--shadow)]"
                style={{ background: avatarBg(user.fullName) }}
              >
                {getInitials(user.fullName)}
              </div>
              <h3 className="text-[18px] font-bold tracking-[-0.3px] text-[var(--text)]">
                {user.fullName}
              </h3>
              <p className="mt-[3px] text-[13px] text-[var(--text3)]">
                {user.position || "—"}
              </p>
              <div className="flex items-center gap-[7px] mt-3">
                <Badge
                  variant={
                    user.role === "SuperAdmin"
                      ? "info"
                      : user.role === "Admin"
                      ? "warning"
                      : "neutral"
                  }
                >
                  {USER_ROLE_LABELS[user.role]}
                </Badge>
                <Badge variant={user.isActive ? "success" : "danger"} size="sm">
                  {user.isActive ? "Идэвхтэй" : "Идэвхгүй"}
                </Badge>
                {user.isReserveAccount && (
                  <Badge variant="info" size="sm">
                    Нөөц
                  </Badge>
                )}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[var(--hair2)] flex flex-col gap-3">
              <InfoRow icon={Mail} value={user.email} />
              <InfoRow icon={Building2} value={user.companyName} />
              <InfoRow icon={Phone} value={user.phoneNumber} />
              <InfoRow icon={Monitor} value={user.computerNumber} />
              <InfoRow icon={Calendar} value={formatDateTime(user.createdAt)} />
            </div>

            {/* Actions: password reset (SuperAdmin any; Admin non-SuperAdmin), deactivate/delete (SuperAdmin) */}
            {!editing &&
              (isSuperAdmin || (isAdmin && user.role !== "SuperAdmin") ? (
                <div className="mt-[18px] pt-4 border-t border-[var(--hair2)] flex flex-col gap-2">
                  <button
                    onClick={() => setPwOpen(true)}
                    className="inline-flex items-center justify-center gap-[7px] w-full h-[38px] rounded-[11px] border border-[var(--hair)] bg-[var(--surface2)] text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface3)]"
                  >
                    <KeyRound className="w-[15px] h-[15px]" /> Нууц үг солих
                  </button>
                  {isSuperAdmin && user.isActive && (
                    <button
                      onClick={() => setDeactivateOpen(true)}
                      className="w-full h-[38px] rounded-[11px] text-[12.5px] font-semibold transition-colors"
                      style={{
                        border:
                          "1px solid color-mix(in srgb, var(--rose) 30%, transparent)",
                        background:
                          "color-mix(in srgb, var(--rose) 9%, transparent)",
                        color: "var(--rose)",
                      }}
                    >
                      Идэвхгүй болгох
                    </button>
                  )}
                  {isSuperAdmin && (
                    <button
                      onClick={() => setHardDeleteOpen(true)}
                      className="w-full h-[38px] rounded-[11px] bg-transparent text-[12.5px] font-semibold transition-colors"
                      style={{
                        border:
                          "1px solid color-mix(in srgb, var(--rose) 30%, transparent)",
                        color: "var(--rose)",
                      }}
                    >
                      Бүрмөсөн устгах
                    </button>
                  )}
                </div>
              ) : null)}
          </div>

          {/* Detail / edit panel */}
          <div className="glass p-6">
            {editing ? (
              <>
                <div className="flex items-center gap-[9px] mb-[18px]">
                  <div
                    className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center"
                    style={{
                      background:
                        "color-mix(in srgb, var(--primary) 13%, transparent)",
                    }}
                  >
                    <Pencil className="w-4 h-4 text-[var(--primary2)]" />
                  </div>
                  <h3 className="text-[15px] font-bold text-[var(--text)]">
                    Мэдээлэл засах
                  </h3>
                </div>

                {/* Section: basic info */}
                <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)] mb-3">
                  Үндсэн мэдээлэл
                </div>
                <div className="flex flex-col gap-3.5 mb-6">
                  <Input
                    label="Овог нэр"
                    value={form.fullName}
                    onChange={(e) =>
                      setForm({ ...form, fullName: e.target.value })
                    }
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {companies.length > 0 && (
                      <Select
                        label="Компани"
                        options={companies.map((c) => ({
                          value: c.id,
                          label: c.name,
                        }))}
                        value={form.companyId}
                        onChange={(e) =>
                          setForm({ ...form, companyId: e.target.value })
                        }
                      />
                    )}
                    <Select
                      label="Роль"
                      options={ROLE_OPTIONS}
                      value={form.role}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          role: e.target.value as UserRole,
                        })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Select
                      label="Хэлтэс"
                      options={[
                        { value: "", label: "Сонгоогүй" },
                        ...departments.map((d) => ({
                          value: d.id,
                          label: d.name,
                        })),
                      ]}
                      value={form.departmentId}
                      onChange={(e) =>
                        setForm({ ...form, departmentId: e.target.value })
                      }
                    />
                    <Input
                      label="Албан тушаал"
                      value={form.position}
                      onChange={(e) =>
                        setForm({ ...form, position: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Утас"
                      value={form.phoneNumber}
                      onChange={(e) =>
                        setForm({ ...form, phoneNumber: e.target.value })
                      }
                    />
                    <Input
                      label="Компьютер №"
                      value={form.computerNumber}
                      onChange={(e) =>
                        setForm({ ...form, computerNumber: e.target.value })
                      }
                    />
                  </div>
                </div>

                {/* Section: permissions & status */}
                <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)] mb-3">
                  Эрх ба төлөв
                </div>
                <div className="rounded-2xl border border-[var(--hair)] bg-[var(--surface2)] overflow-hidden">
                  {/* Active toggle */}
                  <div
                    onClick={() => setForm({ ...form, isActive: !form.isActive })}
                    className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                  >
                    <div
                      className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                      style={{
                        background:
                          "color-mix(in srgb, var(--ok) 14%, transparent)",
                      }}
                    >
                      <CheckCircle2
                        className="w-[17px] h-[17px]"
                        style={{ color: "var(--ok)" }}
                      />
                    </div>
                    <div className="flex-1">
                      <div className="text-[13px] font-semibold text-[var(--text)]">
                        Идэвхтэй
                      </div>
                      <div className="text-[11.5px] text-[var(--text3)]">
                        Системд нэвтрэх боломжтой
                      </div>
                    </div>
                    <ToggleSwitch on={form.isActive} />
                  </div>

                  {/* Global approver (Admin only) */}
                  {form.role === "Admin" && (
                    <div
                      onClick={() =>
                        setForm({
                          ...form,
                          isGlobalApprover: !form.isGlobalApprover,
                        })
                      }
                      className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                    >
                      <div
                        className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                        style={{
                          background:
                            "color-mix(in srgb, var(--violet) 14%, transparent)",
                        }}
                      >
                        <BadgeCheck
                          className="w-[17px] h-[17px]"
                          style={{ color: "var(--violet)" }}
                        />
                      </div>
                      <div className="flex-1">
                        <div className="text-[13px] font-semibold text-[var(--text)]">
                          Бүх компанийн шилжүүлгийн урсгалд оролцох эрх
                        </div>
                        <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                          Энэ хэрэглэгчийг бусад компанийн workflow дотор
                          approver-аар тохируулах боломжтой болгоно.
                        </div>
                      </div>
                      <ToggleSwitch on={form.isGlobalApprover} />
                    </div>
                  )}

                  {/* Show on login page (Admin / SuperAdmin) */}
                  {(form.role === "Admin" || form.role === "SuperAdmin") && (
                    <div
                      onClick={() =>
                        setForm({
                          ...form,
                          showOnLoginPage: !form.showOnLoginPage,
                        })
                      }
                      className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                    >
                      <div
                        className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                        style={{
                          background:
                            "color-mix(in srgb, var(--blue) 14%, transparent)",
                        }}
                      >
                        <Phone
                          className="w-[17px] h-[17px]"
                          style={{ color: "var(--blue)" }}
                        />
                      </div>
                      <div className="flex-1">
                        <div className="text-[13px] font-semibold text-[var(--text)]">
                          Login хуудсанд утасны дуудлага хийдэг ажилтнаар
                          харуулах
                        </div>
                        <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                          Нэвтрэх хуудаснаас гадны хэрэглэгч энэ хүн рүү шууд
                          утасдах боломжтой болно.
                        </div>
                      </div>
                      <ToggleSwitch on={form.showOnLoginPage} />
                    </div>
                  )}

                  {/* Хэрэглэгч бүрийн эрхүүд (Admin / Нягтлан / Хүний нөөц) */}
                  {permissionEligible(form.role) && (
                    <>
                      <div
                        onClick={() =>
                          setForm({
                            ...form,
                            canAddComputers: !form.canAddComputers,
                          })
                        }
                        className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                      >
                        <div
                          className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                          style={{
                            background:
                              "color-mix(in srgb, var(--teal) 14%, transparent)",
                          }}
                        >
                          <Monitor
                            className="w-[17px] h-[17px]"
                            style={{ color: "var(--teal)" }}
                          />
                        </div>
                        <div className="flex-1">
                          <div className="text-[13px] font-semibold text-[var(--text)]">
                            Компьютер нэмэх эрх
                          </div>
                          <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                            Шинэ компьютер бүртгэх боломжтой болно
                          </div>
                        </div>
                        <ToggleSwitch on={form.canAddComputers} />
                      </div>

                      <div
                        onClick={() =>
                          setForm({
                            ...form,
                            canViewReports: !form.canViewReports,
                          })
                        }
                        className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                      >
                        <div
                          className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                          style={{
                            background:
                              "color-mix(in srgb, var(--blue) 14%, transparent)",
                          }}
                        >
                          <FileBarChart
                            className="w-[17px] h-[17px]"
                            style={{ color: "var(--blue)" }}
                          />
                        </div>
                        <div className="flex-1">
                          <div className="text-[13px] font-semibold text-[var(--text)]">
                            Тайлан харах, татах эрх
                          </div>
                          <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                            Тайлан хуудас нээгдэж, Excel татах боломжтой болно
                          </div>
                        </div>
                        <ToggleSwitch on={form.canViewReports} />
                      </div>

                      <div
                        onClick={() =>
                          setForm({
                            ...form,
                            canViewVendors: !form.canViewVendors,
                          })
                        }
                        className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer border-b border-[var(--hair2)]"
                      >
                        <div
                          className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                          style={{
                            background:
                              "color-mix(in srgb, var(--warn) 14%, transparent)",
                          }}
                        >
                          <BookUser
                            className="w-[17px] h-[17px]"
                            style={{ color: "var(--warn)" }}
                          />
                        </div>
                        <div className="flex-1">
                          <div className="text-[13px] font-semibold text-[var(--text)]">
                            Харилцагч лавлах харах эрх
                          </div>
                          <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                            Харилцагч байгууллагын лавлах нээгдэнэ
                          </div>
                        </div>
                        <ToggleSwitch on={form.canViewVendors} />
                      </div>
                    </>
                  )}

                  {/* Reserve account (агуулах) */}
                  <div
                    onClick={() =>
                      setForm({
                        ...form,
                        isReserveAccount: !form.isReserveAccount,
                      })
                    }
                    className="flex items-center gap-3.5 px-4 py-3.5 cursor-pointer"
                  >
                    <div
                      className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0"
                      style={{
                        background:
                          "color-mix(in srgb, var(--violet) 14%, transparent)",
                      }}
                    >
                      <Archive
                        className="w-[17px] h-[17px]"
                        style={{ color: "var(--violet)" }}
                      />
                    </div>
                    <div className="flex-1">
                      <div className="text-[13px] font-semibold text-[var(--text)]">
                        Нөөц данс (агуулах)
                      </div>
                      <div className="text-[11.5px] text-[var(--text3)] leading-[1.4]">
                        Энэ дансанд бүртгэлтэй компьютер нөөц гэж тооцогдоно
                      </div>
                    </div>
                    <ToggleSwitch on={form.isReserveAccount} />
                  </div>
                </div>

                <div className="flex items-center gap-2.5 mt-[22px] pt-[18px] border-t border-[var(--hair2)]">
                  <Button
                    icon={<Save className="w-4 h-4" />}
                    loading={saveLoading}
                    onClick={handleSave}
                  >
                    Хадгалах
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditing(false);
                      if (user) {
                        setForm({
                          fullName: user.fullName,
                          companyId: user.companyId,
                          departmentId: user.departmentId ?? "",
                          position: user.position ?? "",
                          phoneNumber: user.phoneNumber ?? "",
                          computerNumber: user.computerNumber ?? "",
                          role: user.role,
                          isActive: user.isActive,
                          isGlobalApprover: user.isGlobalApprover ?? false,
                          showOnLoginPage: user.showOnLoginPage ?? false,
                          isReserveAccount: user.isReserveAccount ?? false,
                          canAddComputers: user.canAddComputers ?? false,
                          canViewReports: user.canViewReports ?? false,
                          canViewVendors: user.canViewVendors ?? false,
                        });
                      }
                    }}
                  >
                    Болих
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between mb-[18px]">
                  <h3 className="text-[14.5px] font-bold text-[var(--text)]">
                    Дэлгэрэнгүй мэдээлэл
                  </h3>
                  {isSuperAdmin && (
                    <Button
                      size="sm"
                      icon={<Pencil className="w-[15px] h-[15px]" />}
                      onClick={() => setEditing(true)}
                    >
                      Засах
                    </Button>
                  )}
                </div>
                <div>
                  <DetailRow label="Овог нэр" value={user.fullName} />
                  <DetailRow label="Имэйл" value={user.email} />
                  <DetailRow label="Компани" value={user.companyName} />
                  <DetailRow label="Хэлтэс" value={user.departmentName} />
                  <DetailRow label="Роль" value={USER_ROLE_LABELS[user.role]} />
                  {user.role === "Admin" && (
                    <DetailRow
                      label="Бүх компанийн урсгал"
                      value={
                        user.isGlobalApprover ? "Эрх олгосон" : "Эрх олгоогүй"
                      }
                    />
                  )}
                  {permissionEligible(user.role) && (
                    <>
                      <DetailRow
                        label="Компьютер нэмэх"
                        value={user.canAddComputers ? "Эрх олгосон" : "Эрх олгоогүй"}
                      />
                      <DetailRow
                        label="Тайлан харах, татах"
                        value={user.canViewReports ? "Эрх олгосон" : "Эрх олгоогүй"}
                      />
                      <DetailRow
                        label="Харилцагч лавлах"
                        value={user.canViewVendors ? "Эрх олгосон" : "Эрх олгоогүй"}
                      />
                    </>
                  )}
                  <DetailRow label="Албан тушаал" value={user.position} />
                  <DetailRow label="Утас" value={user.phoneNumber} />
                  <DetailRow label="Компьютер №" value={user.computerNumber} />
                  <DetailRow
                    label="Бүртгэсэн огноо"
                    value={formatDateTime(user.createdAt)}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={handleDeactivate}
        title="Хэрэглэгч идэвхгүй болгох"
        description={`"${user.fullName}" хэрэглэгчийг идэвхгүй болгох уу? Энэ хэрэглэгч системд нэвтрэх боломжгүй болно.`}
        confirmLabel="Идэвхгүй болгох"
        loading={deactivateLoading}
      />

      <ConfirmDialog
        open={hardDeleteOpen}
        onClose={() => setHardDeleteOpen(false)}
        onConfirm={handleHardDelete}
        title="Хэрэглэгч бүрмөсөн устгах"
        description={`"${user.fullName}" хэрэглэгчийг бүрмөсөн устгах уу? Энэ үйлдлийг буцаах боломжгүй!`}
        confirmLabel="Бүрмөсөн устгах"
        loading={hardDeleteLoading}
      />

      <Modal
        open={pwOpen}
        onClose={() => {
          setPwOpen(false);
          setPwNew("");
          setPwConfirm("");
        }}
        title="Нууц үг солих"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setPwOpen(false);
                setPwNew("");
                setPwConfirm("");
              }}
              disabled={pwLoading}
            >
              Болих
            </Button>
            <Button
              onClick={handleResetPassword}
              loading={pwLoading}
              disabled={!pwNew || !pwConfirm}
            >
              Хадгалах
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-[12.5px] leading-[1.5] text-[var(--text2)]">
            <span className="font-bold text-[var(--text)]">
              {user.fullName}
            </span>{" "}
            хэрэглэгчийн нууц үгийг шинээр тогтоох. Хадгалсан даруйд тухайн
            хэрэглэгчийн идэвхтэй session-ууд цуцлагдана.
          </p>
          <Input
            label="Шинэ нууц үг"
            type="password"
            placeholder="••••••••"
            value={pwNew}
            onChange={(e) => setPwNew(e.target.value)}
            helperText="Хамгийн багадаа 6 тэмдэгт"
            required
          />
          <Input
            label="Нууц үг давтах"
            type="password"
            placeholder="••••••••"
            value={pwConfirm}
            onChange={(e) => setPwConfirm(e.target.value)}
            error={
              pwConfirm && pwNew !== pwConfirm
                ? "Нууц үг тохирохгүй байна"
                : undefined
            }
            required
          />
        </div>
      </Modal>
    </RoleGuard>
  );
}

function ToggleSwitch({ on }: { on: boolean }) {
  return (
    <div
      className="relative w-10 h-[23px] rounded-full shrink-0 transition-colors"
      style={{
        background: on
          ? "linear-gradient(135deg, var(--primary), var(--primary2))"
          : "var(--surface3)",
        boxShadow: on ? "none" : "inset 0 0 0 1px var(--hair)",
      }}
    >
      <div
        className="absolute top-[3px] w-[17px] h-[17px] rounded-full bg-white shadow transition-all"
        style={{ left: on ? "20px" : "3px" }}
      />
    </div>
  );
}

function InfoRow({
  icon: Icon,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  value?: string | null;
}) {
  return (
    <div className="flex items-center gap-2.5 text-[12.5px] text-[var(--text2)] min-w-0">
      <Icon className="w-[15px] h-[15px] text-[var(--text3)] shrink-0" />
      <span className="truncate">{value || "—"}</span>
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex justify-between gap-4 py-[11px] border-b border-[var(--hair2)]">
      <span className="text-[12.5px] text-[var(--text3)]">{label}</span>
      <span className="text-[13px] font-semibold text-[var(--text)] text-right">
        {value || "—"}
      </span>
    </div>
  );
}
