"use client";

import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

type Theme = "light" | "dark";
export type Accent = "indigo" | "blue" | "violet";

export const ACCENT_OPTIONS: { value: Accent; label: string; color: string }[] = [
  { value: "indigo", label: "Индиго", color: "#2d2c70" },
  { value: "blue", label: "Цэнхэр", color: "#2f7df6" },
  { value: "violet", label: "Ягаан", color: "#7b5cff" },
];

interface ThemeContextType {
  theme: Theme;
  isDark: boolean;
  setTheme: (t: Theme) => void;
  accent: Accent;
  setAccent: (a: Accent) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  isDark: false,
  setTheme: () => {},
  accent: "indigo",
  setAccent: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [accent, setAccentState] = useState<Accent>("indigo");

  useEffect(() => {
    const savedTheme = (localStorage.getItem("theme") as Theme) ?? "light";
    const savedAccent = (localStorage.getItem("accent") as Accent) ?? "indigo";
    applyTheme(savedTheme);
    applyAccent(savedAccent);
    setThemeState(savedTheme);
    setAccentState(savedAccent);
  }, []);

  const applyTheme = (t: Theme) => {
    const html = document.documentElement;
    if (t === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
  };

  const applyAccent = (a: Accent) => {
    const html = document.documentElement;
    if (a === "indigo") {
      html.removeAttribute("data-accent");
    } else {
      html.setAttribute("data-accent", a);
    }
  };

  const setTheme = (t: Theme) => {
    localStorage.setItem("theme", t);
    applyTheme(t);
    setThemeState(t);
  };

  const setAccent = (a: Accent) => {
    localStorage.setItem("accent", a);
    applyAccent(a);
    setAccentState(a);
  };

  return (
    <ThemeContext.Provider
      value={{ theme, isDark: theme === "dark", setTheme, accent, setAccent }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
