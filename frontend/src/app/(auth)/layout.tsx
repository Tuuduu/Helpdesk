"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useBranding } from "@/context/BrandingContext";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isDark, setTheme } = useTheme();
  const { companyName, companySubtitle, logoText } = useBranding();

  return (
    <div
      className="auth-page relative min-h-screen flex flex-col items-center overflow-x-hidden"
      style={{
        gap: "34px",
        padding: "46px 26px 56px",
        color: "#fff",
        background:
          "radial-gradient(120% 90% at 50% -10%, var(--hero1), var(--hero2) 60%, var(--hero3))",
      }}
    >
      {/* Ambient glows + grid overlay (blur filter-гүй, зөвхөн gradient) */}
      <div
        className="fixed pointer-events-none app-anim-bg"
        style={{
          top: "-180px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "900px",
          height: "520px",
          borderRadius: "50%",
          background:
            "radial-gradient(closest-side, color-mix(in srgb,var(--violet) 30%,transparent), transparent)",
          zIndex: 0,
          animation: "glowPulse 9s ease-in-out infinite",
        }}
      />
      <div
        className="fixed pointer-events-none"
        style={{
          bottom: "-220px",
          left: "-120px",
          width: "560px",
          height: "560px",
          borderRadius: "50%",
          background:
            "radial-gradient(closest-side, color-mix(in srgb,var(--primary2) 26%,transparent), transparent)",
          zIndex: 0,
        }}
      />
      <div
        className="fixed inset-0 pointer-events-none app-anim-bg"
        style={{
          zIndex: 0,
          opacity: 0.4,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px)",
          backgroundSize: "54px 54px",
          backgroundPosition: "0 0, 0 0",
          maskImage: "radial-gradient(80% 60% at 50% 0%, #000, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(80% 60% at 50% 0%, #000, transparent 75%)",
          // Намуухан диагональ хөдөлгөөн + гэрэлтэлтийн амьсгал
          animation:
            "gridDrift 20s linear infinite, gridBreathe 9s ease-in-out infinite",
        }}
      />

      {/* Theme toggle */}
      <button
        type="button"
        onClick={() => setTheme(isDark ? "light" : "dark")}
        aria-label="Загвар солих"
        className="fixed flex items-center justify-center transition-all"
        style={{
          top: "22px",
          right: "24px",
          zIndex: 30,
          width: "42px",
          height: "42px",
          borderRadius: "13px",
          border: "1px solid rgba(255,255,255,.16)",
          background: "rgba(255,255,255,.08)",
          color: "rgba(255,255,255,.85)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(255,255,255,.16)";
          e.currentTarget.style.transform = "translateY(-1px)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255,255,255,.08)";
          e.currentTarget.style.transform = "none";
        }}
      >
        {isDark ? (
          <Sun
            className="w-[19px] h-[19px]"
            style={{ animation: "spinHalf .35s cubic-bezier(.2,.8,.2,1) both" }}
          />
        ) : (
          <Moon
            className="w-[19px] h-[19px]"
            style={{ animation: "spinHalf .35s cubic-bezier(.2,.8,.2,1) both" }}
          />
        )}
      </button>

      {/* Brand header */}
      <div
        className="relative flex flex-col items-center text-center"
        style={{
          zIndex: 2,
          animation: "floatUp .5s cubic-bezier(.2,.8,.2,1) both",
        }}
      >
        <div className="flex items-center" style={{ gap: "13px" }}>
          <div
            className="flex items-center justify-center uppercase"
            style={{
              width: "50px",
              height: "50px",
              borderRadius: "15px",
              background: "linear-gradient(140deg,#fff,#cfd1ff)",
              boxShadow: "0 14px 30px -10px rgba(120,118,255,.7)",
              color: "#1c1a42",
              fontWeight: 800,
              fontSize: "19px",
              letterSpacing: "-.8px",
            }}
          >
            {logoText || "BG"}
          </div>
          <div className="text-left" style={{ lineHeight: 1.12 }}>
            <div
              style={{
                fontSize: "21px",
                fontWeight: 800,
                color: "#fff",
                letterSpacing: "-.4px",
              }}
            >
              {companyName || "BISHRELT"}
            </div>
            <div
              style={{
                fontSize: "11px",
                color: "rgba(255,255,255,.55)",
                fontWeight: 700,
                letterSpacing: "3px",
              }}
            >
              {companySubtitle || "GROUP"}
            </div>
          </div>
        </div>
        <p
          style={{
            margin: "18px 0 0",
            fontSize: "14px",
            color: "rgba(255,255,255,.62)",
            maxWidth: "420px",
            lineHeight: 1.55,
          }}
        >
          IT дэмжлэг, компьютер хөрөнгийн нэгдсэн систем — нэг цэгээс удирд.
        </p>
      </div>

      {children}
    </div>
  );
}
