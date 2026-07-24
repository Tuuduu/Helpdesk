"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  Phone,
  Mail,
  User,
  Building2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  Button,
  Input,
  Select,
  Modal,
  Textarea,
  Spinner,
  ConfirmDialog,
  EmptyState,
} from "@/components/ui";
import type {
  VendorType,
  VendorContact,
  CreateVendorContactRequest,
  UpdateVendorContactRequest,
} from "@/types/vendor";
import toast from "react-hot-toast";

const GROUP_COLORS = ["--blue", "--violet", "--teal", "--ok", "--warn", "--rose"];

function ToggleSwitch({ on }: { on: boolean }) {
  return (
    <div
      className="relative w-10 h-[22px] rounded-full shrink-0 transition-colors"
      style={{
        background: on
          ? "linear-gradient(135deg, var(--primary), var(--primary2))"
          : "var(--surface3)",
        border: on ? "1px solid transparent" : "1px solid var(--hair)",
      }}
    >
      <div
        className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white shadow transition-all"
        style={{ left: on ? 20 : 2 }}
      />
    </div>
  );
}

export default function VendorsPage() {
  const { isSuperAdmin, isAdminOrAbove } = useAuth();

  const [types, setTypes] = useState<VendorType[]>([]);
  const [vendors, setVendors] = useState<VendorContact[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorContact | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    vendorTypeId: "",
    companyName: "",
    accountManager: "",
    phone: "",
    email: "",
    description: "",
    isActive: true,
    showOnLoginPage: false,
  });

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<VendorContact | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTypes = useCallback(async () => {
    const res = await api.get<VendorType[]>("/vendor-contacts/types");
    if (res.success && res.data) setTypes(res.data.filter((t) => t.isActive));
  }, []);

  const loadVendors = useCallback(async () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (typeFilter) params.typeId = typeFilter;
    if (search.trim()) params.search = search.trim();
    const res = await api.get<VendorContact[]>("/vendor-contacts", params);
    if (res.success && res.data) setVendors(res.data);
    setLoading(false);
  }, [search, typeFilter]);

  useEffect(() => {
    loadTypes();
  }, [loadTypes]);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      vendorTypeId: types[0]?.id ?? "",
      companyName: "",
      accountManager: "",
      phone: "",
      email: "",
      description: "",
      isActive: true,
      showOnLoginPage: false,
    });
    setModalOpen(true);
  };

  const openEdit = (v: VendorContact) => {
    setEditing(v);
    setForm({
      vendorTypeId: v.vendorTypeId,
      companyName: v.companyName,
      accountManager: v.accountManager ?? "",
      phone: v.phone ?? "",
      email: v.email ?? "",
      description: v.description ?? "",
      isActive: v.isActive,
      showOnLoginPage: v.showOnLoginPage ?? false,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.vendorTypeId) {
      toast.error("Төрөл сонгоно уу");
      return;
    }
    if (!form.companyName.trim()) {
      toast.error("Компанийн нэр оруулна уу");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body: UpdateVendorContactRequest = {
          vendorTypeId: form.vendorTypeId,
          companyName: form.companyName.trim(),
          accountManager: form.accountManager.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          description: form.description.trim() || undefined,
          isActive: form.isActive,
          showOnLoginPage: form.showOnLoginPage,
        };
        const res = await api.put(`/vendor-contacts/${editing.id}`, body);
        if (res.success) {
          toast.success("Шинэчлэгдлээ");
          setModalOpen(false);
          loadVendors();
        } else {
          toast.error(res.errors?.[0] || "Алдаа гарлаа");
        }
      } else {
        const body: CreateVendorContactRequest = {
          vendorTypeId: form.vendorTypeId,
          companyName: form.companyName.trim(),
          accountManager: form.accountManager.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          description: form.description.trim() || undefined,
          showOnLoginPage: isSuperAdmin ? form.showOnLoginPage : false,
        };
        const res = await api.post("/vendor-contacts", body);
        if (res.success) {
          toast.success("Харилцагч бүртгэгдлээ");
          setModalOpen(false);
          loadVendors();
        } else {
          toast.error(res.errors?.[0] || "Алдаа гарлаа");
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await api.delete(`/vendor-contacts/${deleteTarget.id}`);
    if (res.success) {
      toast.success("Устгагдлаа");
      setDeleteTarget(null);
      loadVendors();
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setDeleting(false);
  };

  // Group vendors by type for cleaner display
  const grouped = vendors.reduce<Record<string, VendorContact[]>>((acc, v) => {
    const key = v.vendorTypeName || "—";
    (acc[key] ??= []).push(v);
    return acc;
  }, {});

  return (
    <RoleGuard
      roles={["SuperAdmin", "Admin", "Accountant", "HRManager"]}
      permission="canViewVendors"
    >
      <div className="animate-float-up">
        {/* toolbar */}
        <div className="flex items-center gap-3 mb-3.5 flex-wrap">
          <div className="flex-1 min-w-[240px] max-w-[360px]">
            <Input
              placeholder="Нэр, утас, и-мэйл, менежерээр хайх..."
              icon={<Search className="w-4 h-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {(search || typeFilter) && (
            <Button
              variant="ghost"
              size="sm"
              icon={<X className="w-3 h-3" />}
              onClick={() => {
                setSearch("");
                setTypeFilter("");
              }}
            >
              Цэвэрлэх
            </Button>
          )}
          <div className="flex-1" />
          <span className="text-[12px] text-[var(--text3)]">
            {search || typeFilter ? "Илэрц: " : "Нийт: "}
            <b className="text-[var(--text2)]">{vendors.length}</b> харилцагч
          </span>
          {isAdminOrAbove && (
            <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Харилцагч нэмэх
            </Button>
          )}
        </div>

        {/* type chips */}
        <div className="flex gap-[7px] mb-[18px] flex-wrap">
          <button
            onClick={() => setTypeFilter("")}
            className={
              typeFilter === ""
                ? "h-8 px-3.5 rounded-full text-[12px] font-bold btn-primary-grad text-[var(--on-primary)] border border-transparent"
                : "h-8 px-3.5 rounded-full text-[12px] font-semibold bg-[var(--surface2)] border border-[var(--hair)] text-[var(--text2)] hover:text-[var(--text)] transition-colors"
            }
          >
            Бүх төрөл
          </button>
          {types.map((t) => (
            <button
              key={t.id}
              onClick={() => setTypeFilter(t.id)}
              className={
                typeFilter === t.id
                  ? "h-8 px-3.5 rounded-full text-[12px] font-bold btn-primary-grad text-[var(--on-primary)] border border-transparent"
                  : "h-8 px-3.5 rounded-full text-[12px] font-semibold bg-[var(--surface2)] border border-[var(--hair)] text-[var(--text2)] hover:text-[var(--text)] transition-colors"
              }
            >
              {t.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Spinner size="lg" />
          </div>
        ) : vendors.length === 0 ? (
          <EmptyState message="Харилцагч бүртгэгдээгүй байна — шинээр нэмж эхлээрэй" />
        ) : (
          <div className="flex flex-col gap-6">
            {Object.entries(grouped).map(([typeName, list], gi) => {
              const accent = `var(${GROUP_COLORS[gi % GROUP_COLORS.length]})`;
              return (
                <div key={typeName}>
                  <div className="flex items-center gap-[11px] mb-[13px]">
                    <div
                      className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                      style={{
                        background: `color-mix(in srgb, ${accent} 12%, transparent)`,
                        color: accent,
                      }}
                    >
                      <Building2 className="w-[18px] h-[18px]" />
                    </div>
                    <h3 className="text-[15px] font-bold text-[var(--text)]">
                      {typeName}
                    </h3>
                    <span className="text-[11px] font-bold text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair)] px-[9px] py-[2px] rounded-full">
                      {list.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-[13px]">
                    {list.map((v) => (
                      <div
                        key={v.id}
                        className="glass p-4 transition-all duration-200 hover:-translate-y-[3px] hover:shadow-[var(--shadow-lg)]"
                      >
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex items-center gap-[9px] min-w-0">
                            <div
                              className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
                              style={{
                                background: `color-mix(in srgb, ${accent} 13%, transparent)`,
                                color: accent,
                              }}
                            >
                              <Building2 className="w-[18px] h-[18px]" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-bold text-[var(--text)] truncate">
                                {v.companyName}
                              </div>
                              <div className="flex flex-wrap gap-[5px] mt-[3px]">
                                {!v.isActive && (
                                  <span
                                    className="text-[10px] font-bold px-[7px] py-px rounded-full"
                                    style={{
                                      color: "var(--mut)",
                                      background:
                                        "color-mix(in srgb, var(--mut) 14%, transparent)",
                                    }}
                                  >
                                    Идэвхгүй
                                  </span>
                                )}
                                {v.showOnLoginPage && (
                                  <span
                                    className="text-[10px] font-bold px-[7px] py-px rounded-full"
                                    style={{
                                      color: "var(--warn)",
                                      background:
                                        "color-mix(in srgb, var(--warn) 14%, transparent)",
                                    }}
                                  >
                                    Login дээр
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {isSuperAdmin && (
                            <div className="flex gap-[3px] shrink-0">
                              <button
                                onClick={() => openEdit(v)}
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[var(--surface2)] hover:text-[var(--primary2)] transition-colors"
                                title="Засах"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteTarget(v)}
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text3)] hover:bg-[color-mix(in_srgb,var(--rose)_12%,transparent)] hover:text-[var(--rose)] transition-colors"
                                title="Устгах"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-[7px]">
                          {v.accountManager && (
                            <div className="flex items-center gap-2 text-[12.5px] text-[var(--text2)]">
                              <User className="w-3.5 h-3.5 text-[var(--text3)] shrink-0" />
                              {v.accountManager}
                            </div>
                          )}
                          {v.phone && (
                            <a
                              href={`tel:${v.phone}`}
                              className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--text)] hover:text-[var(--primary2)] transition-colors"
                            >
                              <Phone
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--ok)" }}
                              />
                              {v.phone}
                            </a>
                          )}
                          {v.email && (
                            <a
                              href={`mailto:${v.email}`}
                              className="flex items-center gap-2 text-[12px] text-[var(--text2)] hover:text-[var(--primary2)] transition-colors min-w-0"
                            >
                              <Mail className="w-3.5 h-3.5 text-[var(--text3)] shrink-0" />
                              <span className="truncate">{v.email}</span>
                            </a>
                          )}
                          {v.description && (
                            <p className="mt-[6px] pt-[9px] border-t border-[var(--hair2)] text-[11.5px] leading-[1.5] text-[var(--text3)] line-clamp-2">
                              {v.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create / Edit modal */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editing ? "Харилцагч засах" : "Харилцагч нэмэх"}
          size="lg"
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Болих
              </Button>
              <Button onClick={handleSave} loading={saving}>
                Хадгалах
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Төрөл *"
                options={types.map((t) => ({ value: t.id, label: t.name }))}
                value={form.vendorTypeId}
                onChange={(e) =>
                  setForm({ ...form, vendorTypeId: e.target.value })
                }
                placeholder="Сонгох..."
              />
              <Input
                label="Харилцагч менежер (инженер)"
                value={form.accountManager}
                onChange={(e) =>
                  setForm({ ...form, accountManager: e.target.value })
                }
                placeholder="Овог нэр"
              />
            </div>
            <Input
              label="Компанийн нэр *"
              value={form.companyName}
              onChange={(e) =>
                setForm({ ...form, companyName: e.target.value })
              }
              placeholder="Жишээ: XYZ Системс ХХК"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Утас"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+976 xxxxxxxx"
              />
              <Input
                label="И-мэйл"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="info@vendor.mn"
              />
            </div>
            <Textarea
              label="Тайлбар"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Гэрээний хугацаа, үйлчилгээний цар хүрээ гэх мэт"
              rows={3}
            />

            {(editing || isSuperAdmin) && (
              <div className="rounded-[14px] border border-[var(--hair)] bg-[var(--surface2)] overflow-hidden">
                {editing && (
                  <div
                    onClick={() =>
                      setForm({ ...form, isActive: !form.isActive })
                    }
                    className={`flex items-center gap-3 px-[15px] py-[13px] cursor-pointer select-none ${
                      isSuperAdmin ? "border-b border-[var(--hair2)]" : ""
                    }`}
                  >
                    <div className="flex-1">
                      <div className="text-[13px] font-semibold text-[var(--text)]">
                        Идэвхтэй
                      </div>
                      <div className="text-[11px] text-[var(--text3)]">
                        Лавлахад харагдана
                      </div>
                    </div>
                    <ToggleSwitch on={form.isActive} />
                  </div>
                )}
                {isSuperAdmin && (
                  <div
                    onClick={() =>
                      setForm({
                        ...form,
                        showOnLoginPage: !form.showOnLoginPage,
                      })
                    }
                    className="flex items-center gap-3 px-[15px] py-[13px] cursor-pointer select-none"
                  >
                    <div className="flex-1">
                      <div className="text-[13px] font-semibold text-[var(--text)]">
                        Login хуудсанд харуулах
                      </div>
                      <div className="text-[11px] text-[var(--text3)] leading-snug">
                        Нэвтрэх хуудаснаас энэ харилцагчийн утас, мэдээллийг
                        гадны хэрэглэгчид харах боломжтой болно.
                      </div>
                    </div>
                    <ToggleSwitch on={form.showOnLoginPage} />
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>

        <ConfirmDialog
          open={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
          loading={deleting}
          title="Харилцагч устгах"
          description={`"${deleteTarget?.companyName}"-г устгах уу?`}
        />
      </div>
    </RoleGuard>
  );
}
