"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import toast from "react-hot-toast";
import { Monitor as MonitorIcon, Laptop } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  COMPUTER_STATUS_LABELS,
  COMPUTER_KIND_LABELS,
  type ComputerStatus,
  type ComputerKind,
} from "@/lib/constants";
import { GlassPanel, Button, Input, Select, Spinner } from "@/components/ui";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { StorageInputList } from "@/components/computers/StorageInputList";
import { MacAddressInputList } from "@/components/computers/MacAddressInputList";
import { AccessoryInputList } from "@/components/computers/AccessoryInputList";
import type {
  ComputerResponse,
  UpdateComputerRequest,
  ComputerStorageInput,
  ComputerMacAddressInput,
  ComputerAccessoryInput,
} from "@/types/computer";

const STATUS_OPTIONS = (
  Object.keys(COMPUTER_STATUS_LABELS) as ComputerStatus[]
).map((s) => ({ value: s, label: COMPUTER_STATUS_LABELS[s] }));

export default function EditComputerPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [original, setOriginal] = useState<ComputerResponse | null>(null);

  const [brand, setBrand] = useState("");
  const [assetNumber, setAssetNumber] = useState("");
  const [model, setModel] = useState("");
  const [monitor, setMonitor] = useState("");
  const [cpu, setCpu] = useState("");
  const [ramGb, setRamGb] = useState(0);
  const [gpu, setGpu] = useState("");
  const [domainName, setDomainName] = useState("");
  const [position, setPosition] = useState("");
  const [status, setStatus] = useState<ComputerStatus>("Active");
  const [kind, setKind] = useState<ComputerKind>("Desktop");
  const [storages, setStorages] = useState<ComputerStorageInput[]>([]);
  const [macAddresses, setMacAddresses] = useState<ComputerMacAddressInput[]>(
    []
  );
  const [accessories, setAccessories] = useState<ComputerAccessoryInput[]>([]);

  const fetchComputer = useCallback(async () => {
    setLoading(true);
    const res = await api.get<ComputerResponse>(`/computers/${id}`);
    if (res.success && res.data) {
      const c = res.data;
      setOriginal(c);
      setBrand(c.brand);
      setAssetNumber(c.assetNumber ?? "");
      setModel(c.model);
      setMonitor(c.monitor ?? "");
      setCpu(c.cpu);
      setRamGb(c.ramGb);
      setGpu(c.gpu ?? "");
      setDomainName(c.domainName ?? "");
      setPosition(c.position);
      setStatus(c.status as ComputerStatus);
      setStorages(
        c.storages.map((s) => ({
          type: s.type,
          capacityGb: s.capacityGb,
          modelName: s.modelName,
        }))
      );
      setMacAddresses(
        c.macAddresses.map((m) => ({
          type: m.type,
          address: m.address,
          label: m.label,
          isPrimary: m.isPrimary,
        }))
      );
      setKind((c.kind ?? "Desktop") as ComputerKind);
      setAccessories(
        (c.accessories ?? []).map((a) => ({
          name: a.name,
          assetNumber: a.assetNumber,
          note: a.note,
        }))
      );
    } else {
      toast.error(res.errors?.[0] || "Олдсонгүй");
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchComputer();
  }, [fetchComputer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const body: UpdateComputerRequest = {
      kind,
      brand,
      assetNumber: assetNumber.trim() || undefined,
      model,
      monitor: monitor || undefined,
      cpu,
      ramGb,
      gpu: gpu || undefined,
      domainName: domainName || undefined,
      position,
      status,
      storages,
      macAddresses,
      accessories: accessories.filter((a) => a.name.trim()),
    };

    const res = await api.put<ComputerResponse>(`/computers/${id}`, body);

    if (res.success && res.data) {
      toast.success("Шинэчиллээ");
      router.push(`/computers/${id}`);
    } else {
      toast.error(res.errors?.[0] || "Алдаа гарлаа");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!original) return null;

  // Компьютерийн мэдээлэл засах эрх зөвхөн SuperAdmin-д (backend PUT policy-той ижил)
  return (
    <RoleGuard roles={["SuperAdmin"]}>
    <div className="animate-float-up">
      {/* Toolbar: гарчиг + код */}
      <div className="flex flex-wrap items-center gap-3 mx-0.5 mb-4">
        <h3 className="m-0 text-base font-bold text-[var(--text)] tracking-[-0.3px]">
          Засах: {original.brand} {original.model}
        </h3>
        <span className="font-mono text-[11.5px] font-semibold text-[var(--primary2)] bg-[var(--surface2)] border border-[var(--hair)] px-2.5 py-[3px] rounded-full">
          {original.assetCode}
        </span>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <GlassPanel>
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
              Тоног төхөөрөмж
            </h3>
            <Input
              label="Хөрөнгийн дугаар (санхүү)"
              value={assetNumber}
              onChange={(e) => setAssetNumber(e.target.value)}
              placeholder="Ж: ХД-2026-0042 (заавал биш)"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Брэнд"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
              />
              <Input
                label="Загвар"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
              />
              <Input
                label="CPU"
                value={cpu}
                onChange={(e) => setCpu(e.target.value)}
                required
              />
              <Input
                label="RAM (GB)"
                type="number"
                min={1}
                value={ramGb || ""}
                onChange={(e) => setRamGb(parseInt(e.target.value) || 0)}
                required
              />
              <Input
                label="GPU"
                value={gpu}
                onChange={(e) => setGpu(e.target.value)}
              />
              <Input
                label="Дэлгэц"
                value={monitor}
                onChange={(e) => setMonitor(e.target.value)}
              />
            </div>
          </GlassPanel>

          <GlassPanel>
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
              Сүлжээ ба төлөв
            </h3>
            <div className="space-y-4">
              <Input
                label="Домэйн нэр"
                value={domainName}
                onChange={(e) => setDomainName(e.target.value)}
              />
              <Input
                label="Албан тушаал"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                required
              />
              <Select
                label="Төлөв"
                options={STATUS_OPTIONS}
                value={status}
                onChange={(e) => setStatus(e.target.value as ComputerStatus)}
                required
              />
            </div>
          </GlassPanel>

          <GlassPanel className="lg:col-span-2">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
              MAC хаягууд
            </h3>
            <MacAddressInputList
              items={macAddresses}
              onChange={setMacAddresses}
            />
          </GlassPanel>

          <GlassPanel className="lg:col-span-2">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
              Тип
            </h3>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              {(["Desktop", "Laptop"] as ComputerKind[]).map((k) => {
                const Icon = k === "Desktop" ? MonitorIcon : Laptop;
                const selected = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all text-left",
                      selected
                        ? "border-[var(--primary)] bg-[var(--ring)] shadow-sm"
                        : "border-[var(--hair)] bg-[var(--surface2)] hover:border-[var(--primary2)]"
                    )}
                  >
                    <Icon
                      className={cn(
                        "w-5 h-5",
                        selected
                          ? "text-[var(--primary2)]"
                          : "text-[var(--text3)]"
                      )}
                    />
                    <span
                      className={cn(
                        "text-sm font-semibold",
                        selected
                          ? "text-[var(--primary2)]"
                          : "text-[var(--text2)]"
                      )}
                    >
                      {COMPUTER_KIND_LABELS[k]}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          <GlassPanel className="lg:col-span-2">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-4">
              Хадгалах төхөөрөмж
            </h3>
            <StorageInputList storages={storages} onChange={setStorages} />
          </GlassPanel>

          <GlassPanel className="lg:col-span-2">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-3">
              Дагалдах хэрэгсэл
            </h3>
            <AccessoryInputList items={accessories} onChange={setAccessories} />
          </GlassPanel>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <Button type="submit" loading={saving}>
            Хадгалах
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Цуцлах
          </Button>
        </div>
      </form>
    </div>
    </RoleGuard>
  );
}
