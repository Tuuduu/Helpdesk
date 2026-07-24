"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface SidebarItemProps {
  label: string;
  path: string;
  icon: LucideIcon;
  collapsed?: boolean;
  /** Cascade entrance-ийн дараалал (stagger delay) */
  index?: number;
  /** Баруун талын тооны badge (0/undefined бол харагдахгүй) */
  badge?: number;
}

export function SidebarItem({
  label,
  path,
  icon: Icon,
  collapsed = false,
  index,
  badge,
}: SidebarItemProps) {
  const pathname = usePathname();
  const isActive =
    pathname === path ||
    (path !== "/" &&
      pathname.startsWith(path + "/") &&
      // Don't highlight parent "/tickets" when on a more specific sibling like "/tickets/create"
      !pathname.startsWith(path + "/create"));

  const hasBadge = typeof badge === "number" && badge > 0;
  const badgeText = hasBadge ? (badge! > 99 ? "99+" : String(badge)) : "";

  return (
    <Link
      href={path}
      className={cn("sidebar-item", isActive && "active", collapsed && "justify-center")}
      title={collapsed ? label : undefined}
      style={
        index != null
          ? { animationDelay: `${Math.min(index, 14) * 35}ms` }
          : undefined
      }
    >
      <div className="relative shrink-0">
        <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
        {/* Хураасан үед: badge байвал жижиг цэг */}
        {collapsed && hasBadge && (
          <span
            className="absolute -top-1 -right-1 w-2 h-2 rounded-full"
            style={{ background: "var(--rose)", border: "1.5px solid var(--sidebar2)" }}
          />
        )}
      </div>
      {!collapsed && <span className="truncate flex-1">{label}</span>}
      {!collapsed && hasBadge && (
        <span
          className={cn(
            "shrink-0 min-w-[22px] h-[22px] px-1.5 rounded-full flex items-center justify-center text-[10.5px] font-bold",
            isActive ? "text-white" : "text-white/70"
          )}
          style={{
            background: isActive
              ? "rgba(0,0,0,.22)"
              : "rgba(255,255,255,.1)",
          }}
        >
          {badgeText}
        </span>
      )}
    </Link>
  );
}
