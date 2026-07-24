"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  History as HistoryIcon,
  CheckCircle2,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { GlassPanel, Button, Spinner, EmptyState } from "@/components/ui";
import type {
  TransferHistoryItem,
  ComputerResponse,
} from "@/types/computer";

export default function ComputerHistoryPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [computer, setComputer] = useState<ComputerResponse | null>(null);
  const [history, setHistory] = useState<TransferHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    const [c, h] = await Promise.all([
      api.get<ComputerResponse>(`/computers/${id}`),
      api.get<TransferHistoryItem[]>(`/computers/${id}/transfer-history`),
    ]);
    if (c.success && c.data) setComputer(c.data);
    if (h.success && h.data) setHistory(h.data);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="animate-float-up">
      {/* Toolbar: буцах + компьютерийн мэдээлэл */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowLeft className="w-[15px] h-[15px]" />}
          onClick={() => router.push(`/computers/${id}`)}
          className="!rounded-[11px]"
        >
          Буцах
        </Button>
        {computer && (
          <span className="text-[11.5px] font-semibold text-[var(--text2)] bg-[var(--surface2)] border border-[var(--hair)] px-2.5 py-[3px] rounded-full">
            {computer.assetCode} · {computer.brand} {computer.model}
          </span>
        )}
      </div>

      {history.length === 0 ? (
        <GlassPanel className="!rounded-[20px]">
          <EmptyState
            icon={<HistoryIcon className="w-10 h-10" />}
            message="Шилжүүлгийн түүх алга — одоогоор бичлэг үүсээгүй байна."
          />
        </GlassPanel>
      ) : (
        <GlassPanel className="!rounded-[20px] max-w-2xl">
          {/* Timeline header */}
          <div className="flex items-center gap-2 mb-[18px]">
            <HistoryIcon className="w-[17px] h-[17px] text-[var(--primary2)]" />
            <h3 className="m-0 text-[14.5px] font-bold text-[var(--text)]">
              Шилжүүлгийн түүх
            </h3>
            <span className="text-[11px] font-bold text-[var(--primary2)] bg-[var(--ring)] px-2 py-0.5 rounded-full">
              {history.length}
            </span>
          </div>

          {/* Timeline */}
          <div className="relative pl-1.5">
            {history.map((h, i) => (
              <div
                key={h.id}
                className="relative flex gap-3.5 pb-[18px] animate-fade-in"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="flex flex-col items-center shrink-0">
                  <div
                    className="w-[34px] h-[34px] rounded-full border-2 border-[var(--surface3)] flex items-center justify-center z-[1]"
                    style={{
                      background:
                        "color-mix(in srgb, var(--ok) 14%, transparent)",
                    }}
                  >
                    <CheckCircle2
                      className="w-4 h-4"
                      style={{ color: "var(--ok)" }}
                    />
                  </div>
                  {i < history.length - 1 && (
                    <div className="w-0.5 flex-1 bg-[var(--hair)] my-[3px] min-h-[14px]" />
                  )}
                </div>

                <div className="flex-1 pb-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-bold text-[var(--text)]">
                      Шилжүүлэг #{history.length - i}
                    </div>
                    <div className="text-[11px] text-[var(--text3)] whitespace-nowrap">
                      {formatDateTime(h.transferredAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5 text-[12px]">
                    <span className="font-medium text-[var(--text2)]">
                      {h.fromUserName ?? "—"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--primary2)]" />
                    <span className="font-semibold text-[var(--text)]">
                      {h.toUserName}
                    </span>
                  </div>

                  <div className="text-[11px] text-[var(--text3)] mt-1">
                    Баталсан нярав:{" "}
                    <span className="font-medium text-[var(--text2)]">
                      {h.approvedByStorekeeperName}
                    </span>
                  </div>

                  {h.note && (
                    <p className="text-[11.5px] text-[var(--text2)] italic mt-2 pt-2 border-t border-[var(--hair2)]">
                      &ldquo;{h.note}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </GlassPanel>
      )}
    </div>
  );
}
