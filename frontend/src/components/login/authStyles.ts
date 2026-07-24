import type { CSSProperties } from "react";

/**
 * Auth.dc.html дизайны яг тохирох style helper-үүд.
 * Нэвтрэх ба бүртгүүлэх хуудсууд хуваалцана (харанхуй hero + гэрэл карт).
 */

export const lblStyle: CSSProperties = {
  display: "block",
  fontSize: "11.5px",
  fontWeight: 600,
  color: "var(--text2)",
  marginBottom: "7px",
  letterSpacing: ".2px",
};

export const fieldStyle: CSSProperties = {
  width: "100%",
  height: "46px",
  padding: "0 14px",
  borderRadius: "13px",
  fontSize: "13.5px",
  color: "var(--text)",
  fontFamily: "inherit",
  background: "var(--surface2)",
  border: "1px solid var(--hair)",
  outline: "none",
  transition: "border-color .16s, box-shadow .16s",
};

export const areaStyle: CSSProperties = {
  width: "100%",
  minHeight: "82px",
  resize: "vertical",
  padding: "12px 14px",
  borderRadius: "13px",
  fontSize: "13.5px",
  color: "var(--text)",
  fontFamily: "inherit",
  background: "var(--surface2)",
  border: "1px solid var(--hair)",
  outline: "none",
  lineHeight: "1.55",
  transition: "border-color .16s, box-shadow .16s",
};

const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239094aa' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")";

export const selStyle: CSSProperties = {
  ...fieldStyle,
  cursor: "pointer",
  appearance: "none",
  WebkitAppearance: "none",
  MozAppearance: "none",
  backgroundImage: CHEVRON,
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 12px center",
  paddingRight: "36px",
};

export const primaryBtnStyle: CSSProperties = {
  position: "relative",
  overflow: "hidden",
  width: "100%",
  height: "50px",
  marginTop: "6px",
  border: "none",
  borderRadius: "14px",
  background: "linear-gradient(135deg,var(--primary),var(--primary2))",
  color: "var(--on-primary)",
  fontSize: "14.5px",
  fontWeight: 700,
  letterSpacing: ".2px",
  fontFamily: "inherit",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "9px",
  boxShadow: "0 16px 34px -12px var(--primary)",
  // Зөөлөн "амьсгалах" glow — хатуу гялбааны оронд
  animation: "softGlow 3.6s ease-in-out infinite",
};

/** Тикет/Нэвтрэх сонголтын segmented tab товч */
export function seg(active: boolean): CSSProperties {
  return {
    flex: 1,
    height: "42px",
    borderRadius: "12px",
    fontSize: "13px",
    fontWeight: active ? 700 : 600,
    cursor: "pointer",
    border: "none",
    transition: "all .2s cubic-bezier(.2,.8,.2,1)",
    fontFamily: "inherit",
    background: active ? "var(--surface3)" : "transparent",
    color: active ? "var(--text)" : "var(--text2)",
    boxShadow: active
      ? "inset 0 1px 0 var(--glass-hi), 0 4px 12px -5px rgba(20,18,60,.32)"
      : "none",
  };
}
