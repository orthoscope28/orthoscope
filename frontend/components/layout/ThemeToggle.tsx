"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { clsx } from "clsx";

const STORAGE_KEY = "orthoscope-theme";

/** Class-based light/dark toggle persisted in localStorage (default light, applied before paint by layout). */
export function ThemeToggle({ variant = "sidebar" }: { variant?: "sidebar" | "topbar" }) {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      /* storage unavailable */
    }
  };

  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={mounted ? dark : undefined}
      className={clsx(
        "inline-flex items-center gap-2 rounded-lg border text-xs font-medium transition-colors",
        variant === "sidebar"
          ? "w-full justify-center border-white/15 bg-white/5 px-3 py-2 text-sidebar-text hover:bg-white/10 hover:text-white"
          : "h-9 w-9 justify-center border-line bg-surface text-muted hover:bg-surface2 hover:text-ink",
      )}
    >
      {dark ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
      {variant === "sidebar" && <span>{mounted && dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}
