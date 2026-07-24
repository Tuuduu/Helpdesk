"use client";

import { Plus, Trash2, Package } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import type { ComputerAccessoryInput } from "@/types/computer";

/** Дагалдах хэрэгслийн стандарт төрлүүд (сонголтоор) */
export const ACCESSORY_TYPE_OPTIONS = [
  "Хулгана",
  "Гар",
  "Дэлгэц",
  "Цэнэглэгч",
  "Чихэвч",
  "Веб камер",
  "Док станц",
  "Кабель",
  "Цүнх",
] as const;

const OTHER = "Бусад";

interface Props {
  items: ComputerAccessoryInput[];
  onChange: (next: ComputerAccessoryInput[]) => void;
}

export function AccessoryInputList({ items, onChange }: Props) {
  const update = (index: number, patch: Partial<ComputerAccessoryInput>) => {
    onChange(items.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  };

  const remove = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const add = () => {
    onChange([...items, { name: "", assetNumber: "", note: "" }]);
  };

  // Стандарт жагсаалтад байхгүй нэр → "Бусад" сонголт + гар оруулга
  const isCustom = (name: string) =>
    name !== "" && !ACCESSORY_TYPE_OPTIONS.includes(name as never);

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <div className="border-2 border-dashed border-[var(--hair)] rounded-xl py-6 flex flex-col items-center text-[var(--text3)] text-xs">
          <Package className="w-8 h-8 mb-1.5 opacity-50" />
          Дагалдах хэрэгсэл нэмээгүй байна
        </div>
      )}

      {items.map((a, i) => {
        const custom = isCustom(a.name);
        const selectValue = custom ? OTHER : a.name;
        return (
          <div
            key={i}
            className="grid grid-cols-1 md:grid-cols-[1.1fr_1fr_1.3fr_auto] gap-2 items-end"
          >
            <Select
              label={i === 0 ? "Төрөл" : undefined}
              options={[
                { value: "", label: "Сонгох..." },
                ...ACCESSORY_TYPE_OPTIONS.map((t) => ({ value: t, label: t })),
                { value: OTHER, label: OTHER },
              ]}
              value={selectValue}
              onChange={(e) => {
                const v = e.target.value;
                // "Бусад" → нэрийг гараар бичих зайг чөлөөлнө
                update(i, { name: v === OTHER ? " " : v });
              }}
            />
            {custom || selectValue === OTHER ? (
              <Input
                label={i === 0 ? "Нэр" : undefined}
                value={custom ? a.name : ""}
                onChange={(e) => update(i, { name: e.target.value || " " })}
                placeholder="Хэрэгслийн нэр..."
              />
            ) : (
              <Input
                label={i === 0 ? "Хөрөнгийн дугаар" : undefined}
                value={a.assetNumber ?? ""}
                onChange={(e) => update(i, { assetNumber: e.target.value })}
                placeholder="Ж: ХД-2026-0153"
              />
            )}
            {custom || selectValue === OTHER ? (
              <Input
                label={i === 0 ? "Хөрөнгийн дугаар" : undefined}
                value={a.assetNumber ?? ""}
                onChange={(e) => update(i, { assetNumber: e.target.value })}
                placeholder="Ж: ХД-2026-0153"
              />
            ) : (
              <Input
                label={i === 0 ? "Тайлбар (заавал биш)" : undefined}
                value={a.note ?? ""}
                onChange={(e) => update(i, { note: e.target.value })}
                placeholder="Ж: Logitech MX Master 3, сериал..."
              />
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<Trash2 className="w-4 h-4" />}
              onClick={() => remove(i)}
            />
          </div>
        );
      })}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        icon={<Plus className="w-4 h-4" />}
        onClick={add}
      >
        Хэрэгсэл нэмэх
      </Button>
    </div>
  );
}
