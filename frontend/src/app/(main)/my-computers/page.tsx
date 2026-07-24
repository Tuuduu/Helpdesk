"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Monitor,
  Laptop,
  ArrowLeftRight,
  HardDrive,
  Clock,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime, getImageUrl } from "@/lib/utils";
import {
  COMPUTER_STATUS_LABELS,
  COMPUTER_KIND_LABELS,
  type ComputerStatus,
  type ComputerKind,
} from "@/lib/constants";
import { GlassPanel, Button, Spinner, EmptyState } from "@/components/ui";
import type { ComputerListItem } from "@/types/computer";

/** Дизайн: статус pill-ийн semantic token */
const STATUS_TOKEN: Record<ComputerStatus, string> = {
  Active: "--ok",
  InRepair: "--warn",
  InTransfer: "--violet",
  Retired: "--mut",
};

/** Дизайн: төхөөрөмжийн hero градиент хослолууд */
const HERO_GRADIENTS: [string, string][] = [
  ["var(--blue)", "var(--violet)"],
  ["var(--teal)", "var(--blue)"],
  ["var(--violet)", "var(--rose)"],
];

function StatusPill({ status }: { status: ComputerStatus }) {
  const t = STATUS_TOKEN[status] ?? "--mut";
  return (
    <span
      className="inline-flex items-center shrink-0 font-bold rounded-full border px-2 py-0.5 text-[10.5px]"
      style={{
        color: `var(${t})`,
        background: `color-mix(in srgb, var(${t}) 12%, transparent)`,
        borderColor: `color-mix(in srgb, var(${t}) 26%, transparent)`,
      }}
    >
      {COMPUTER_STATUS_LABELS[status]}
    </span>
  );
}

export default function MyComputersPage() {
  const router = useRouter();
  const [computers, setComputers] = useState<ComputerListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const res = await api.get<ComputerListItem[]>("/computers/me");
      if (res.success && res.data) setComputers(res.data);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  const activeCount = computers.filter((c) => c.status === "Active").length;

  return (
    <div className="animate-float-up">
      <div className="flex items-center gap-3 mx-0.5 mb-4">
        <h3 className="text-base font-bold text-[var(--text)]">
          Танд хариуцагдсан төхөөрөмж
        </h3>
        <span className="text-[11.5px] font-semibold text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair)] px-2.5 py-[3px] rounded-full">
          {computers.length} нийт · {activeCount} идэвхтэй
        </span>
      </div>

      {computers.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={<HardDrive className="w-10 h-10" />}
            message="Танд бүртгэгдсэн компьютер байхгүй байна. Шинээр хариуцлагандаа авбал энд харагдана."
          />
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {computers.map((c, i) => {
            const [gA, gB] = HERO_GRADIENTS[i % HERO_GRADIENTS.length];
            const KindIcon = c.kind === "Laptop" ? Laptop : Monitor;
            return (
              <GlassPanel
                key={c.id}
                padding="md"
                className="cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]"
              >
                <div onClick={() => router.push(`/computers/${c.id}`)}>
                  <div
                    className="relative h-[122px] rounded-[14px] overflow-hidden flex items-center justify-center mb-[13px]"
                    style={{
                      background: `linear-gradient(140deg, ${gA}, ${gB})`,
                    }}
                  >
                    {c.primaryImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getImageUrl(c.primaryImageUrl)}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <KindIcon
                        className="w-[54px] h-[54px]"
                        strokeWidth={1.4}
                        style={{ color: "rgba(255,255,255,.92)" }}
                      />
                    )}
                    <span
                      className="absolute top-[9px] left-[10px] text-[10.5px] font-bold text-white px-[9px] py-[3px] rounded-full"
                      style={{
                        background: "rgba(0,0,0,.28)",
                        backdropFilter: "blur(6px)",
                        WebkitBackdropFilter: "blur(6px)",
                      }}
                    >
                      {c.assetCode}
                    </span>
                    <span
                      className="absolute top-[9px] right-[10px] text-[10px] font-extrabold text-white px-2 py-[3px] rounded-[7px]"
                      style={{
                        background: "rgba(0,0,0,.28)",
                        backdropFilter: "blur(6px)",
                        WebkitBackdropFilter: "blur(6px)",
                      }}
                    >
                      {COMPUTER_KIND_LABELS[c.kind as ComputerKind] ?? c.kind}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 leading-[1.3]">
                      <div className="text-[14.5px] font-bold text-[var(--text)] truncate">
                        {c.brand} {c.model}
                      </div>
                      <div className="text-[11.5px] text-[var(--text3)] truncate">
                        {COMPUTER_KIND_LABELS[c.kind as ComputerKind] ?? c.kind}{" "}
                        · {c.companyName}
                      </div>
                    </div>
                    <StatusPill status={c.status as ComputerStatus} />
                  </div>

                  <div className="flex flex-wrap gap-[7px] my-[13px]">
                    <span className="text-[11px] font-medium text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair2)] px-[9px] py-1 rounded-lg">
                      {c.cpu}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair2)] px-[9px] py-1 rounded-lg">
                      {c.ramGb} GB RAM
                    </span>
                    {c.domainName && (
                      <span className="text-[11px] font-medium text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair2)] px-[9px] py-1 rounded-lg">
                        {c.domainName}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-[var(--text3)] pt-[11px] border-t border-[var(--hair2)]">
                    <HardDrive className="w-[13px] h-[13px] shrink-0" />
                    <span className="font-mono truncate">{c.macAddress}</span>
                    <span className="ml-auto shrink-0 whitespace-nowrap">
                      {formatDateTime(c.createdAt)}
                    </span>
                  </div>
                </div>

                {c.status === "Active" && (
                  <Button
                    className="w-full mt-3 h-[39px] text-[12.5px]"
                    icon={<ArrowLeftRight className="w-[15px] h-[15px]" />}
                    onClick={() => router.push(`/my-computers/${c.id}/transfer`)}
                  >
                    Шилжүүлэх хүсэлт
                  </Button>
                )}
                {c.status === "InTransfer" && (
                  <div
                    className="w-full mt-3 h-[39px] rounded-[11px] flex items-center justify-center gap-[7px] text-xs font-semibold"
                    style={{
                      color: "var(--violet)",
                      background:
                        "color-mix(in srgb, var(--violet) 9%, transparent)",
                      border:
                        "1px solid color-mix(in srgb, var(--violet) 28%, transparent)",
                    }}
                  >
                    <Clock className="w-[15px] h-[15px]" /> Батлахыг хүлээж
                    байна
                  </div>
                )}
              </GlassPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
