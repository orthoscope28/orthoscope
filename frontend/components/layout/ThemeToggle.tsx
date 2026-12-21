"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { clsx } from "clsx";

const STORAGE_KEY = "orthoscope-theme";

/** Class-based light/dark toggle persisted in localStorage (default light, applied before paint by layout). */
export function ThemeToggle({ variant = "sidebar" }: { variant?: "sidebar" | "topbar" | "rail" }) {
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
        "inline-flex items-center gap-2 rounded border text-xs font-medium transition-colors",
        variant === "sidebar"
          ? "w-full justify-start border-white/10 px-2.5 py-1.5 text-sidebar-text hover:border-white/25 hover:text-white"
          : "h-8 w-8 justify-center border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
      )}
    >
      {dark ? <Sun size={14} aria-hidden /> : <Moon size={14} aria-hidden />}
      {variant === "sidebar" && <span>{mounted && dark ? "Light theme" : "Dark theme"}</span>}
    </button>
  );
}
