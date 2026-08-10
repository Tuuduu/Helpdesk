"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "./useRealtime";
import type { AcStatusResponse } from "@/types/monitoring";

/**
 * Серверийн өрөөний агааржуулагчийн төлөв.
 *
 * Сервер тал 45 сек тутам уншиж, өөрчлөгдөх бүрд SignalR-ээр түлхдэг тул
 * энд байнга polling хийхгүй — зөвхөн event дээр шинэчилнэ (gateway-г
 * дарамтлахгүй). 3 минутын fallback poll нь холболт тасарсан үеийн даатгал.
 */
export function useAcStatus() {
  const { isAdminOrAbove } = useAuth();
  const [status, setStatus] = useState<AcStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    if (!isAdminOrAbove) {
      setLoading(false);
      return;
    }
    const res = await api.get<AcStatusResponse>("/monitoring/ac-status");
    if (res.success && res.data) setStatus(res.data);
    setLoading(false);
  }, [isAdminOrAbove]);

  useEffect(() => {
    fetchStatus();
    if (!isAdminOrAbove) return;
    const t = setInterval(fetchStatus, 180_000);
    return () => clearInterval(t);
  }, [fetchStatus, isAdminOrAbove]);

  useRealtime("ac-status-changed", fetchStatus);

  return { status, loading, refresh: fetchStatus };
}
