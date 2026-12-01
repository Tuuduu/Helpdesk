"use client";

import { useEffect, useState } from "react";

/** "45 сек", "1 мин 05 сек", "2 цаг 3 мин", "3 хоног" — секундийн нарийвчлалтай */
function formatElapsed(sec: number): string {
  if (sec < 60) return `${sec} сек`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m} мин ${String(s).padStart(2, "0")} сек`;
  }
  if (sec < 86400) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h} цаг ${m} мин`;
  }
  return `${Math.floor(sec / 86400)} хоног`;
}

/**
 * Өгөгдсөн хугацаанаас хойш өнгөрсөн хугацааг секунд тутам шинэчилж харуулна.
 * Зөвхөн энэ span дахин render хийгдэнэ (карт бүхэлдээ биш).
 */
export function LiveTimeAgo({ iso }: { iso?: string | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!iso) return <>—</>;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return <>—</>;

  const sec = Math.max(0, Math.floor((now - then) / 1000));
  return (
    <time dateTime={iso} className="tabular-nums" suppressHydrationWarning>
      {formatElapsed(sec)}
    </time>
  );
}
