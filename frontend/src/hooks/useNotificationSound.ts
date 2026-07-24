"use client";

import { useEffect, useRef } from "react";
import { useRealtime } from "./useRealtime";

/**
 * Шинэ мэдэгдэл ирэхэд iPhone-ны notification хонхтой төстэй зөөлөн дуут дохио
 * тоглуулна. Шинэ тикет орж ирэхэд админд мэдэгдэл ирдэг тул энэ нь тикетийн
 * дохиог ч хамарна. `notification-added` event зөвхөн мэдэгдэл ҮҮСГЭХ үед ирдэг
 * (уншсан тэмдэглэхэд ирэхгүй), мөн per-user тул зөвхөн хүлээн авагчид тоглоно.
 *
 * Browser-ийн autoplay бодлогын улмаас AudioContext эхлээд түгжээтэй тул
 * хэрэглэгчийн эхний товшилт/товчлуур дээр resume хийж идэвхжүүлнэ.
 */
export function useNotificationSound() {
  const ctxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ensureCtx = () => {
      if (!ctxRef.current) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AC) ctxRef.current = new AC();
      }
      if (ctxRef.current?.state === "suspended") {
        ctxRef.current.resume().catch(() => {});
      }
    };

    window.addEventListener("pointerdown", ensureCtx);
    window.addEventListener("keydown", ensureCtx);
    ensureCtx();

    return () => {
      window.removeEventListener("pointerdown", ensureCtx);
      window.removeEventListener("keydown", ensureCtx);
    };
  }, []);

  useRealtime("notification-added", () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    playChime(ctx);
  });
}

/**
 * iPhone-ны сонгодог "ping/ding" мэдэгдлийн дуу — 2 хурдан өгсөх нот (G6→C7),
 * marimba/bell тембр (шаламгай халдлага, хурдан бүдгэрэлт, тод гялалзалт).
 */
function playChime(ctx: AudioContext) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);

  const notes = [
    { freq: 1567.98, at: 0.0 }, // G6
    { freq: 2093.0, at: 0.1 }, // C7
  ];
  // marimba/bell онцлог: үндсэн + октав + 4-р гармоник (тод "ping")
  const partials = [
    { mult: 1, gain: 0.24 },
    { mult: 2, gain: 0.06 },
    { mult: 4, gain: 0.02 },
  ];

  for (const n of notes) {
    const t0 = now + n.at;
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = n.freq * p.mult;
      g.gain.setValueAtTime(0.0001, t0);
      // Шаламгай халдлага + хурдан бүдгэрэлт → "ping/ding"
      g.gain.linearRampToValueAtTime(p.gain, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    }
  }
}
