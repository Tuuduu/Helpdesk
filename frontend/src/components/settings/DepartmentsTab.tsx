"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, Pencil, X, Building2 } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime } from "@/lib/utils";
import {
  GlassPanel,
  Button,
  Input,
  Modal,
  ConfirmDialog,
  Spinner,
} from "@/components/ui";
import type {
  DepartmentResponse,
  CreateDepartmentRequest,
  UpdateDepartmentRequest,
} from "@/types/department";

export function DepartmentsTab() {
  const { isSuperAdmin } = useAuth();

  const [items, setItems] = useState<DepartmentResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<DepartmentResponse | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<DepartmentResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    const res = await api.get<DepartmentResponse[]>("/departments");
    if (res.success && res.data) setItems(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openCreate = () => {
    setCreating(true);
    setEditing(null);
    setName("");
  };

  const openEdit = (d: DepartmentResponse) => {
    setEditing(d);
    setCreating(false);
    setName(d.name);
  };

  const closeModal = () => {
    setCreating(false);
    setEditing(null);
    setName("");
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Нэр оруулна уу");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body: UpdateDepartmentRequest = { name: name.trim() };
        const res = await api.put<DepartmentResponse>(
          `/departments/${editing.id}`,
          body
        );
        if (res.success) {
          toast.success("Шинэчиллээ");
          closeModal();
          fetchItems();
        } else {
          toast.error(res.errors?.[0] || "Алдаа");
        }
      } else {
        const body: CreateDepartmentRequest = { name: name.trim() };
        const res = await api.post<DepartmentResponse>("/departments", body);
        if (res.success) {
          toast.success("Үүслээ");
          closeModal();
          fetchItems();
        } else {
          toast.error(res.errors?.[0] || "Алдаа");
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await api.delete(`/departments/${deleteTarget.id}`);
    if (res.success) {
      toast.success("Устгалаа");
      setDeleteTarget(null);
      fetchItems();
    } else {
      toast.error(res.errors?.[0] || "Алдаа");
    }
    setDeleting(false);
  };

  return (
    <>
      {/* Дизайн: departments chip panel */}
      <GlassPanel padding="none" className="max-w-[640px] p-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-1">
              Хэлтэс, алба
            </h3>
            <p className="text-xs text-[var(--text2)]">
              Хэлтэс нийт компанид нийтлэг үйлчилнэ.
            </p>
          </div>
          {isSuperAdmin && (
            <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Хэлтэс нэмэх
            </Button>
          )}
        </div>

        {!isSuperAdmin && (
          <p className="text-[11px] text-[var(--text3)] mb-4 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" />
            Зөвхөн SuperAdmin хэлтэс нэмэх / засах / устгах эрхтэй.
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <p className="text-[13px] text-[var(--text3)] text-center py-8">
            Хэлтэс олдсонгүй
          </p>
        ) : (
          <div className="flex flex-wrap gap-[9px]">
            {items.map((d) => (
              <span
                key={d.id}
                title={`Үүсгэсэн: ${formatDateTime(d.createdAt)}`}
                className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair)] rounded-[10px] py-[7px] pl-[13px] pr-[9px]"
              >
                {d.name}
                <span className="text-[11px] font-bold text-[var(--text3)]">
                  {d.userCount}
                </span>
                {isSuperAdmin && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(d);
                      }}
                      title="Засах"
                      className="w-[18px] h-[18px] rounded-full flex items-center justify-center bg-[var(--hair)] text-[var(--text2)] hover:bg-[var(--primary2)] hover:text-white transition-colors"
                    >
                      <Pencil className="w-[10px] h-[10px]" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(d);
                      }}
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
        open={creating || editing !== null}
        onClose={closeModal}
        title={editing ? "Хэлтэс засах" : "Шинэ хэлтэс"}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeModal} disabled={saving}>
              Цуцлах
            </Button>
            <Button onClick={handleSave} loading={saving}>
              {editing ? "Хадгалах" : "Үүсгэх"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Нэр"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Жишээ: НББ-ийн хэлтэс"
            required
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Хэлтэс устгах уу?"
        description={
          deleteTarget
            ? `'${deleteTarget.name}' хэлтсийг устгана. ${deleteTarget.userCount} ажилтны хэлтсийн холбоос арилна.`
            : ""
        }
        confirmLabel="Устгах"
        variant="danger"
        loading={deleting}
      />
    </>
  );
}
