import type { AcState } from "@/types/monitoring";

/** Төлөв бүрийн semantic токен өнгө + шошго (UI-д нэгдмэл байлгах) */
export const AC_STATE_META: Record<
  AcState,
  { color: string; label: string; short: string }
> = {
  Ok: { color: "var(--ok)", label: "Хэвийн", short: "Хэвийн" },
  Alert: { color: "var(--warn)", label: "Хязгаараас гарсан", short: "Анхаар" },
  Offline: { color: "var(--rose)", label: "Холбогдохгүй байна", short: "Офлайн" },
  Unknown: { color: "var(--mut)", label: "Тодорхойгүй", short: "—" },
  SensorFault: { color: "var(--rose)", label: "Мэдрэгчийн алдаа", short: "Мэдрэгч" },
};

/** "хэдэн минутын өмнө" — товч, монголоор */
export function timeAgo(iso?: string | null): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const sec = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (sec < 60) return `${sec} сек`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} мин`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} цаг`;
  return `${Math.round(hr / 24)} хоног`;
}
