"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Plus, Pencil, Trash2, Building2, Phone, Palette, Sun, Moon, Monitor, Users as UsersIcon, ArrowLeftRight, BookUser, Bell,
} from "lucide-react";
import { DepartmentsTab } from "@/components/settings/DepartmentsTab";
import { TransferWorkflowTab } from "@/components/settings/TransferWorkflowTab";
import { VendorTypesTab } from "@/components/settings/VendorTypesTab";
import { NotificationsTab } from "@/components/settings/NotificationsTab";
import { api } from "@/lib/api";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  GlassPanel, Button, Input, Textarea, Modal, ConfirmDialog, Select,
  Badge, Spinner, Table, type Column,
} from "@/components/ui";
import { TICKET_PRIORITY_LABELS, type TicketPriority } from "@/lib/constants";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { useTheme, ACCENT_OPTIONS } from "@/context/ThemeContext";
import { useBranding } from "@/context/BrandingContext";

const PRIORITY_OPTIONS = Object.entries(TICKET_PRIORITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

/** Дизайн: зэрэглэл бүрийн color-mix pill (Badge variant) */
const PRIORITY_VARIANT: Record<TicketPriority, "neutral" | "info" | "warning" | "danger"> = {
  Low: "neutral",
  Medium: "info",
  High: "warning",
  Urgent: "danger",
};

// ── Types ──────────────────────────────────────────────────────────

interface CallTypeConfig {
  id: string;
  code: string;
  label: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  defaultPriority: string;
}

interface Company {
  id: string;
  name: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  isActive: boolean;
  ticketCount: number;
  userCount: number;
  createdAt: string;
}

type Tab = "companies" | "departments" | "transferWorkflow" | "callTypes" | "vendorTypes" | "notifications" | "branding" | "appearance";

// ── Main page ──────────────────────────────────────────────────────

export default function SettingsPage() {
  const { isSuperAdmin, canViewVendors } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("companies");

  const allTabs: { id: Tab; label: string; icon: React.ReactNode; superAdminOnly?: boolean; hidden?: boolean }[] = [
    { id: "companies" as Tab,   label: "Компаниуд",      icon: <Building2 className="w-4 h-4" /> },
    { id: "departments" as Tab, label: "Хэлтэс",          icon: <UsersIcon className="w-4 h-4" /> },
    { id: "transferWorkflow" as Tab, label: "Шилжүүлгийн урсгал", icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: "callTypes" as Tab,   label: "Дуудлагын төрөл", icon: <Phone className="w-4 h-4" /> },
    // Харилцагч лавлах харах эрхгүй бол төрлийн tab нь ч 403 өгөх тул нууна
    { id: "vendorTypes" as Tab, label: "Харилцагч төрөл", icon: <BookUser className="w-4 h-4" />, hidden: !canViewVendors },
    // Teams групп чат / имэйл мэдэгдлийн тохиргоо (хаашаа, юуг илгээх)
    { id: "notifications" as Tab, label: "Мэдэгдэл",      icon: <Bell className="w-4 h-4" />, superAdminOnly: true },
    { id: "appearance" as Tab,  label: "Харагдах байдал", icon: <Palette className="w-4 h-4" /> },
    { id: "branding" as Tab,    label: "Брэнд",           icon: <Monitor className="w-4 h-4" />, superAdminOnly: true },
  ];
  const tabs = allTabs.filter(t => (!t.superAdminOnly || isSuperAdmin) && !t.hidden);

  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        {/* Tab pills (дизайн) */}
        <div className="flex gap-1 p-1 mb-5 rounded-[14px] bg-[var(--surface2)] border border-[var(--hair)] w-fit flex-wrap">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-[12.5px] font-semibold transition-all ${
                activeTab === tab.id
                  ? "btn-primary-grad"
                  : "text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--surface3)]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "companies"  && <CompaniesTab />}
        {activeTab === "departments" && <DepartmentsTab />}
        {activeTab === "transferWorkflow" && <TransferWorkflowTab />}
        {activeTab === "callTypes"  && <CallTypesTab />}
        {activeTab === "vendorTypes" && <VendorTypesTab />}
        {activeTab === "notifications" && isSuperAdmin && <NotificationsTab />}
        {activeTab === "appearance" && <AppearanceTab />}
        {activeTab === "branding"   && isSuperAdmin && <BrandingTab />}
      </div>
    </RoleGuard>
  );
}

// ── Companies tab ──────────────────────────────────────────────────

function CompaniesTab() {
  const { role } = useAuth();
  const isSuperAdmin = role === "SuperAdmin";

  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: "", description: "", phone: "", email: "", address: "", isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.get<Company[]>("/companies/manage");
    if (res.success && res.data) setCompanies(res.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", description: "", phone: "", email: "", address: "", isActive: true });
    setModalOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name,
      description: c.description ?? "",
      phone: c.phone ?? "",
      email: c.email ?? "",
      address: c.address ?? "",
      isActive: c.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Нэр оруулна уу"); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        isActive: form.isActive,
      };

      let res;
      if (editing) {
        res = await api.put<Company>(`/companies/${editing.id}`, payload);
      } else {
        res = await api.post<Company>("/companies", payload);
      }

      if (res.success) {
        toast.success(editing ? "Амжилттай шинэчлэгдлээ" : "Компани нэмэгдлээ");
        setModalOpen(false);
        load();
      } else {
        toast.error(res.message ?? "Алдаа гарлаа");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/companies/${deleteTarget.id}`);
      if (res.success) {
        toast.success("Компани устгагдлаа");
        setDeleteTarget(null);
        load();
      } else {
        toast.error(res.message ?? "Устгах боломжгүй");
      }
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<Company>[] = [
    {
      key: "name",
      header: "Нэр",
      render: (c) => (
        <div className="min-w-0">
          <p className="font-semibold text-[13px] text-[var(--text)]">{c.name}</p>
          {c.description && (
            <p className="text-[11px] text-[var(--text3)] mt-0.5 line-clamp-1">{c.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "phone",
      header: "Холбоо барих",
      render: (c) => (
        <div className="text-[11.5px] text-[var(--text2)] space-y-0.5">
          {c.phone && <p>{c.phone}</p>}
          {c.email && <p className="text-[var(--text3)]">{c.email}</p>}
          {!c.phone && !c.email && <span className="text-[var(--text3)]">—</span>}
        </div>
      ),
    },
    {
      key: "address",
      header: "Хаяг",
      render: (c) => (
        <span className="text-[11.5px] text-[var(--text3)]">{c.address || "—"}</span>
      ),
    },
    {
      key: "ticketCount",
      header: "Тикет",
      align: "right" as const,
      render: (c) => <span className="text-[13px] font-bold text-[var(--text2)]">{c.ticketCount}</span>,
    },
    {
      key: "userCount",
      header: "Хэрэглэгч",
      align: "right" as const,
      render: (c) => <span className="text-[13px] font-bold text-[var(--text2)]">{c.userCount}</span>,
    },
    {
      key: "isActive",
      header: "Төлөв",
      render: (c) => (
        <Badge variant={c.isActive ? "success" : "neutral"} size="sm">
          {c.isActive ? "Идэвхтэй" : "Идэвхгүй"}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "",
      align: "right" as const,
      render: (c) => (
        <div className="flex items-center justify-end gap-0.5">
          {isSuperAdmin && (
            <>
              <button onClick={() => openEdit(c)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[var(--surface2)] hover:text-[var(--primary2)] transition-colors"
                title="Засах">
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setDeleteTarget(c)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[color-mix(in_srgb,var(--rose)_12%,transparent)] hover:text-[var(--rose)] transition-colors"
                title="Устгах">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <p className="text-[12.5px] text-[var(--text3)]">Нийт {companies.length} компани</p>
        {isSuperAdmin && (
          <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
            Компани нэмэх
          </Button>
        )}
      </div>

      {loading ? (
        <div className="glass flex justify-center py-16"><Spinner size="lg" /></div>
      ) : (
        <Table
          columns={columns}
          data={companies}
          rowKey={(c) => c.id}
          emptyMessage="Компани байхгүй байна"
        />
      )}

      {/* Create/Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Компани засах" : "Компани нэмэх"}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>Болих</Button>
            <Button onClick={handleSave} loading={saving}>Хадгалах</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Нэр *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Компанийн нэр"
          />
          <Textarea
            label="Тайлбар"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Товч тайлбар"
            rows={2}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Утас"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+976 xxxxxxxx"
            />
            <Input
              label="Имэйл"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="info@company.mn"
            />
          </div>
          <Input
            label="Хаяг"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Хот, дүүрэг, байр..."
          />
          {editing && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="w-4 h-4 rounded accent-[var(--primary)]"
              />
              <span className="text-sm text-[var(--text2)]">Идэвхтэй</span>
            </label>
          )}
        </div>
      </Modal>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Компани устгах"
        description={`"${deleteTarget?.name}" компанийг устгах уу? Тикет эсвэл хэрэглэгчтэй бол устгах боломжгүй.`}
      />
    </>
  );
}

// ── CallTypes tab ──────────────────────────────────────────────────

function CallTypesTab() {
  const { role } = useAuth();
  const isSuperAdmin = role === "SuperAdmin";

  const [callTypes, setCallTypes] = useState<CallTypeConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CallTypeConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CallTypeConfig | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    code: "", label: "", description: "", isActive: true, sortOrder: 0, defaultPriority: "Medium",
  });

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.get<CallTypeConfig[]>("/settings/call-types");
    if (res.success && res.data) setCallTypes(res.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: "", label: "", description: "", isActive: true, sortOrder: callTypes.length, defaultPriority: "Medium" });
    setModalOpen(true);
  };

  const openEdit = (ct: CallTypeConfig) => {
    setEditing(ct);
    setForm({
      code: ct.code,
      label: ct.label,
      description: ct.description ?? "",
      isActive: ct.isActive,
      sortOrder: ct.sortOrder,
      defaultPriority: ct.defaultPriority ?? "Medium",
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.label.trim()) { toast.error("Нэр оруулна уу"); return; }
    if (!editing && !form.code.trim()) { toast.error("Код оруулна уу"); return; }
    setSaving(true);
    try {
      let res;
      if (editing) {
        res = await api.put<CallTypeConfig>(`/settings/call-types/${editing.id}`, {
          label: form.label.trim(),
          description: form.description.trim() || null,
          isActive: form.isActive,
          sortOrder: form.sortOrder,
          defaultPriority: form.defaultPriority,
        });
      } else {
        res = await api.post<CallTypeConfig>("/settings/call-types", {
          code: form.code.trim(),
          label: form.label.trim(),
          description: form.description.trim() || null,
          sortOrder: form.sortOrder,
          defaultPriority: form.defaultPriority,
        });
      }

      if (res.success) {
        toast.success(editing ? "Амжилттай шинэчлэгдлээ" : "Дуудлагын төрөл нэмэгдлээ");
        setModalOpen(false);
        load();
      } else {
        toast.error(res.message ?? "Алдаа гарлаа");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/settings/call-types/${deleteTarget.id}`);
      if (res.success) {
        toast.success("Устгагдлаа");
        setDeleteTarget(null);
        load();
      } else {
        toast.error(res.message ?? "Устгах боломжгүй");
      }
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<CallTypeConfig>[] = [
    {
      key: "sortOrder",
      header: "#",
      width: "w-12",
      render: (ct) => <span className="text-xs text-[var(--text3)] font-mono">{ct.sortOrder}</span>,
    },
    {
      key: "label",
      header: "Нэр",
      render: (ct) => (
        <div className="min-w-0">
          <p className="font-semibold text-[13px] text-[var(--text)]">{ct.label}</p>
          {ct.description && (
            <p className="text-[11px] text-[var(--text3)] mt-0.5">{ct.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "code",
      header: "Код",
      render: (ct) => (
        <span className="font-mono text-[11px] font-semibold bg-[var(--surface2)] text-[var(--text2)] px-2 py-0.5 rounded-[7px]">
          {ct.code}
        </span>
      ),
    },
    {
      key: "defaultPriority",
      header: "Анхдагч зэрэглэл",
      render: (ct) => (
        <Badge variant={PRIORITY_VARIANT[ct.defaultPriority as TicketPriority] ?? "neutral"} size="sm">
          {TICKET_PRIORITY_LABELS[ct.defaultPriority as TicketPriority] ?? ct.defaultPriority}
        </Badge>
      ),
    },
    {
      key: "isActive",
      header: "Төлөв",
      render: (ct) => (
        <Badge variant={ct.isActive ? "success" : "neutral"} size="sm">
          {ct.isActive ? "Идэвхтэй" : "Идэвхгүй"}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "",
      align: "right" as const,
      render: (ct) => (
        <div className="flex items-center justify-end gap-0.5">
          {isSuperAdmin && (
            <>
              <button onClick={() => openEdit(ct)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[var(--surface2)] hover:text-[var(--primary2)] transition-colors"
                title="Засах">
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setDeleteTarget(ct)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[color-mix(in_srgb,var(--rose)_12%,transparent)] hover:text-[var(--rose)] transition-colors"
                title="Устгах">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <p className="text-[12.5px] text-[var(--text3)]">Нийт {callTypes.length} төрөл</p>
        {isSuperAdmin && (
          <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
            Дуудлагын төрөл нэмэх
          </Button>
        )}
      </div>

      {loading ? (
        <div className="glass flex justify-center py-16"><Spinner size="lg" /></div>
      ) : (
        <Table
          columns={columns}
          data={callTypes}
          rowKey={(ct) => ct.id}
          emptyMessage="Дуудлагын төрөл байхгүй"
        />
      )}

      {/* Create/Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Дуудлагын төрөл засах" : "Дуудлагын төрөл нэмэх"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>Болих</Button>
            <Button onClick={handleSave} loading={saving}>Хадгалах</Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editing && (
            <div>
              <Input
                label="Код *"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\s/g, "") })}
                placeholder="жнь: OnSite"
              />
              <p className="text-[11px] text-[var(--text3)] mt-1">
                Тикетэд хадгалагдах дотоод код. Үүсгэсний дараа өөрчлөх боломжгүй.
              </p>
            </div>
          )}
          <Input
            label="Нэр *"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder="жнь: Газар дээр"
          />
          <Input
            label="Тайлбар"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Товч тайлбар (заавал биш)"
          />
          <Select
            label="Анхдагч зэрэглэл *"
            options={PRIORITY_OPTIONS}
            value={form.defaultPriority}
            onChange={(e) => setForm({ ...form, defaultPriority: e.target.value })}
          />
          <Input
            label="Дараалал"
            type="number"
            value={form.sortOrder.toString()}
            onChange={(e) => setForm({ ...form, sortOrder: parseInt(e.target.value) || 0 })}
          />
          {editing && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="w-4 h-4 rounded accent-[var(--primary)]"
              />
              <span className="text-sm text-[var(--text2)]">Идэвхтэй</span>
            </label>
          )}
        </div>
      </Modal>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Дуудлагын төрөл устгах"
        description={`"${deleteTarget?.label}" төрлийг устгах уу? Тикетэд ашиглагдсан бол устгах боломжгүй.`}
      />
    </>
  );
}

// ── Appearance tab (all roles) ──────────────────────────────────────

function AppearanceTab() {
  const { theme, setTheme, accent, setAccent } = useTheme();

  const options = [
    {
      id: "light" as const,
      label: "Цайвар",
      description: "Цагаан дэвсгэр, тод",
      icon: <Sun className="w-6 h-6" style={{ color: "#f5b301" }} />,
    },
    {
      id: "dark" as const,
      label: "Харанхуй",
      description: "Нүдэнд тааламжтай",
      icon: <Moon className="w-6 h-6" style={{ color: "#8b87ff" }} />,
    },
  ];

  return (
    <GlassPanel className="max-w-[520px]">
      <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-1">Харагдах байдал</h3>
      <p className="text-xs text-[var(--text2)] mb-[18px]">Системийн дэвсгэр өнгийг сонгоно уу</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-[13px]">
        {options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => setTheme(opt.id)}
            className="flex items-center gap-3.5 p-4 rounded-[14px] transition-all text-left"
            style={{
              border: theme === opt.id
                ? "1.5px solid var(--primary2)"
                : "1px solid var(--hair)",
              background: theme === opt.id
                ? "color-mix(in srgb, var(--primary2) 8%, transparent)"
                : "var(--surface2)",
            }}
          >
            {opt.icon}
            <div className="flex-1">
              <p className="text-[13.5px] font-bold text-[var(--text)]">{opt.label}</p>
              <p className="text-[11px] text-[var(--text3)] mt-0.5">{opt.description}</p>
            </div>
            {theme === opt.id && (
              <div className="w-2 h-2 rounded-full" style={{ background: "var(--primary2)" }} />
            )}
          </button>
        ))}
      </div>

      {/* Accent өнгө (дизайн: data-accent) */}
      <h3 className="text-[14.5px] font-bold text-[var(--text)] mt-7 mb-1">Гол өнгө</h3>
      <p className="text-xs text-[var(--text2)] mb-[18px]">Товч, идэвхтэй элементүүдийн өнгө</p>

      <div className="flex gap-[13px]">
        {ACCENT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setAccent(opt.value)}
            className="flex items-center gap-2.5 px-4 py-3 rounded-[14px] transition-all"
            style={{
              border: accent === opt.value
                ? "1.5px solid var(--primary2)"
                : "1px solid var(--hair)",
              background: accent === opt.value
                ? "color-mix(in srgb, var(--primary2) 8%, transparent)"
                : "var(--surface2)",
            }}
          >
            <span
              className="w-5 h-5 rounded-full shrink-0"
              style={{ background: opt.color, boxShadow: "inset 0 0 0 2px rgba(255,255,255,.35)" }}
            />
            <span className="text-[13px] font-semibold text-[var(--text)]">{opt.label}</span>
          </button>
        ))}
      </div>
    </GlassPanel>
  );
}

// ── Branding tab (SuperAdmin only) ─────────────────────────────────

function BrandingTab() {
  const {
    companyName, companySubtitle, logoText,
    contactPhone, contactEmail, contactAddress, refresh,
  } = useBranding();
  const [form, setForm] = useState({
    companyName: "",
    companySubtitle: "",
    logoText: "",
    contactPhone: "",
    contactEmail: "",
    contactAddress: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      companyName, companySubtitle, logoText,
      contactPhone: contactPhone ?? "",
      contactEmail: contactEmail ?? "",
      contactAddress: contactAddress ?? "",
    });
  }, [companyName, companySubtitle, logoText, contactPhone, contactEmail, contactAddress]);

  const handleSave = async () => {
    if (!form.companyName.trim()) { toast.error("Компанийн нэр оруулна уу"); return; }
    if (!form.logoText.trim())    { toast.error("Лого текст оруулна уу"); return; }

    setSaving(true);
    const res = await api.put("/settings/branding", {
      companyName: form.companyName.trim(),
      companySubtitle: form.companySubtitle.trim(),
      logoText: form.logoText.trim().slice(0, 3),
      contactPhone: form.contactPhone.trim(),
      contactEmail: form.contactEmail.trim(),
      contactAddress: form.contactAddress.trim(),
    });
    if (res.success) {
      await refresh();
      toast.success("Брэнд мэдээлэл хадгалагдлаа");
    } else {
      toast.error(res.message ?? "Алдаа гарлаа");
    }
    setSaving(false);
  };

  return (
    <GlassPanel className="max-w-[440px]">
      <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-1">Брэнд тохиргоо</h3>
      <p className="text-xs text-[var(--text2)] mb-4">
        Sidebar дахь лого болон компанийн нэрийг тохируулна уу
      </p>

      {/* Preview (дизайн: sidebar gradient) */}
      <div
        className="flex items-center gap-3 px-4 py-3.5 rounded-[14px] mb-[18px]"
        style={{ background: "linear-gradient(180deg, var(--sidebar), var(--sidebar2))" }}
      >
        <div
          className="w-[42px] h-[42px] rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0"
          style={{ background: "linear-gradient(140deg, #fff, #d8d9ff)", color: "#23224f" }}
        >
          {form.logoText || "BG"}
        </div>
        <div className="leading-tight">
          <p className="text-white text-sm font-bold">{form.companyName || "НЭРГҮЙ"}</p>
          <p className="text-[10px] font-semibold tracking-[0.5px]" style={{ color: "rgba(255,255,255,.5)" }}>
            {form.companySubtitle}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-[13px]">
        <Input
          label="Компанийн нэр"
          value={form.companyName}
          onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          placeholder="BISHRELT"
        />
        <Input
          label="Дэд нэр"
          value={form.companySubtitle}
          onChange={(e) => setForm({ ...form, companySubtitle: e.target.value })}
          placeholder="GROUP"
        />
        <div>
          <Input
            label="Лого текст (1-3 үсэг)"
            value={form.logoText}
            onChange={(e) => setForm({ ...form, logoText: e.target.value.slice(0, 3) })}
            placeholder="BG"
          />
          <p className="text-[11px] text-[var(--text3)] mt-1">Зураг байхгүй үед харагдах товч нэр</p>
        </div>

        {/* Нэвтрэх хуудасны footer холбоо барих мэдээлэл */}
        <div className="mt-2 pt-4 border-t border-[var(--hair2)]">
          <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)] mb-3">
            Нэвтрэх хуудасны холбоо барих
          </div>
          <div className="flex flex-col gap-[13px]">
            <Input
              label="Утас"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="7700-1234"
            />
            <Input
              label="И-мэйл"
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              placeholder="help@bishrelt.mn"
            />
            <Input
              label="Байршил"
              value={form.contactAddress}
              onChange={(e) => setForm({ ...form, contactAddress: e.target.value })}
              placeholder="Бишрэлт төв, УБ"
            />
            <p className="text-[11px] text-[var(--text3)] -mt-1">
              Нэвтрэх хуудасны доод хэсэгт харагдана. Хоосон бол үндсэн компанийн мэдээллийг ашиглана.
            </p>
          </div>
        </div>

        <Button onClick={handleSave} loading={saving} className="w-full mt-1">
          Хадгалах
        </Button>
      </div>
    </GlassPanel>
  );
}
