"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Menu, Search, Bell, X, Ticket, CheckCheck, Sun, Moon } from "lucide-react";
import { useSidebar } from "@/context/SidebarContext";
import { useTheme } from "@/context/ThemeContext";
import { getPageMeta } from "@/lib/constants";
import { useRealtime } from "@/hooks/useRealtime";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { AcStatusIndicator } from "@/components/monitoring/AcStatusIndicator";
import type { PagedResult } from "@/types/api";

// ── Types ──────────────────────────────────────────────────────────

interface TicketSearchResult {
  id: string;
  ticketNumber: string;
  title: string;
  status: string;
  companyName: string;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  relatedTicketId?: string;
  ticketNumber?: string;
  relatedTransferId?: string;
  createdAt: string;
}

// ── Topbar ─────────────────────────────────────────────────────────

export function Topbar() {
  const { openMobile } = useSidebar();
  const pathname = usePathname();
  const { title, desc } = getPageMeta(pathname);

  return (
    <header
      className="sticky top-0 z-topbar flex items-center gap-4 px-7 py-3.5 border-b"
      style={{
        background: "color-mix(in srgb, var(--bg1) 72%, transparent)",
        backdropFilter: "blur(20px) saturate(1.5)",
        WebkitBackdropFilter: "blur(20px) saturate(1.5)",
        borderColor: "var(--hair2)",
      }}
    >
      <button
        onClick={openMobile}
        className="p-2 rounded-xl md:hidden transition-colors"
        style={{ color: "var(--text2)" }}
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Хуудасны гарчиг (дизайн: topbar-т title/desc) */}
      <div className="min-w-0">
        <h1
          className="m-0 text-[19px] font-bold tracking-[-0.4px] truncate"
          style={{ color: "var(--text)" }}
        >
          {title}
        </h1>
        {desc && (
          <p className="m-0 mt-0.5 text-[12.5px] hidden sm:block" style={{ color: "var(--text2)" }}>
            {desc}
          </p>
        )}
      </div>

      <div className="flex-1" />

      {/* Серверийн өрөөний агааржуулагч — Admin+ дээр байнга харагдана */}
      <AcStatusIndicator />
      <SearchBar />
      <ThemeToggle />
      <NotificationBell />
    </header>
  );
}

// ── Theme toggle (дизайн) ──────────────────────────────────────────

function ThemeToggle() {
  const { isDark, setTheme } = useTheme();

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={isDark ? "Цайвар горим" : "Харанхуй горим"}
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all hover:-translate-y-px"
      style={{
        border: "1px solid var(--hair)",
        background: "var(--surface2)",
        color: "var(--text2)",
      }}
    >
      <span key={String(isDark)} style={{ display: "flex", animation: "spinHalf .35s cubic-bezier(.2,.8,.2,1) both" }}>
        {isDark ? (
          <Sun className="w-[18px] h-[18px]" strokeWidth={1.9} />
        ) : (
          <Moon className="w-[18px] h-[18px]" strokeWidth={1.9} />
        )}
      </span>
    </button>
  );
}

// ── Search ─────────────────────────────────────────────────────────

function SearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TicketSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ⌘K / Ctrl+K shortcut (дизайн)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) { setResults([]); setOpen(false); return; }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      const res = await api.get<PagedResult<TicketSearchResult>>("/tickets", {
        search: query.trim(),
        pageSize: 6,
        page: 1,
      });
      if (res.success && res.data) {
        setResults(res.data.items);
        setOpen(true);
      }
      setLoading(false);
    }, 300);
  }, [query]);

  const goTo = (id: string) => {
    router.push(`/tickets/${id}`);
    setQuery("");
    setOpen(false);
  };

  const STATUS_COLORS: Record<string, string> = {
    New: "var(--blue)",
    Accepted: "var(--warn)",
    InProgress: "var(--violet)",
    Closed: "var(--ok)",
  };
  const STATUS_LABELS: Record<string, string> = {
    New: "Шинэ", Accepted: "Хүлээн авсан", InProgress: "Шийдвэрлэж байна", Closed: "Хаагдсан",
  };

  return (
    <div className="relative hidden sm:block" ref={containerRef}>
      {/* Хайлтын хайрцаг (дизайн: ⌘K badge) */}
      <div
        className="flex items-center gap-2.5 w-[300px] lg:w-[340px] h-10 px-3 rounded-xl transition-all"
        style={{
          border: focused ? "1px solid var(--primary2)" : "1px solid var(--hair)",
          background: focused ? "var(--surface3)" : "var(--surface2)",
          boxShadow: focused ? "0 0 0 3px var(--ring)" : "none",
        }}
      >
        <Search
          className="w-4 h-4 shrink-0 transition-colors"
          style={{ color: focused ? "var(--primary2)" : "var(--text3)" }}
          strokeWidth={2}
        />
        <input
          ref={inputRef}
          type="text"
          placeholder="Тикет, компьютер, хэрэглэгч хайх..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { setFocused(true); if (results.length > 0) setOpen(true); }}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { setOpen(false); setQuery(""); }
            if (e.key === "Enter" && results[0]) goTo(results[0].id);
          }}
          className="flex-1 min-w-0 border-none bg-transparent outline-none text-[13px]"
          style={{ color: "var(--text)", fontFamily: "inherit" }}
        />
        {query ? (
          <button
            onClick={() => { setQuery(""); setResults([]); setOpen(false); }}
            style={{ color: "var(--text3)" }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0"
            style={{
              color: "var(--text3)",
              background: "var(--surface)",
              border: "1px solid var(--hair)",
            }}
          >
            ⌘K
          </span>
        )}
      </div>

      {open && (
        <div
          className="absolute top-12 right-0 w-[380px] max-w-[78vw] p-[7px] rounded-2xl z-30"
          style={{
            background: "var(--surface3)",
            backdropFilter: "blur(28px) saturate(1.5)",
            WebkitBackdropFilter: "blur(28px) saturate(1.5)",
            border: "1px solid var(--glass-hi)",
            boxShadow: "var(--shadow-lg)",
            animation: "dropFade .18s ease both",
          }}
        >
          {loading && (
            <div className="px-3 py-3 text-xs" style={{ color: "var(--text3)" }}>Хайж байна...</div>
          )}
          {!loading && results.length === 0 && (
            <div className="px-3.5 py-6 text-center text-[12.5px]" style={{ color: "var(--text3)" }}>
              &quot;{query}&quot; — илэрц олдсонгүй
            </div>
          )}
          {!loading && results.length > 0 && (
            <>
              <div
                className="text-[10.5px] font-bold uppercase tracking-[0.4px] px-2.5 pt-2 pb-1.5"
                style={{ color: "var(--text3)" }}
              >
                Үр дүн
              </div>
              {results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => goTo(r.id)}
                  className="w-full flex items-center gap-[11px] px-2.5 py-[9px] rounded-[11px] transition-colors text-left hover:bg-[var(--surface2)]"
                >
                  <div
                    className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
                    style={{ background: "color-mix(in srgb, var(--blue) 12%, transparent)" }}
                  >
                    <Ticket className="w-4 h-4" style={{ color: "var(--blue)" }} strokeWidth={1.9} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
                      <span className="font-mono text-xs mr-1.5" style={{ color: "var(--primary2)" }}>
                        {r.ticketNumber}
                      </span>
                      {r.title}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: "var(--text3)" }}>
                      {r.companyName}
                    </div>
                  </div>
                  <span
                    className="text-[9.5px] font-bold px-[7px] py-0.5 rounded-full shrink-0"
                    style={{
                      color: STATUS_COLORS[r.status] ?? "var(--text3)",
                      background: `color-mix(in srgb, ${STATUS_COLORS[r.status] ?? "var(--mut)"} 12%, transparent)`,
                      border: "1px solid var(--hair)",
                    }}
                  >
                    {STATUS_LABELS[r.status] ?? r.status}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── Notification Bell ───────────────────────────────────────────────

function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchCount = useCallback(async () => {
    const res = await api.get<number>("/notifications/unread-count");
    if (res.success && res.data != null) setUnreadCount(res.data as number);
  }, []);

  const fetchNotifications = useCallback(async () => {
    const res = await api.get<NotificationItem[]>("/notifications");
    if (res.success && res.data) setNotifications(res.data);
  }, []);

  // Бодит цагийн push: шинэ мэдэгдэл ирмэгц хонхны тоо шууд шинэчлэгдэнэ
  useRealtime("notifications-changed", () => {
    fetchCount();
    if (open) fetchNotifications();
  });

  // Fallback poll (холболт тасарсан үеийн даатгал) — 2 мин тутам
  useEffect(() => {
    fetchCount();
    const interval = setInterval(fetchCount, 120_000);
    return () => clearInterval(interval);
  }, [fetchCount]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleOpen = async () => {
    if (!open) await fetchNotifications();
    setOpen(!open);
  };

  const markAllRead = async () => {
    await api.patch("/notifications/read-all", {});
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const handleClick = async (n: NotificationItem) => {
    if (!n.isRead) {
      await api.patch(`/notifications/${n.id}/read`, {});
      setNotifications((prev) => prev.map((item) => item.id === n.id ? { ...item, isRead: true } : item));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    if (n.relatedTransferId) {
      router.push(`/transfers/${n.relatedTransferId}`);
    } else if (n.relatedTicketId) {
      router.push(`/tickets/${n.relatedTicketId}`);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={handleOpen}
        className="relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all hover:-translate-y-px"
        style={{
          border: "1px solid var(--hair)",
          background: "var(--surface2)",
          color: "var(--text2)",
        }}
      >
        <span
          key={unreadCount}
          style={{ display: "flex", transformOrigin: "top center", animation: "bellShake 1s ease both" }}
        >
          <Bell className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </span>
        {unreadCount > 0 && (
          <span
            className="absolute top-1.5 right-[7px] min-w-4 h-4 px-1 rounded-full text-white text-[9.5px] font-extrabold flex items-center justify-center"
            style={{
              background: "var(--rose)",
              border: "1.5px solid var(--bg1)",
              animation: "ringPulse 2s ease-out infinite",
            }}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-[50px] w-[360px] max-w-[80vw] rounded-[18px] overflow-hidden z-30"
          style={{
            background: "var(--surface3)",
            backdropFilter: "blur(28px) saturate(1.5)",
            WebkitBackdropFilter: "blur(28px) saturate(1.5)",
            border: "1px solid var(--glass-hi)",
            boxShadow: "var(--shadow-lg)",
            animation: "dropFade .2s ease both",
          }}
        >
          {/* Header */}
          <div
            className="flex items-center gap-2.5 px-4 pt-[15px] pb-3 border-b"
            style={{ borderColor: "var(--hair2)" }}
          >
            <h3 className="m-0 flex-1 text-[14.5px] font-bold" style={{ color: "var(--text)" }}>
              Мэдэгдэл
            </h3>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="flex items-center gap-1 text-[11.5px] font-semibold hover:underline"
                style={{ color: "var(--primary2)" }}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Бүгдийг уншсан
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[380px] overflow-y-auto scrollbar-thin p-1.5">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center py-8" style={{ color: "var(--text3)" }}>
                <Bell className="w-8 h-8 mb-2 opacity-30" />
                <p className="text-xs">Мэдэгдэл байхгүй</p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className="w-full text-left flex items-start gap-3 px-2.5 py-[9px] rounded-[11px] transition-colors hover:bg-[var(--surface2)]"
                  style={!n.isRead ? { background: "color-mix(in srgb, var(--primary2) 6%, transparent)" } : undefined}
                >
                  <div
                    className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 mt-0.5"
                    style={{ background: "color-mix(in srgb, var(--primary2) 12%, transparent)" }}
                  >
                    <Bell className="w-[17px] h-[17px]" style={{ color: "var(--primary2)" }} strokeWidth={1.9} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-[7px]">
                      <span
                        className="text-[13px] leading-snug truncate"
                        style={{
                          color: "var(--text)",
                          fontWeight: !n.isRead ? 600 : 500,
                        }}
                      >
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span
                          className="w-[7px] h-[7px] rounded-full shrink-0"
                          style={{ background: "var(--rose)" }}
                        />
                      )}
                    </div>
                    <p className="text-[11.5px] mt-0.5 line-clamp-2 leading-[1.4]" style={{ color: "var(--text2)" }}>
                      {n.message}
                    </p>
                    <p className="text-[10.5px] mt-[3px]" style={{ color: "var(--text3)" }}>
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t text-center" style={{ borderColor: "var(--hair2)" }}>
            <button
              onClick={() => { setOpen(false); router.push("/notifications"); }}
              className="text-xs font-semibold transition-colors"
              style={{ color: "var(--text2)" }}
            >
              Бүх мэдэгдэл харах
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
