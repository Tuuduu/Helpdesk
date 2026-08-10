"use client";

import { useState, useEffect, useCallback } from "react";
import { useDebounced } from "@/hooks/useDebounced";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  X,
  Building2,
  LayoutList,
  LayoutGrid,
  ListFilter,
  ChevronDown,
  ChevronRight,
  Check,
  Mail,
  Users,
  Archive,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatDate, getInitials } from "@/lib/utils";
import {
  USER_ROLE_LABELS,
  type UserRole,
} from "@/lib/constants";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  Button,
  Input,
  Select,
  Badge,
  Pagination,
  Modal,
} from "@/components/ui";
import type {
  UserResponse,
  CompanyGroupedUsers,
  CreateUserRequest,
} from "@/types/user";
import type { PagedResult } from "@/types/api";
import toast from "react-hot-toast";

const ROLE_OPTIONS = [
  { value: "", label: "Бүх роль" },
  { value: "SuperAdmin", label: "Супер админ" },
  { value: "Admin", label: "Админ" },
  { value: "ITStorekeeper", label: "МТ инженер" },
  { value: "Accountant", label: "Нягтлан бодогч" },
  { value: "HRManager", label: "Хүний нөөцийн менежер" },
  { value: "User", label: "Хэрэглэгч" },
];

const ROLE_BADGE: Record<string, "info" | "warning" | "neutral" | "success" | "danger"> = {
  SuperAdmin: "info",
  Admin: "warning",
  ITStorekeeper: "info",
  Accountant: "success",
  HRManager: "danger",
  User: "neutral",
};

/* Role ring / dot colors (design: avatar role-ring) */
const ROLE_COLOR: Record<string, string> = {
  SuperAdmin: "var(--blue)",
  Admin: "var(--warn)",
  ITStorekeeper: "var(--teal)",
  Accountant: "var(--ok)",
  HRManager: "var(--rose)",
  User: "var(--mut)",
};

