"use client";

import { cn } from "@/lib/utils";

interface CardProps {
  title?: string;
  value?: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: { value: number; label: string };
  className?: string;
  children?: React.ReactNode;
}

export function Card({
  title,
  value,
  subtitle,
  icon,
  trend,
  className,
  children,
}: CardProps) {
  return (
    <div className={cn("glass glass-hover p-5", className)}>
      {/* Stat card mode */}
      {value !== undefined ? (
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            {title && (
              <p className="text-[12.5px] font-semibold text-[var(--text2)]">{title}</p>
            )}
            <p className="text-2xl font-bold tracking-[-0.5px] text-[var(--text)]">{value}</p>
            {trend && (
              <p
                className="text-xs font-semibold"
                style={{ color: trend.value >= 0 ? "var(--ok)" : "var(--rose)" }}
              >
                {trend.value >= 0 ? "+" : ""}
                {trend.value}% {trend.label}
              </p>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--text3)]">{subtitle}</p>
            )}
          </div>
          {icon && (
            <div
              className="p-2.5 rounded-xl"
              style={{
                background: "color-mix(in srgb, var(--primary2) 12%, transparent)",
                color: "var(--primary2)",
              }}
            >
              {icon}
            </div>
          )}
        </div>
      ) : (
        /* Content card mode */
        <>
          {title && (
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-gray-900">
                {title}
              </h3>
              {icon && <div className="text-gray-400">{icon}</div>}
            </div>
          )}
          {children}
        </>
      )}
    </div>
  );
}
