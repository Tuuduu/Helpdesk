"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "./useRealtime";
import type { PagedResult } from "@/types/api";

/**
 * Sidebar nav item-үүдийн баруун талын тооны badge-ийн эх сурвалж.
 * path → count map буцаана. Зөвхөн бодит, найдвартай тоологдох
 * зүйлсийг харуулна (шинэ тикет, миний хүлээж буй шилжүүлэг).
 */
export function useSidebarBadges(): Record<string, number> {
  const { isAuthenticated, isAdminOrAbove } = useAuth();
  const [badges, setBadges] = useState<Record<string, number>>({});

  const fetchBadges = useCallback(async () => {
    const next: Record<string, number> = {};

    // Тикет — шийдвэрлээгүй "Шинэ" тикет (зөвхөн Admin+)
    if (isAdminOrAbove) {
      const r = await api.get<PagedResult<unknown>>("/tickets", {
        status: "New",
        page: 1,
        pageSize: 1,
      });
      if (r.success && r.data && r.data.totalCount > 0) {
        next["/tickets"] = r.data.totalCount;
      }
    }

    // Шилжүүлэг — миний зөвшөөрөл / хүлээн авалт хүлээж буй хүсэлтүүд
    const [approval, receiver, unread] = await Promise.all([
      api.get<unknown[]>("/computer-transfers/pending-my-approval"),
      api.get<unknown[]>("/computer-transfers/pending-receiver"),
      api.get<number>("/notifications/unread-count"),
    ]);
    const pending =
      (approval.success && approval.data ? approval.data.length : 0) +
      (receiver.success && receiver.data ? receiver.data.length : 0);
    if (pending > 0) next["/transfers"] = pending;

    // Мэдэгдэл — уншаагүй тоо
    if (unread.success && typeof unread.data === "number" && unread.data > 0)
      next["/notifications"] = unread.data;

    setBadges(next);
  }, [isAdminOrAbove]);

  useEffect(() => {
    if (!isAuthenticated) {
      setBadges({});
      return;
    }
    fetchBadges();
    // Fallback poll — push ажиллахгүй үеийн даатгал (3 мин)
    const t = setInterval(fetchBadges, 180_000);
    return () => clearInterval(t);
  }, [isAuthenticated, fetchBadges]);

  // Бодит цагийн push — тикет/шилжүүлэг/мэдэгдлийн өөрчлөлтөд badge шууд шинэчлэгдэнэ
  useRealtime("tickets-changed", fetchBadges);
  useRealtime("transfers-changed", fetchBadges);
  useRealtime("notifications-changed", fetchBadges);

  return badges;
}
