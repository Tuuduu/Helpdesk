"use client";

import { cn } from "@/lib/utils";

interface BadgeProps {
  variant?: "success" | "warning" | "danger" | "info" | "neutral" | "custom";
  size?: "sm" | "md";
  className?: string;
  children: React.ReactNode;
}

/** Дизайн: color-mix суурьтай, theme дагадаг pill badge */
const variantStyles: Record<string, React.CSSProperties> = {
  success: {
    color: "var(--ok)",
    background: "color-mix(in srgb, var(--ok) 12%, transparent)",
    borderColor: "color-mix(in srgb, var(--ok) 26%, transparent)",
  },
  warning: {
    color: "var(--warn)",
    background: "color-mix(in srgb, var(--warn) 12%, transparent)",
    borderColor: "color-mix(in srgb, var(--warn) 26%, transparent)",
  },
  danger: {
    color: "var(--rose)",
    background: "color-mix(in srgb, var(--rose) 12%, transparent)",
    borderColor: "color-mix(in srgb, var(--rose) 26%, transparent)",
  },
  info: {
    color: "var(--blue)",
    background: "color-mix(in srgb, var(--blue) 12%, transparent)",
    borderColor: "color-mix(in srgb, var(--blue) 26%, transparent)",
  },
  neutral: {
    color: "var(--mut)",
    background: "color-mix(in srgb, var(--mut) 14%, transparent)",
    borderColor: "color-mix(in srgb, var(--mut) 26%, transparent)",
  },
  custom: {},
};

const sizeClasses: Record<string, string> = {
  sm: "px-2 py-0.5 text-[10.5px]",
  md: "px-2.5 py-1 text-xs",
};

export function Badge({
  variant = "neutral",
  size = "md",
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center font-bold rounded-full border",
        sizeClasses[size],
        className
      )}
      style={variantStyles[variant]}
    >
      {children}
    </span>
  );
}
