"use client";

import { useState, useRef, useEffect, type CSSProperties } from "react";
import { ChevronDown, Check } from "lucide-react";
import { fieldStyle } from "./authStyles";

interface Option {
  value: string;
  label: string;
}

const panelStyle: CSSProperties = {
  position: "absolute",
  top: "52px",
  left: 0,
  right: 0,
  zIndex: 61,
  padding: "6px",
  borderRadius: "14px",
  background: "var(--surface3)",
  border: "1px solid var(--glass-hi)",
  boxShadow: "var(--shadow-lg)",
  maxHeight: "236px",
  overflowY: "auto",
  animation: "floatUpSm .16s ease both",
};

/** Auth.dc дизайны custom dropdown — native select-ийн оронд (үзэмжтэй панел). */
export function AuthSelect({
  value,
  onChange,
  options,
  placeholder = "Сонгох...",
  emptyText = "Хоосон",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          ...fieldStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          cursor: "pointer",
          textAlign: "left",
          borderColor: open ? "var(--primary2)" : "var(--hair)",
          boxShadow: open ? "0 0 0 4px var(--ring)" : "none",
        }}
      >
        <span
          style={{
            flex: 1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: selected ? "var(--text)" : "var(--text3)",
          }}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className="w-3.5 h-3.5 shrink-0"
          strokeWidth={2.4}
          style={{
            color: "var(--text3)",
            transition: "transform .18s",
            transform: open ? "rotate(180deg)" : "none",
          }}
        />
      </button>

      {open && (
        <div style={panelStyle} className="scrollbar-thin">
          {options.length === 0 ? (
            <div style={{ padding: "9px 11px", fontSize: "13px", color: "var(--text3)" }}>
              {emptyText}
            </div>
          ) : (
            options.map((o) => {
              const sel = o.value === value;
              return (
                <div
                  key={o.value}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "9px 11px",
                    borderRadius: "10px",
                    fontSize: "13px",
                    cursor: "pointer",
                    color: "var(--text)",
                    fontWeight: sel ? 600 : 400,
                    background: sel ? "var(--surface2)" : "transparent",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface2)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = sel ? "var(--surface2)" : "transparent")}
                >
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {o.label}
                  </span>
                  {sel && (
                    <Check className="w-[15px] h-[15px] shrink-0" strokeWidth={2.6} style={{ color: "var(--primary2)" }} />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
