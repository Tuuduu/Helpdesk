"use client";

import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Option {
  value: string;
  label: string;
}

interface SelectMenuProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  required?: boolean;
  error?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

const ROW_H = 38;
const PANEL_PAD = 12;
const MAX_PANEL = 264;

/**
 * Custom dropdown — Windows-ийн native select-ийн оронд.
 * Панелийг document.body руу portal-оор гаргадаг тул modal/overflow дотор ч
 * таслагдахгүй; доор зай багатай үед дээшээ нээгдэнэ. Гарын навигаци (сум,
 * Enter, Escape) болон aria дэмжлэгтэй.
 */
export function SelectMenu({
  label,
  value,
  onChange,
  options,
  placeholder = "Сонгох...",
  required,
  error,
  disabled,
  id,
  className,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    up: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const buttonId =
    id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  const reposition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const panelH = Math.min(options.length * ROW_H + PANEL_PAD, MAX_PANEL);
    const spaceBelow = window.innerHeight - r.bottom;
    const up = spaceBelow < panelH + 12 && r.top > panelH + 12;
    setPos({
      top: up ? r.top - panelH - 6 : r.bottom + 6,
      left: r.left,
      width: r.width,
      up,
    });
  }, [options.length]);

  const openMenu = useCallback(() => {
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }, [selectedIndex]);

  const choose = useCallback(
    (v: string) => {
      onChange(v);
      setOpen(false);
      triggerRef.current?.focus();
    },
    [onChange]
  );

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    const onScroll = () => reposition();
    // capture=true — modal доторх дотоод гүйлтийг ч барина
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, reposition]);

  // Идэвхтэй мөрийг харагдацад оруулна (гарын навигаци)
  useEffect(() => {
    if (!open || !panelRef.current) return;
    const el = panelRef.current.querySelector<HTMLElement>(
      `[data-idx="${active}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    // Нээлттэй үед
    if (e.key === "Escape") {
      // Modal-ийн document-level Escape listener давхар ажиллахаас сэргийлнэ
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const opt = options[active];
      if (opt) choose(opt.value);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const panel =
    open && pos && !disabled
      ? createPortal(
          <div
            ref={panelRef}
            role="listbox"
            className="scrollbar-thin"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              zIndex: 2000,
              padding: "6px",
              borderRadius: "14px",
              background: "var(--surface3)",
              backdropFilter: "blur(24px) saturate(1.5)",
              WebkitBackdropFilter: "blur(24px) saturate(1.5)",
              border: "1px solid var(--glass-hi)",
              boxShadow: "var(--shadow-lg)",
              maxHeight: MAX_PANEL,
              overflowY: "auto",
              animation: `${pos.up ? "dropFade" : "floatUpSm"} .16s ease both`,
            }}
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-[13px] text-[var(--text3)]">
                Сонголт алга
              </div>
            ) : (
              options.map((o, i) => {
                const sel = o.value === value;
                const isActive = i === active;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    data-idx={i}
                    aria-selected={sel}
                    // Товшилтоор trigger-ийн focus алдагдахгүй → onClick найдвартай ажиллана
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(o.value)}
                    className="flex items-center gap-2 w-full px-3 py-2 rounded-[10px] text-[13px] text-left transition-colors"
                    style={{
                      background: isActive
                        ? "var(--surface2)"
                        : sel
                          ? "color-mix(in srgb, var(--primary) 8%, transparent)"
                          : "transparent",
                      fontWeight: sel ? 600 : 400,
                      color: "var(--text)",
                    }}
                  >
                    <span className="flex-1 truncate">{o.label}</span>
                    {sel && (
                      <Check
                        className="w-[15px] h-[15px] shrink-0"
                        strokeWidth={2.6}
                        style={{ color: "var(--primary2)" }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={buttonId}
          className="block text-sm font-medium text-gray-700"
        >
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <button
        ref={triggerRef}
        type="button"
        id={buttonId}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={cn(
          "input-glass flex items-center justify-between gap-2 text-left w-full",
          error && "input-error",
          disabled && "opacity-60 cursor-not-allowed",
          className
        )}
        style={
          open
            ? { borderColor: "var(--primary2)", boxShadow: "0 0 0 3px var(--ring)" }
            : undefined
        }
      >
        <span
          className={cn("truncate", !selected && "text-[var(--text3)]")}
          style={{ color: selected ? "var(--text)" : undefined }}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className="w-4 h-4 shrink-0 text-[var(--text3)]"
          style={{
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform .18s",
          }}
        />
      </button>
      {error && <p className="text-xs text-red-500">{error}</p>}
      {panel}
    </div>
  );
}
