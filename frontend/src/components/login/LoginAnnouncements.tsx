"use client";

import {
  Info,
  AlertTriangle,
  CheckCircle2,
  Siren,
  Megaphone,
  type LucideIcon,
} from "lucide-react";
import type { PublicAnnouncement, AnnouncementLevel } from "@/types/announcement";

// Auth.dc дизайн: харанхуй hero дээрх translucent карт + semantic өнгөт accent
const LEVEL: Record<
  AnnouncementLevel,
  { color: string; label: string; icon: LucideIcon }
> = {
  info: { color: "var(--blue)", label: "Мэдээлэл", icon: Info },
  warning: { color: "var(--warn)", label: "Сануулга", icon: AlertTriangle },
  success: { color: "var(--ok)", label: "Шинэчлэл", icon: CheckCircle2 },
  danger: { color: "var(--rose)", label: "Яаралтай", icon: Siren },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}`;
}

export function LoginAnnouncements({ items }: { items: PublicAnnouncement[] }) {
  if (items.length === 0) return null;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "9px", marginBottom: "13px" }}>
        <Megaphone className="w-4 h-4" strokeWidth={2} style={{ color: "rgba(255,255,255,.7)" }} />
        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "rgba(255,255,255,.92)", letterSpacing: ".2px" }}>
          Зарлал мэдээ
        </h3>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: "12px" }}>
        {items.map((a) => {
          const theme = LEVEL[a.level] ?? LEVEL.info;
          const Icon = theme.icon;
          return (
            <div
              key={a.id}
              className="transition-all"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "11px",
                padding: "15px 17px",
                borderRadius: "16px",
                background: "rgba(255,255,255,.06)",
                border: "1px solid rgba(255,255,255,.1)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-2px)";
                e.currentTarget.style.background = "rgba(255,255,255,.1)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "none";
                e.currentTarget.style.background = "rgba(255,255,255,.06)";
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                <div
                  style={{
                    width: "30px",
                    height: "30px",
                    borderRadius: "9px",
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: `color-mix(in srgb, ${theme.color} 16%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${theme.color} 30%, transparent)`,
                  }}
                >
                  <Icon className="w-[15px] h-[15px]" strokeWidth={2} style={{ color: theme.color }} />
                </div>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    letterSpacing: ".6px",
                    textTransform: "uppercase",
                    color: theme.color,
                    background: `color-mix(in srgb, ${theme.color} 14%, transparent)`,
                    padding: "3px 9px",
                    borderRadius: "999px",
                  }}
                >
                  {theme.label}
                </span>
                <span style={{ marginLeft: "auto", fontSize: "10.5px", fontWeight: 600, color: "rgba(255,255,255,.45)", whiteSpace: "nowrap" }}>
                  {formatDate(a.createdAt)}
                </span>
              </div>
              <div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#fff", lineHeight: 1.4 }}>{a.title}</div>
                <div style={{ fontSize: "11.5px", color: "rgba(255,255,255,.55)", marginTop: "4px", lineHeight: 1.55 }}>{a.body}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