const GROUP_COLORS = [
  "var(--blue)",
  "var(--violet)",
  "var(--teal)",
  "var(--ok)",
  "var(--warn)",
  "var(--rose)",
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

const SORT_CHIPS = [
  { key: "fullName", label: "Нэр" },
  { key: "email", label: "Имэйл" },
  { key: "role", label: "Роль" },
  { key: "createdAt", label: "Огноо" },
];

const CREATE_ROLE_OPTIONS = [
  { value: "User", label: "Хэрэглэгч" },
  { value: "ITStorekeeper", label: "МТ инженер" },
  { value: "Accountant", label: "Нягтлан бодогч" },
  { value: "HRManager", label: "Хүний нөөцийн менежер" },
  { value: "Admin", label: "Админ" },
  { value: "SuperAdmin", label: "Супер админ" },
];

interface CompanyOption {
  id: string;
  name: string;
}

export default function UsersPage() {
  const router = useRouter();
  const { isSuperAdmin } = useAuth();

  // View toggle
  const [viewMode, setViewMode] = useState<"list" | "grouped">("list");

  // List view state
  const [data, setData] = useState<PagedResult<UserResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortDesc, setSortDesc] = useState(true);

  // Үсэг бүрээр биш, бичихээ зогсоход л хайна
  const debouncedSearch = useDebounced(search);

  // Grouped view state
  const [grouped, setGrouped] = useState<CompanyGroupedUsers[]>([]);
  const [groupedLoading, setGroupedLoading] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    fullName: "",
    companyId: "",
    departmentId: "",
    position: "",
    phoneNumber: "",
    computerNumber: "",
    role: "User" as UserRole,
    isReserveAccount: false,
  });
  const [createDepartments, setCreateDepartments] = useState<
    { id: string; name: string }[]
  >([]);

  // Fetch list
  const fetchList = useCallback(async () => {
    setLoading(true);
    const params: Record<string, string | number | boolean> = {
      page,
      pageSize: 20,
      sortBy,
      sortDescending: sortDesc,
    };
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (roleFilter) params.role = roleFilter;

    const res = await api.get<PagedResult<UserResponse>>("/users", params);
    if (res.success && res.data) setData(res.data);
    setLoading(false);
  }, [page, sortBy, sortDesc, debouncedSearch, roleFilter]);

  // Fetch grouped
  const fetchGrouped = useCallback(async () => {
    setGroupedLoading(true);
    const res = await api.get<CompanyGroupedUsers[]>("/users/grouped");
    if (res.success && res.data) setGrouped(res.data);
    setGroupedLoading(false);
  }, []);

  useEffect(() => {
    if (viewMode === "list") fetchList();
    else fetchGrouped();
  }, [viewMode, fetchList, fetchGrouped]);

  // Санамж: хуудсын reset-ийг шүүлтүүрийн handler дотор хийнэ (нэмэлт хүсэлтгүй)

  const handleSort = (key: string) => {
    if (sortBy === key) setSortDesc(!sortDesc);
    else { setSortBy(key); setSortDesc(true); }
  };

  // Load companies for create modal
  const openCreateModal = async () => {
    setCreateOpen(true);
    if (companies.length === 0) {
      const res = await api.get<CompanyOption[]>("/companies");
      if (res.success && res.data) setCompanies(res.data);
    }
  };

  // Load departments once — global list, no company filter
  useEffect(() => {
    api
      .get<{ id: string; name: string }[]>("/departments")
      .then((res) => {
        if (res.success && res.data) setCreateDepartments(res.data);
      });
  }, []);

  const handleCreate = async () => {
    setCreateLoading(true);
    const body: CreateUserRequest = {
      email: newUser.email,
      password: newUser.password,
      fullName: newUser.fullName,
      companyId: newUser.companyId,
      role: newUser.role,
      departmentId: newUser.departmentId || undefined,
      position: newUser.position || undefined,
      phoneNumber: newUser.phoneNumber || undefined,
      computerNumber: newUser.computerNumber || undefined,
      isReserveAccount: newUser.isReserveAccount,
    };
    const res = await api.post<UserResponse>("/users", body);
    if (res.success && res.data) {
      toast.success("Хэрэглэгч амжилттай үүсгэлээ");
      setCreateOpen(false);
      setNewUser({
        email: "", password: "", fullName: "", companyId: "",
        departmentId: "",
        position: "", phoneNumber: "", computerNumber: "", role: "User",
        isReserveAccount: false,
      });
      if (viewMode === "list") fetchList();
      else fetchGrouped();
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setCreateLoading(false);
  };

  const roleCurrent = ROLE_OPTIONS.find((o) => o.value === roleFilter);

  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        {/* Toolbar */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          {/* Search */}
          <div className="flex items-center gap-2 px-[13px] h-10 flex-1 min-w-[240px] max-w-[380px] rounded-xl border border-[var(--hair)] bg-[var(--surface2)]">
            <Search className="w-4 h-4 shrink-0 text-[var(--text3)]" />
            <input
              placeholder="Нэр, имэйл, компаниар хайх..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13px] text-[var(--text)] placeholder:text-[var(--text3)]"
            />
          </div>

          {/* Role filter dropdown */}
          <div className="relative">
            <button
              onClick={() => setRoleMenuOpen((v) => !v)}
              className="flex items-center gap-2 h-10 min-w-[170px] px-[13px] rounded-xl border border-[var(--hair)] bg-[var(--surface2)] text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface3)]"
            >
              <ListFilter className="w-[15px] h-[15px] shrink-0 text-[var(--text3)]" />
              {roleFilter && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: ROLE_COLOR[roleFilter] }}
                />
              )}
              <span className="flex-1 text-left">
                {roleCurrent?.label ?? "Бүх роль"}
              </span>
              <ChevronDown
                className={`w-[15px] h-[15px] text-[var(--text3)] transition-transform ${roleMenuOpen ? "rotate-180" : ""}`}
              />
            </button>
            {roleMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setRoleMenuOpen(false)}
                />
                <div className="absolute top-[46px] left-0 z-20 w-full min-w-[190px] p-1.5 rounded-[14px] glass-elevated flex flex-col gap-0.5">
                  {ROLE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      onClick={() => {
                        setRoleFilter(o.value);
                        setPage(1);
                        setRoleMenuOpen(false);
                      }}
                      className={`flex items-center gap-2 w-full px-2.5 py-2 rounded-[10px] text-[12.5px] text-left transition-colors hover:bg-[var(--surface2)] ${
                        roleFilter === o.value
                          ? "font-bold text-[var(--text)]"
                          : "font-medium text-[var(--text2)]"
                      }`}
                    >
                      {o.value && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: ROLE_COLOR[o.value] }}
                        />
                      )}
                      <span className="flex-1">{o.label}</span>
                      {roleFilter === o.value && (
                        <Check className="w-4 h-4 text-[var(--primary2)]" />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {(search || roleFilter) && (
            <button
              onClick={() => { setSearch(""); setRoleFilter(""); setPage(1); }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-[var(--hair)] bg-[var(--surface2)] text-[12.5px] font-semibold text-[var(--text2)] transition-colors hover:bg-[var(--surface3)] hover:text-[var(--text)]"
            >
              <X className="w-3.5 h-3.5" /> Цэвэрлэх
            </button>
          )}

          <div className="flex-1" />

          {/* View toggle */}
          <div className="flex border border-[var(--hair)] rounded-[11px] overflow-hidden">
            <button
              onClick={() => setViewMode("list")}
              className={`w-9 h-10 flex items-center justify-center transition-colors ${
                viewMode === "list"
                  ? "bg-[var(--surface3)] text-[var(--primary2)]"
                  : "bg-transparent text-[var(--text3)] hover:text-[var(--text2)]"
              }`}
            >
              <LayoutList className="w-[17px] h-[17px]" />
            </button>
            <button
              onClick={() => setViewMode("grouped")}
              className={`w-9 h-10 flex items-center justify-center transition-colors ${
                viewMode === "grouped"
                  ? "bg-[var(--surface3)] text-[var(--primary2)]"
                  : "bg-transparent text-[var(--text3)] hover:text-[var(--text2)]"
              }`}
            >
              <LayoutGrid className="w-[17px] h-[17px]" />
            </button>
          </div>

          {isSuperAdmin && (
            <Button
              className="h-10 rounded-xl"
              icon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Хэрэглэгч нэмэх
            </Button>
          )}
        </div>

        {viewMode === "list" ? (
          <>
            {/* Sort bar */}
            <div className="flex items-center gap-2.5 mb-3.5 flex-wrap">
              <span className="text-[12px] font-semibold text-[var(--text3)]">
                Эрэмбэлэх:
              </span>
              <div className="flex gap-[7px] flex-wrap">
                {SORT_CHIPS.map((c) => {
                  const active = sortBy === c.key;
                  return (
                    <button
                      key={c.key}
                      onClick={() => handleSort(c.key)}
                      className={`inline-flex items-center gap-1 h-[30px] px-3 rounded-full border text-[12px] font-semibold transition-colors ${
                        active
                          ? ""
                          : "border-[var(--hair)] bg-[var(--surface2)] text-[var(--text2)] hover:bg-[var(--surface3)]"
                      }`}
                      style={
                        active
                          ? {
                              background:
                                "color-mix(in srgb, var(--primary) 13%, transparent)",
                              borderColor:
                                "color-mix(in srgb, var(--primary) 30%, transparent)",
                              color: "var(--primary2)",
                            }
                          : undefined
                      }
                    >
                      {c.label}
                      {active && <span>{sortDesc ? "↓" : "↑"}</span>}
                    </button>
                  );
                })}
              </div>
              <div className="flex-1" />
              <span className="text-[12px] text-[var(--text3)]">
                Нийт{" "}
                <b className="text-[var(--text2)]">{data?.totalCount ?? 0}</b>{" "}
                хэрэглэгч
              </span>
            </div>

            {/* User cards */}
            <div className="flex flex-col gap-2.5">
              {loading ? (
                <div className="glass p-[50px] text-center text-[13px] text-[var(--text3)]">
                  Ачаалж байна...
                </div>
              ) : (data?.items ?? []).length === 0 ? (
                <div className="glass p-[50px] text-center text-[13px] text-[var(--text3)]">
                  Хэрэглэгч олдсонгүй
                </div>
              ) : (
                (data?.items ?? []).map((u) => (
                  <div
                    key={u.id}
                    onClick={() => router.push(`/users/${u.id}`)}
                    className="glass glass-hover flex items-center gap-4 px-[18px] py-3.5 cursor-pointer hover:border-[var(--ring)]"
                  >
                    {/* Avatar with role ring + status dot */}
                    <div
                      className="relative w-[46px] h-[46px] rounded-full p-[2px] shrink-0"
                      style={{
                        border: `2px solid ${ROLE_COLOR[u.role] ?? "var(--mut)"}`,
                      }}
                    >
                      <div
                        className="w-full h-full rounded-full text-white font-bold text-[15px] flex items-center justify-center"
                        style={{ background: avatarBg(u.fullName) }}
                      >
                        {getInitials(u.fullName)}
                      </div>
                      <span
                        className="absolute right-[1px] bottom-[1px] w-[13px] h-[13px] rounded-full border-[2.5px] border-[var(--surface)]"
                        style={{
                          background: u.isActive ? "var(--ok)" : "var(--rose)",
                        }}
                      />
                    </div>
                    {/* Name + position */}
                    <div className="w-[200px] shrink-0 min-w-0">
                      <p className="text-[14.5px] font-bold text-[var(--text)] truncate">
                        {u.fullName}
                      </p>
                      <p className="text-[12px] text-[var(--text3)] truncate">
                        {u.position || "—"}
                      </p>
                    </div>
                    {/* Contact */}
                    <div className="flex-1 min-w-0 hidden sm:flex flex-col gap-1">
                      <div className="flex items-center gap-[7px] text-[12.5px] text-[var(--text2)] min-w-0">
                        <Mail className="w-3.5 h-3.5 shrink-0 text-[var(--text3)]" />
                        <span className="truncate">{u.email}</span>
                      </div>
                      <div className="flex items-center gap-[7px] text-[12px] text-[var(--text3)] min-w-0">
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {u.companyName}
                          {u.departmentName ? ` · ${u.departmentName}` : ""}
                        </span>
                      </div>
                    </div>
                    {/* Role + status */}
                    <div className="hidden md:flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        {u.isReserveAccount && (
                          <Badge variant="info" size="sm">
                            Нөөц
                          </Badge>
                        )}
                        <Badge variant={ROLE_BADGE[u.role] || "neutral"} size="sm">
                          {USER_ROLE_LABELS[u.role]}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-[5px] text-[11px] text-[var(--text3)]">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            background: u.isActive ? "var(--ok)" : "var(--rose)",
                          }}
                        />
                        {u.isActive ? "Идэвхтэй" : "Идэвхгүй"}
                      </div>
                    </div>
                    {/* Date + chevron */}
                    <div className="hidden lg:flex items-center gap-3 shrink-0 w-[140px] justify-end">
                      <span className="text-[11.5px] text-[var(--text3)] whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </span>
                      <ChevronRight className="w-[18px] h-[18px] text-[var(--text3)]" />
                    </div>
                  </div>
                ))
              )}
            </div>

            {data && data.totalPages > 1 && (
              <div className="mt-4">
                <Pagination
                  page={data.page}
                  pageSize={data.pageSize}
                  totalCount={data.totalCount}
                  totalPages={data.totalPages}
                  onPageChange={setPage}
                />
              </div>
            )}
          </>
        ) : (
          /* Grouped by company view */
          <div className="flex flex-col gap-4">
            {groupedLoading ? (
              <div className="glass p-[50px] text-center text-[13px] text-[var(--text3)]">
                Ачаалж байна...
              </div>
            ) : grouped.length === 0 ? (
              <div className="glass p-[50px] text-center text-[13px] text-[var(--text3)]">
                Компани олдсонгүй
              </div>
            ) : (
              grouped.map((group, gi) => {
                const color = GROUP_COLORS[gi % GROUP_COLORS.length];
                const adminCount = group.users.filter(
                  (u) => u.role === "Admin" || u.role === "SuperAdmin"
                ).length;
                const activeCount = group.users.filter((u) => u.isActive).length;
                return (
                  <div
                    key={group.companyId}
                    className="glass relative overflow-hidden p-5"
                  >
                    <div
                      className="absolute top-0 left-0 right-0 h-[3px]"
                      style={{
                        background: `linear-gradient(90deg, ${color}, transparent 70%)`,
                      }}
                    />
                    {/* Company header */}
                    <div className="flex items-center gap-[13px] mb-[18px]">
                      <div
                        className="w-[46px] h-[46px] rounded-[14px] flex items-center justify-center text-[18px] font-extrabold shrink-0"
                        style={{
                          background: `color-mix(in srgb, ${color} 13%, transparent)`,
                          color,
                        }}
                      >
                        {group.companyName.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[16px] font-bold tracking-[-0.2px] text-[var(--text)]">
                          {group.companyName}
                        </h3>
                        <div className="flex items-center gap-3.5 mt-[3px] flex-wrap">
                          <span className="text-[11.5px] text-[var(--text3)] inline-flex items-center gap-[5px]">
                            <Users className="w-[13px] h-[13px]" />
                            {group.users.length} ажилтан
                          </span>
                          <span className="text-[11.5px] text-[var(--text3)] inline-flex items-center gap-[5px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--violet)]" />
                            {adminCount} админ
                          </span>
                          <span className="text-[11.5px] text-[var(--text3)] inline-flex items-center gap-[5px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)]" />
                            {activeCount} идэвхтэй
                          </span>
                        </div>
                      </div>
                      <span
                        className="text-[18px] font-extrabold tracking-[-0.5px]"
                        style={{ color }}
                      >
                        {group.users.length}
                      </span>
                    </div>
                    {/* Users grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[11px]">
                      {group.users.map((u) => (
                        <div
                          key={u.id}
                          onClick={() => router.push(`/users/${u.id}`)}
                          className="flex items-center gap-3 p-3 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] cursor-pointer transition-all duration-200 hover:bg-[var(--surface3)] hover:-translate-y-0.5 hover:shadow-[var(--shadow)]"
                        >
                          <div
                            className="relative w-10 h-10 rounded-full p-[2px] shrink-0"
                            style={{
                              border: `2px solid ${ROLE_COLOR[u.role] ?? "var(--mut)"}`,
                            }}
                          >
                            <div
                              className="w-full h-full rounded-full text-white font-bold text-[13.5px] flex items-center justify-center"
                              style={{ background: avatarBg(u.fullName) }}
                            >
                              {getInitials(u.fullName)}
                            </div>
                            <span
                              className="absolute right-0 bottom-0 w-3 h-3 rounded-full border-[2.5px] border-[var(--surface2)]"
                              style={{
                                background: u.isActive
                                  ? "var(--ok)"
                                  : "var(--rose)",
                              }}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--text)] truncate">
                              {u.fullName}
                            </p>
                            <p className="text-[11px] text-[var(--text3)] truncate mb-[5px]">
                              {u.position || u.email}
                            </p>
                            <Badge
                              variant={ROLE_BADGE[u.role] || "neutral"}
                              size="sm"
                            >
                              {USER_ROLE_LABELS[u.role]}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Create user modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Хэрэглэгч нэмэх"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Болих
            </Button>
            <Button loading={createLoading} onClick={handleCreate}>
              Үүсгэх
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Имэйл"
              type="email"
              placeholder="name@company.mn"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              required
            />
            <Input
              label="Нууц үг"
              type="password"
              placeholder="••••••••"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              required
            />
          </div>
          <Input
            label="Овог нэр"
            placeholder="Овог нэр"
            value={newUser.fullName}
            onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {companies.length > 0 && (
              <Select
                label="Компани"
                options={companies.map((c) => ({ value: c.id, label: c.name }))}
                value={newUser.companyId}
                onChange={(e) =>
                  setNewUser({ ...newUser, companyId: e.target.value })
                }
                placeholder="Компани сонгох"
                required
              />
            )}
            <Select
              label="Роль"
              options={CREATE_ROLE_OPTIONS}
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Хэлтэс"
              options={[
                { value: "", label: "Сонгох..." },
                ...createDepartments.map((d) => ({ value: d.id, label: d.name })),
              ]}
              value={newUser.departmentId}
              onChange={(e) => setNewUser({ ...newUser, departmentId: e.target.value })}
            />
            <Input
              label="Албан тушаал"
              placeholder="Албан тушаал"
              value={newUser.position}
              onChange={(e) => setNewUser({ ...newUser, position: e.target.value })}
            />
            <Input
              label="Утас"
              placeholder="9911-XXXX"
              value={newUser.phoneNumber}
              onChange={(e) => setNewUser({ ...newUser, phoneNumber: e.target.value })}
            />
            <Input
              label="Компьютер №"
              placeholder="PC-XXXX"
              value={newUser.computerNumber}
              onChange={(e) => setNewUser({ ...newUser, computerNumber: e.target.value })}
            />
          </div>

          {/* Reserve account toggle */}
          <div
            onClick={() =>
              setNewUser({
                ...newUser,
                isReserveAccount: !newUser.isReserveAccount,
              })
            }
            className="flex items-center gap-3 p-3 rounded-xl border border-[var(--hair)] bg-[var(--surface2)] cursor-pointer"
          >
            <div
              className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
              style={{
                background: "color-mix(in srgb, var(--violet) 14%, transparent)",
              }}
            >
              <Archive className="w-4 h-4" style={{ color: "var(--violet)" }} />
            </div>
            <div className="flex-1">
              <div className="text-[13px] font-semibold text-[var(--text)]">
                Нөөц данс (агуулах)
              </div>
              <div className="text-[11.5px] text-[var(--text3)]">
                Энэ дансанд бүртгэлтэй компьютер нөөц гэж тооцогдоно
              </div>
            </div>
            <div
              className="relative w-10 h-[23px] rounded-full shrink-0 transition-colors"
              style={{
                background: newUser.isReserveAccount
                  ? "linear-gradient(135deg, var(--primary), var(--primary2))"
                  : "var(--surface3)",
                boxShadow: newUser.isReserveAccount
                  ? "none"
                  : "inset 0 0 0 1px var(--hair)",
              }}
            >
              <div
                className="absolute top-[3px] w-[17px] h-[17px] rounded-full bg-white shadow transition-all"
                style={{ left: newUser.isReserveAccount ? "20px" : "3px" }}
              />
            </div>
          </div>
        </div>
      </Modal>
    </RoleGuard>
  );
}
