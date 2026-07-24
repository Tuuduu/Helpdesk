"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { ChevronsLeft, ChevronsRight, LogOut } from "lucide-react";
import { useSidebar } from "@/context/SidebarContext";
import { useAuth } from "@/context/AuthContext";
import { useBranding } from "@/context/BrandingContext";
import { useProfileModal } from "@/context/ProfileModalContext";
import { SIDEBAR_NAV, SIDEBAR_SECTIONS } from "@/lib/constants";
import { useSidebarBadges } from "@/hooks/useSidebarBadges";
import { SidebarItem } from "./SidebarItem";

function initialsOf(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  const chars = parts.length >= 2 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return chars.toUpperCase();
}

export function Sidebar() {
  const { isCollapsed, toggleCollapse } = useSidebar();
  const { role, user, isSuperAdmin, logout } = useAuth();
  const { companyName, companySubtitle, logoText } = useBranding();
  const { openProfile } = useProfileModal();
  const badges = useSidebarBadges();
  const router = useRouter();

  const visibleItems = SIDEBAR_NAV.filter(
    (item) =>
      role &&
      item.roles.includes(role) &&
      // permission-тэй item: SuperAdmin эсвэл флаг олгогдсон хэрэглэгчид л харагдана
      (!item.permission || isSuperAdmin || !!user?.[item.permission])
  );

  // Профайл — доод картанд байх тул nav-аас хасна
  const navItems = visibleItems.filter((item) => item.path !== "/profile");

  // Дизайны дагуу хэсэгчилсэн бүлэглэл
  const sections = SIDEBAR_SECTIONS.map((sec) => ({
    label: sec.label,
    items: sec.paths
      .map((p) => navItems.find((i) => i.path === p))
      .filter((i): i is NonNullable<typeof i> => Boolean(i)),
  })).filter((sec) => sec.items.length > 0);

  const handleLogout = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await logout();
    router.push("/login");
  };

  // Cascade entrance-д зориулсан тасралтгүй дугаарлалт (секц дамжина)
  let navIdx = 0;

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-sidebar flex-col glass-dark hidden md:flex transition-all duration-300 border-r border-white/[0.06]",
        isCollapsed ? "w-20" : "w-64"
      )}
    >
      {/* Logo (дизайн: цагаан gradient tile + нэр) */}
      <div
        className={cn(
          "flex items-center gap-3",
          isCollapsed ? "justify-center px-2 py-5" : "px-5 pt-5 pb-4"
        )}
      >
        <div
          className="relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-[15px] uppercase tracking-[-0.6px]"
          style={{
            background: "linear-gradient(140deg,#fff,#d4d6ff)",
            color: "#23224f",
            boxShadow: "0 8px 20px -6px rgba(110,110,255,.5)",
          }}
        >
          {logoText || "BG"}
        </div>
        {!isCollapsed && (
          <div className="leading-[1.15] flex-1 min-w-0">
            <div className="text-[15.5px] font-extrabold text-white tracking-[-0.3px] truncate">
              {companyName || "BISHRELT"}
            </div>
            <div className="text-[10px] text-white/50 font-semibold tracking-[1px]">
              {companySubtitle || "GROUP"}
            </div>
          </div>
        )}
      </div>

      {/* Navigation — section бүлгүүдтэй */}
      <nav className="flex-1 overflow-y-auto scrollbar-thin px-3.5 pb-4 flex flex-col gap-[3px]">
        {sections.map((sec) => (
          <div key={sec.label} className="contents">
            {!isCollapsed && (
              <div className="sidebar-section-label">{sec.label}</div>
            )}
            {isCollapsed && <div className="h-3" />}
            {sec.items.map((item) => (
              <SidebarItem
                key={item.path}
                label={item.label}
                path={item.path}
                icon={item.icon}
                collapsed={isCollapsed}
                index={navIdx++}
                badge={badges[item.path]}
              />
            ))}
          </div>
        ))}

        {/* Collapse toggle */}
        <button
          onClick={toggleCollapse}
          className="sidebar-item w-full mt-3"
          title={isCollapsed ? "Дэлгэх" : "Хураах"}
        >
          {isCollapsed ? (
            <ChevronsRight className="w-[18px] h-[18px] shrink-0" />
          ) : (
            <>
              <ChevronsLeft className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate">Хураах</span>
            </>
          )}
        </button>
      </nav>

      {/* Профайл карт (дизайн: avatar + нэр + logout) */}
      <div className="p-3 border-t border-white/[0.07]">
        {isCollapsed ? (
          /* Хураасан үед: avatar (→профайл) + гарах товч тусдаа босоо */
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={openProfile}
              title={user?.fullName || "Профайл"}
              className="relative w-[38px] h-[38px] rounded-full flex items-center justify-center text-white font-bold text-[13px] shrink-0"
              style={{
                background: "linear-gradient(135deg, var(--violet), var(--primary2))",
                boxShadow: "0 4px 12px -3px rgba(0,0,0,.4)",
              }}
            >
              {initialsOf(user?.fullName)}
              <span
                className="absolute -right-px -bottom-px w-[11px] h-[11px] rounded-full"
                style={{ background: "var(--ok)", border: "2px solid var(--sidebar2)" }}
              />
            </button>
            <button
              onClick={handleLogout}
              title="Системээс гарах"
              className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center text-white/50 transition-all hover:text-[#ffd0d0]"
              onMouseEnter={(e) => {
                e.currentTarget.style.background =
                  "color-mix(in srgb, var(--rose) 26%, transparent)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-[11px] rounded-[13px] bg-white/5 transition-colors hover:bg-white/[0.09] px-[11px] py-2.5">
            <div
              onClick={openProfile}
              className="flex items-center gap-[11px] flex-1 min-w-0 cursor-pointer"
              title="Профайл"
            >
              <div
                className="relative w-[38px] h-[38px] rounded-full flex items-center justify-center text-white font-bold text-[13px] shrink-0"
                style={{
                  background: "linear-gradient(135deg, var(--violet), var(--primary2))",
                  boxShadow: "0 4px 12px -3px rgba(0,0,0,.4)",
                  animation: "avatarPop 7s ease-in-out infinite",
                }}
              >
                {initialsOf(user?.fullName)}
                <span
                  className="absolute -right-px -bottom-px w-[11px] h-[11px] rounded-full"
                  style={{
                    background: "var(--ok)",
                    border: "2px solid var(--sidebar2)",
                  }}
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
            </div>
            <button
              onClick={handleLogout}
              title="Системээс гарах"
              className="shrink-0 w-[30px] h-[30px] rounded-[9px] flex items-center justify-center text-white/50 transition-all hover:text-[#ffd0d0]"
              style={{ background: "transparent" }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background =
                  "color-mix(in srgb, var(--rose) 26%, transparent)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
