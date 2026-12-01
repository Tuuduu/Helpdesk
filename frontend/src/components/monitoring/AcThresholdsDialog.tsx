"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import { Button, Input, Modal } from "@/components/ui";
import type { AcStatusResponse, AcThresholds } from "@/types/monitoring";

// Backend-ийн AcThresholdsConfig-тэй ижил дүрэм (сервер дахин шалгана)
const TEMP_LIMIT = { min: -40, max: 80 };
const HUM_LIMIT = { min: 0, max: 100 };
const MIN_SPAN = 1;

type Field = "tempMin" | "tempMax" | "humidityMin" | "humidityMax";

function toForm(t: AcThresholds): Record<Field, string> {
  return {
    tempMin: String(t.tempMin),
    tempMax: String(t.tempMax),
    humidityMin: String(t.humidityMin),
    humidityMax: String(t.humidityMax),
  };
}

/** Алдаагүй бол null, эс бөгөөс монгол тайлбар */
function validate(v: Record<Field, number>): string | null {
  if (Object.values(v).some((n) => !Number.isFinite(n)))
    return "Бүх хязгаарыг тоогоор оруулна уу";
  if (v.tempMin < TEMP_LIMIT.min || v.tempMax > TEMP_LIMIT.max)
    return `Температурын хязгаар ${TEMP_LIMIT.min}…${TEMP_LIMIT.max} °C дотор байх ёстой`;
  if (v.tempMax - v.tempMin < MIN_SPAN)
    return `Температурын дээд хязгаар доодоосоо дор хаяж ${MIN_SPAN} °C их байх ёстой`;
  if (v.humidityMin < HUM_LIMIT.min || v.humidityMax > HUM_LIMIT.max)
    return `Чийгшлийн хязгаар ${HUM_LIMIT.min}…${HUM_LIMIT.max} %RH дотор байх ёстой`;
  if (v.humidityMax - v.humidityMin < MIN_SPAN)
    return `Чийгшлийн дээд хязгаар доодоосоо дор хаяж ${MIN_SPAN} %RH их байх ёстой`;
  return null;
}

/** "11-р сарын 30, 14:05" — орон нутгийн цагаар */
function formatWhen(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * SuperAdmin: серверийн өрөөний температур/чийгшлийн сэрэмжлэлийн хязгаарыг
 * гараар тохируулах цонх. Хадгалмагц мониторинг шинэ хязгаараар шууд тооцно.
 */
export function AcThresholdsDialog({
  open,
  onClose,
  status,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  status: AcStatusResponse;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Record<Field, string>>(() => toForm(status.thresholds));
  const [busy, setBusy] = useState(false);

  // Цонх нээгдэх бүрт одоогийн утгаар дүүргэнэ
  useEffect(() => {
    if (open) setForm(toForm(status.thresholds));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const values: Record<Field, number> = {
    tempMin: parseFloat(form.tempMin.replace(",", ".")),
    tempMax: parseFloat(form.tempMax.replace(",", ".")),
    humidityMin: parseFloat(form.humidityMin.replace(",", ".")),
    humidityMax: parseFloat(form.humidityMax.replace(",", ".")),
  };
  const error = validate(values);

  const set = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const save = async () => {
    if (error) return;
    setBusy(true);
    try {
      const res = await api.put<AcStatusResponse>("/monitoring/ac-thresholds", values);
      if (res.success) {
        toast.success(res.message || "Хязгаар хадгалагдлаа");
        onSaved();
        onClose();
      } else {
        toast.error(res.message || "Хязгаар хадгалж чадсангүй");
      }
    } catch {
      toast.error("Сүлжээний алдаа — хязгаар хадгалж чадсангүй");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      const res = await api.delete<AcStatusResponse>("/monitoring/ac-thresholds");
      if (res.success) {
        toast.success(res.message || "Хязгаар анхдагч утга руу буцлаа");
        onSaved();
        onClose();
      } else {
        toast.error(res.message || "Анхдагч руу буцааж чадсангүй");
      }
    } catch {
      toast.error("Сүлжээний алдаа — анхдагч руу буцааж чадсангүй");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Серверийн өрөөний хязгаар"
      description="Утга эдгээр хязгаараас гарвал бүх админд мэдэгдэл очно."
      size="md"
      footer={
        <>
          {status.thresholdsCustom && (
            <Button variant="ghost" onClick={reset} disabled={busy} className="mr-auto">
              Анхдагч руу буцаах
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Болих
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!!error}>
            Хадгалах
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <Input
          label="Температур — доод (°C)"
          type="number"
          inputMode="decimal"
          step="0.5"
          value={form.tempMin}
          onChange={set("tempMin")}
          disabled={busy}
        />
        <Input
          label="Температур — дээд (°C)"
          type="number"
          inputMode="decimal"
          step="0.5"
          value={form.tempMax}
          onChange={set("tempMax")}
          disabled={busy}
        />
        <Input
          label="Чийгшил — доод (%RH)"
          type="number"
          inputMode="decimal"
          step="1"
          value={form.humidityMin}
          onChange={set("humidityMin")}
          disabled={busy}
        />
        <Input
          label="Чийгшил — дээд (%RH)"
          type="number"
          inputMode="decimal"
          step="1"
          value={form.humidityMax}
          onChange={set("humidityMax")}
          disabled={busy}
        />
      </div>

      {error && (
        <p role="alert" className="mt-3.5 text-[12.5px] font-medium" style={{ color: "var(--rose)" }}>
          {error}
        </p>
      )}

      <p className="mt-3.5 text-[11.5px] leading-[1.5]" style={{ color: "var(--text3)" }}>
        {status.thresholdsCustom
          ? `Гараар тохируулсан${status.thresholdsUpdatedBy ? ` · ${status.thresholdsUpdatedBy}` : ""}${
              status.thresholdsUpdatedAt ? ` · ${formatWhen(status.thresholdsUpdatedAt)}` : ""
            }`
          : "Одоо анхдагч (системийн тохиргооны) хязгаар хэрэглэгдэж байна."}
      </p>
    </Modal>
  );
}
