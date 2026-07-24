"use client";

import { useRouter } from "next/navigation";
import { X, LogOut } from "lucide-react";
import { useSidebar } from "@/context/SidebarContext";
import { useAuth } from "@/context/AuthContext";
import { useBranding } from "@/context/BrandingContext";
import { useProfileModal } from "@/context/ProfileModalContext";
import { SIDEBAR_NAV, SIDEBAR_SECTIONS } from "@/lib/constants";
import { SidebarItem } from "./SidebarItem";

function initialsOf(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  const chars = parts.length >= 2 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return chars.toUpperCase();
}

export function MobileNav() {
  const { isMobileOpen, closeMobile } = useSidebar();
  const { role, user, isSuperAdmin, logout } = useAuth();
  const { companyName, companySubtitle, logoText } = useBranding();
  const { openProfile } = useProfileModal();
  const router = useRouter();

  if (!isMobileOpen) return null;

  const visibleItems = SIDEBAR_NAV.filter(
    (item) =>
      role &&
      item.roles.includes(role) &&
      item.path !== "/profile" &&
      // permission-тэй item: SuperAdmin эсвэл флаг олгогдсон хэрэглэгчид л харагдана
      (!item.permission || isSuperAdmin || !!user?.[item.permission])
  );

  const sections = SIDEBAR_SECTIONS.map((sec) => ({
    label: sec.label,
    items: sec.paths
      .map((p) => visibleItems.find((i) => i.path === p))
      .filter((i): i is NonNullable<typeof i> => Boolean(i)),
  })).filter((sec) => sec.items.length > 0);

  const handleLogout = async () => {
    closeMobile();
    await logout();
    router.push("/login");
  };

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={closeMobile}
      />

      {/* Drawer */}
      <div className="absolute inset-y-0 left-0 w-72 glass-dark animate-slide-in-left flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-[15px] uppercase"
              style={{
                background: "linear-gradient(140deg,#fff,#d4d6ff)",
                color: "#23224f",
                boxShadow: "0 8px 20px -6px rgba(110,110,255,.5)",
              }}
            >
              {logoText || "BG"}
            </div>
            <div className="leading-[1.15]">
              <div className="text-[15px] font-extrabold text-white tracking-[-0.3px]">
                {companyName || "BISHRELT"}
              </div>
              <div className="text-[10px] text-white/50 font-semibold tracking-[1px]">
                {companySubtitle || "GROUP"}
              </div>
            </div>
          </div>
          <button
            onClick={closeMobile}
            className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto scrollbar-thin px-3.5 pb-4">
          {sections.map((sec) => (
            <div key={sec.label}>
              <div className="sidebar-section-label">{sec.label}</div>
              {sec.items.map((item) => (
                <div key={item.path} onClick={closeMobile}>
                  <SidebarItem
                    label={item.label}
                    path={item.path}
                    icon={item.icon}
                  />
                </div>
              ))}
            </div>
          ))}
        </nav>

        {/* Профайл карт */}
        <div className="p-3 border-t border-white/[0.07]">
          <div
            onClick={() => { closeMobile(); openProfile(); }}
            className="flex items-center gap-[11px] px-[11px] py-2.5 rounded-[13px] bg-white/5 cursor-pointer hover:bg-white/[0.09] transition-colors"
          >
            <div
              className="relative w-[38px] h-[38px] rounded-full flex items-center justify-center text-white font-bold text-[13px] shrink-0"
              style={{
                background: "linear-gradient(135deg, var(--violet), var(--primary2))",
              }}
            >
              {initialsOf(user?.fullName)}
              <span
                className="absolute -right-px -bottom-px w-[11px] h-[11px] rounded-full"
                style={{ background: "var(--ok)", border: "2px solid var(--sidebar2)" }}
              />
            </div>
            <div className="leading-[1.25] flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-white truncate">
                {user?.fullName ?? ""}
              </div>
              <div className="text-[10.5px] text-white/50 truncate">
                {user?.position || user?.email || ""}
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); handleLogout(); }}
              title="Системээс гарах"
              className="shrink-0 w-[30px] h-[30px] rounded-[9px] flex items-center justify-center text-white/50 hover:text-[#ffd0d0] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
