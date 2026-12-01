"use client";

import { useEffect, useState } from "react";

export type ThemeName = "dark" | "light";

function readTheme(): ThemeName {
  try {
    const query = new URLSearchParams(window.location.search).get("theme");
    if (query === "light" || query === "dark") return query;
    const stored = localStorage.getItem("paypilot-theme");
    if (stored === "light" || stored === "dark") return stored;
    if (window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  } catch {
    /* ignore */
  }
  return "dark";
}

function applyTheme(theme: ThemeName) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("paypilot-theme", theme);
  } catch {
    /* ignore */
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeName>("dark");

  useEffect(() => {
    const next = readTheme();
    setTheme(next);
    applyTheme(next);
  }, []);

  return (
    <button
      className="btn ghost tight"
      type="button"
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => {
        const next = theme === "dark" ? "light" : "dark";
        setTheme(next);
        applyTheme(next);
      }}
    >
      {theme === "dark" ? "Light desk" : "Dark desk"}
    </button>
  );
}
