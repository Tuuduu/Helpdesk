"use client";

import type { ReactNode } from "react";
import { primaryBtnStyle } from "./authStyles";

/** Auth.dc дизайны gradient primary товч — sheen animation + loading spinner */
export function AuthPrimaryButton({
  children,
  loading = false,
  onClick,
  type = "button",
}: {
  children: ReactNode;
  loading?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={loading}
      style={primaryBtnStyle}
      onMouseEnter={(e) => {
        e.currentTarget.style.filter = "brightness(1.08)";
        e.currentTarget.style.transform = "translateY(-1px)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.filter = "none";
        e.currentTarget.style.transform = "none";
      }}
    >
      {loading ? (
        <span
          style={{
            width: "17px",
            height: "17px",
            border: "2px solid rgba(255,255,255,.4)",
            borderTopColor: "#fff",
            borderRadius: "50%",
            animation: "spin .7s linear infinite",
          }}
        />
      ) : (
        <span style={{ position: "relative" }}>{children}</span>
      )}
    </button>
  );
}
