"use client";

import { useEffect, useRef } from "react";
import { subscribeRealtime } from "@/lib/realtime";

/**
 * Серверийн бодит цагийн event-д бүртгүүлж, ирэх бүрд handler-ийг дуудна.
 * handler-ийн identity өөрчлөгдөхөд дахин холбогдохгүй (ref-ээр барина).
 */
export function useRealtime(
  event: string,
  handler: (...args: unknown[]) => void
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const unsubscribe = subscribeRealtime(event, (...args) =>
      handlerRef.current(...args)
    );
    return unsubscribe;
  }, [event]);
}
