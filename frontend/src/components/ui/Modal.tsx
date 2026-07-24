"use client";

import { useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const sizeClasses: Record<string, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
  footer,
}: ModalProps) {
  // Portal-д зориулж client дээр mount болсныг хянана
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (open) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [open, handleEscape]);

  if (!open || !mounted) return null;

  // transform-той ancestor (animate-float-up хуудсууд) дотор fixed нь хашигдах тул
  // modal-ыг document.body руу portal-оор гаргана
  return createPortal(
    <div className="fixed inset-0 z-modal flex items-center justify-center p-6">
      {/* Backdrop (дизайн: бүдэг бараан + blur) */}
      <div
        className="absolute inset-0 animate-fade-in"
        style={{
          background: "rgba(10,10,28,.5)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
        }}
        onClick={onClose}
      />

      {/* Panel (дизайн: radius 24, surface3, slideUp) */}
      <div
        className={cn("relative w-full max-h-[90vh] flex flex-col", sizeClasses[size])}
        style={{
          borderRadius: 24,
          background: "var(--surface3)",
          backdropFilter: "blur(30px) saturate(1.5)",
          WebkitBackdropFilter: "blur(30px) saturate(1.5)",
          border: "1px solid var(--glass-hi)",
          boxShadow: "var(--shadow-lg)",
          animation: "slideUp .35s cubic-bezier(.2,.8,.2,1) both",
        }}
      >
        {/* Header */}
        <div
          className="flex items-start gap-3 px-6 pt-[22px] pb-[18px] border-b"
          style={{ borderColor: "var(--hair2)" }}
        >
          <div className="flex-1 min-w-0">
            <h2
              className="text-[17px] font-bold tracking-[-0.3px]"
              style={{ color: "var(--text)" }}
            >
              {title}
            </h2>
            {description && (
              <p className="text-sm mt-1" style={{ color: "var(--text2)" }}>
                {description}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--surface)]"
            style={{
              border: "1px solid var(--hair)",
              background: "var(--surface2)",
              color: "var(--text2)",
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-6 py-5">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div
            className="flex items-center justify-end gap-3 px-6 py-4 border-t"
            style={{ borderColor: "var(--hair2)" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
