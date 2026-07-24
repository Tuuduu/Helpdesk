"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Info,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Megaphone,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  GlassPanel,
  Button,
  Input,
  Textarea,
  Select,
  Modal,
  ConfirmDialog,
  Badge,
  Spinner,
  EmptyState,
} from "@/components/ui";
import type {
  Announcement,
  AnnouncementLevel,
  CreateAnnouncementRequest,
  UpdateAnnouncementRequest,
} from "@/types/announcement";
import toast from "react-hot-toast";

const LEVEL_OPTIONS: { value: AnnouncementLevel; label: string }[] = [
  { value: "info", label: "Мэдээлэл" },
  { value: "warning", label: "Анхааруулга" },
  { value: "success", label: "Амжилт" },
  { value: "danger", label: "Чухал" },
];

const LEVEL_CONFIG: Record<
  AnnouncementLevel,
  {
    label: string;
    variant: "info" | "warning" | "success" | "danger";
    color: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  info: {
    label: "Мэдээлэл",
    variant: "info",
    color: "var(--blue)",
    icon: Info,
  },
  warning: {
    label: "Анхааруулга",
    variant: "warning",
    color: "var(--warn)",
    icon: AlertTriangle,
  },
  success: {
    label: "Амжилт",
    variant: "success",
    color: "var(--ok)",
    icon: CheckCircle2,
  },
  danger: {
    label: "Чухал",
    variant: "danger",
    color: "var(--rose)",
    icon: XCircle,
  },
};

export default function AnnouncementsPage() {
  const { isSuperAdmin, isAdminOrAbove } = useAuth();

  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    title: "",
    body: "",
    level: "info" as AnnouncementLevel,
    sortOrder: 0,
    isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.get<Announcement[]>("/announcements");
    if (res.success && res.data) setItems(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      body: "",
      level: "info",
      sortOrder: items.length,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (a: Announcement) => {
    setEditing(a);
    setForm({
      title: a.title,
      body: a.body,
      level: a.level,
      sortOrder: a.sortOrder,
      isActive: a.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error("Гарчиг оруулна уу");
      return;
    }
    if (!form.body.trim()) {
      toast.error("Агуулга оруулна уу");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body: UpdateAnnouncementRequest = {
          title: form.title.trim(),
          body: form.body.trim(),
          level: form.level,
          sortOrder: form.sortOrder,
          isActive: form.isActive,
        };
        const res = await api.put(`/announcements/${editing.id}`, body);
        if (res.success) {
          toast.success("Шинэчлэгдлээ");
          setModalOpen(false);
          load();
        } else {
          toast.error(res.errors?.[0] || "Алдаа гарлаа");
        }
      } else {
        const body: CreateAnnouncementRequest = {
          title: form.title.trim(),
          body: form.body.trim(),
          level: form.level,
          sortOrder: form.sortOrder,
        };
        const res = await api.post("/announcements", body);
        if (res.success) {
          toast.success("Мэдэгдэл нэмэгдлээ");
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
    const res = await api.delete(`/announcements/${deleteTarget.id}`);
    if (res.success) {
      toast.success("Устгагдлаа");
      setDeleteTarget(null);
      load();
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setDeleting(false);
  };

  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="flex flex-1 items-start gap-2.5 px-3.5 py-[11px] rounded-[13px]"
            style={{
              background: "color-mix(in srgb, var(--blue) 8%, transparent)",
              border:
                "1px solid color-mix(in srgb, var(--blue) 20%, transparent)",
            }}
          >
            <Megaphone
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{ color: "var(--blue)" }}
            />
            <span className="text-[12px] leading-relaxed text-[var(--text2)]">
              Нэвтрэх хуудсанд гадны хэрэглэгчдэд харагдах зар мэдээ. Нийт{" "}
              <b className="text-[var(--text)]">{items.length}</b> мэдэгдэл.
            </span>
          </div>
          {isAdminOrAbove && (
            <Button
              icon={<Plus className="w-4 h-4" />}
              onClick={openCreate}
              className="shrink-0"
            >
              Мэдэгдэл нэмэх
            </Button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Spinner size="lg" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState message="Мэдэгдэл байхгүй — эхний мэдэгдлээ нэмж эхлээрэй" />
        ) : (
          <div className="flex flex-col gap-3">
            {items.map((a) => {
              const cfg = LEVEL_CONFIG[a.level] ?? LEVEL_CONFIG.info;
              const Icon = cfg.icon;
              return (
                <GlassPanel
                  key={a.id}
                  padding="md"
                  className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        background: `color-mix(in srgb, ${cfg.color} 12%, transparent)`,
                        color: cfg.color,
                      }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-[9px] flex-wrap">
                        <h3 className="text-[15px] font-bold text-[var(--text)]">
                          {a.title}
                        </h3>
                        <Badge variant={cfg.variant} size="sm">
                          {cfg.label}
                        </Badge>
                        {!a.isActive && (
                          <Badge variant="neutral" size="sm">
                            Идэвхгүй
                          </Badge>
                        )}
                      </div>
                      <p className="text-[13px] text-[var(--text2)] whitespace-pre-wrap leading-[1.6] mt-2">
                        {a.body}
                      </p>
                      <p className="text-[11px] text-[var(--text3)] mt-[9px]">
                        {formatDateTime(a.updatedAt || a.createdAt)}
                      </p>
                    </div>
                    {isSuperAdmin && (
                      <div className="flex items-center gap-[3px] shrink-0">
                        <button
                          onClick={() => openEdit(a)}
                          className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center text-[var(--text3)] transition-colors hover:bg-[var(--surface2)] hover:text-[var(--primary2)]"
                          title="Засах"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(a)}
                          className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center text-[var(--text3)] transition-colors hover:bg-[color-mix(in_srgb,var(--rose)_12%,transparent)] hover:text-[var(--rose)]"
                          title="Устгах"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Мэдэгдэл засах" : "Мэдэгдэл нэмэх"}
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
          <div
            className="flex items-start gap-2.5 px-3.5 py-[11px] rounded-[13px]"
            style={{
              background: "color-mix(in srgb, var(--blue) 8%, transparent)",
              border:
                "1px solid color-mix(in srgb, var(--blue) 20%, transparent)",
            }}
          >
            <Megaphone
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{ color: "var(--blue)" }}
            />
            <p className="text-[12px] text-[var(--text2)] leading-relaxed">
              Энэ мэдэгдэл нэвтрэх хуудсанд гадны хэрэглэгчдэд харагдана.
              Богино, ойлгомжтой бичих нь чухал.
            </p>
          </div>
          <Input
            label="Гарчиг *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Жишээ: Дуудлага хийхээс өмнө анхаарах зүйл"
          />
          <Textarea
            label="Агуулга *"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Дэлгэрэнгүй текст..."
            rows={6}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Төрөл"
              options={LEVEL_OPTIONS}
              value={form.level}
              onChange={(e) =>
                setForm({ ...form, level: e.target.value as AnnouncementLevel })
              }
            />
            <Input
              label="Дараалал"
              type="number"
              value={form.sortOrder.toString()}
              onChange={(e) =>
                setForm({ ...form, sortOrder: parseInt(e.target.value) || 0 })
              }
            />
          </div>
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
              <span className="text-[13px] text-[var(--text2)]">
                Идэвхтэй (нэвтрэх хуудсанд харагдана)
              </span>
            </label>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Мэдэгдэл устгах"
        description={`"${deleteTarget?.title}"-г устгах уу?`}
      />
    </RoleGuard>
  );
}
