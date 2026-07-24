"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, Pencil, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  GlassPanel,
  Button,
  Input,
  Textarea,
  Modal,
  ConfirmDialog,
  Badge,
  Spinner,
} from "@/components/ui";
import type {
  VendorType,
  CreateVendorTypeRequest,
  UpdateVendorTypeRequest,
} from "@/types/vendor";
import toast from "react-hot-toast";

export function VendorTypesTab() {
  const { isSuperAdmin } = useAuth();

  const [types, setTypes] = useState<VendorType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorType | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VendorType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    description: "",
    sortOrder: 0,
    isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.get<VendorType[]>("/vendor-contacts/types");
    if (res.success && res.data) setTypes(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      description: "",
      sortOrder: types.length,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (t: VendorType) => {
    setEditing(t);
    setForm({
      name: t.name,
      description: t.description ?? "",
      sortOrder: t.sortOrder,
      isActive: t.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error("Нэр оруулна уу");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body: UpdateVendorTypeRequest = {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          sortOrder: form.sortOrder,
          isActive: form.isActive,
        };
        const res = await api.put(`/vendor-contacts/types/${editing.id}`, body);
        if (res.success) {
          toast.success("Шинэчлэгдлээ");
          setModalOpen(false);
          load();
        } else {
          toast.error(res.errors?.[0] || "Алдаа гарлаа");
        }
      } else {
        const body: CreateVendorTypeRequest = {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          sortOrder: form.sortOrder,
        };
        const res = await api.post("/vendor-contacts/types", body);
        if (res.success) {
          toast.success("Төрөл нэмэгдлээ");
          setModalOpen(false);
          load();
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
    const res = await api.delete(`/vendor-contacts/types/${deleteTarget.id}`);
    if (res.success) {
      toast.success("Устгагдлаа");
      setDeleteTarget(null);
      load();
    } else {
      toast.error(res.errors?.[0] || "Устгах боломжгүй");
    }
    setDeleting(false);
  };

  return (
    <>
      {/* Дизайн: vendor types chip panel */}
      <GlassPanel padding="none" className="max-w-[640px] p-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-1">
              Харилцагчийн төрөл
            </h3>
            <p className="text-xs text-[var(--text2)]">
              Нийт {types.length} төрөл
            </p>
          </div>
          {isSuperAdmin && (
            <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Төрөл нэмэх
            </Button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Spinner size="lg" />
          </div>
        ) : types.length === 0 ? (
          <p className="text-[13px] text-[var(--text3)] text-center py-8">
            Төрөл байхгүй байна
          </p>
        ) : (
          <div className="flex flex-wrap gap-[9px]">
            {types.map((t) => (
              <span
                key={t.id}
                title={t.description || undefined}
                className={`inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair)] rounded-[10px] py-[7px] pl-[13px] pr-[9px] ${
                  t.isActive ? "" : "opacity-70"
                }`}
              >
                {t.name}
                <span className="text-[11px] font-bold text-[var(--text3)]">
                  {t.vendorCount}
                </span>
                {!t.isActive && (
                  <Badge variant="neutral" size="sm">
                    Идэвхгүй
                  </Badge>
                )}
                {isSuperAdmin && (
                  <>
                    <button
                      onClick={() => openEdit(t)}
                      title="Засах"
                      className="w-[18px] h-[18px] rounded-full flex items-center justify-center bg-[var(--hair)] text-[var(--text2)] hover:bg-[var(--primary2)] hover:text-white transition-colors"
                    >
                      <Pencil className="w-[10px] h-[10px]" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(t)}
                      title="Устгах"
                      className="w-[18px] h-[18px] rounded-full flex items-center justify-center bg-[var(--hair)] text-[var(--text2)] hover:bg-[var(--rose)] hover:text-white transition-colors"
                    >
                      <X className="w-[11px] h-[11px]" />
                    </button>
                  </>
                )}
              </span>
            ))}
          </div>
        )}
      </GlassPanel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Төрөл засах" : "Төрөл нэмэх"}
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
          <Input
            label="Нэр *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Жишээ: Компьютер засвар"
          />
          <Textarea
            label="Тайлбар"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Товч тайлбар"
            rows={2}
          />
          <Input
            label="Дараалал"
            type="number"
            value={form.sortOrder.toString()}
            onChange={(e) =>
              setForm({ ...form, sortOrder: parseInt(e.target.value) || 0 })
            }
          />
          {editing && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="w-4 h-4 rounded accent-[var(--primary)]"
              />
              <span className="text-sm text-[var(--text2)]">Идэвхтэй</span>
            </label>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Төрөл устгах"
        description={`"${deleteTarget?.name}"-г устгах уу? Бүртгэгдсэн харилцагчтай төрлийг устгах боломжгүй.`}
      />
    </>
  );
}
