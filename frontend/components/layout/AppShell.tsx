"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import {
  BookOpen,
  Database,
  FlaskConical,
  GitCompareArrows,
  Info,
  LayoutDashboard,
  Menu,
  ScanLine,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useApi } from "@/lib/hooks";
import type { HealthResponse } from "@/lib/api";
import { DISCLAIMER } from "@/lib/labels";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/workspace", label: "Imaging Workspace", icon: ScanLine },
  { href: "/experiments", label: "Experiments", icon: FlaskConical },
  { href: "/compare", label: "Model Comparison", icon: GitCompareArrows },
  { href: "/datasets", label: "Dataset Explorer", icon: Database },
  { href: "/validation", label: "Validation", icon: ShieldCheck },
  { href: "/docs", label: "Research Documentation", icon: BookOpen },
  { href: "/about", label: "About", icon: Info },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const health = useApi<HealthResponse>("/api/health");
  const online = Boolean(health.data) && !health.error;
  const mode = health.data?.mode ?? "demo";
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-5 pt-5">
        <Logo size={38} />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight text-white">OrthoScope Research</div>
          <div className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.1em] text-sidebar-muted">Orthopedic imaging research</div>
        </div>
      </div>

      <nav aria-label="Primary" className="scroll-thin flex-1 overflow-y-auto px-3 pb-3">
        <ul className="space-y-0.5">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                    active ? "bg-sidebar-active text-white" : "text-sidebar-text hover:bg-white/[0.06] hover:text-white",
                  )}
                >
                  {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-teal" aria-hidden />}
                  <Icon size={16} className={clsx("shrink-0", active ? "text-teal" : "text-sidebar-muted group-hover:text-sidebar-text")} aria-hidden />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-3 border-t border-white/10 px-4 py-4">
        <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[11px] leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-sidebar-text">
            <span className={clsx("inline-block h-1.5 w-1.5 rounded-full", online ? (mode === "research" ? "bg-teal" : "bg-[#60a5fa]") : "bg-danger")} aria-hidden />
            {online ? `API online · ${mode === "research" ? "research mode" : "public demo"}` : "API offline"}
          </div>
          {health.data ? (
            <div className="mt-1 text-sidebar-muted">
              v{health.data.version} · {health.data.datasets_available} dataset{health.data.datasets_available === 1 ? "" : "s"} · {health.data.experiments_completed} experiment{health.data.experiments_completed === 1 ? "" : "s"}
            </div>
          ) : (
            <div className="mt-1 flex items-start gap-1.5 text-sidebar-muted">
              <WifiOff size={12} className="mt-0.5 shrink-0" aria-hidden />
              <span>Start the FastAPI backend on port 8000 to load data.</span>
            </div>
          )}
        </div>
        <ThemeToggle variant="sidebar" />
        <p className="px-1 text-[10.5px] leading-snug text-sidebar-muted">Research prototype · Not a medical device. For research and educational use only.</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] bg-sidebar lg:block" aria-label="Sidebar">
        <SidebarContent pathname={pathname} />
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:bg-surface2 hover:text-ink"
        >
          <Menu size={18} aria-hidden />
        </button>
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <Logo size={30} />
          <span className="truncate text-sm font-semibold text-ink">OrthoScope Research</span>
        </Link>
        <div className="ml-auto">
          <ThemeToggle variant="topbar" />
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu" id="mobile-navigation">
          <button type="button" aria-label="Close navigation menu" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-black/55" tabIndex={-1} />
          <div className="absolute inset-y-0 left-0 flex w-[282px] max-w-[86vw] flex-col bg-sidebar shadow-2xl">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={close}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-sidebar-text hover:bg-white/10 hover:text-white"
            >
              <X size={16} aria-hidden />
            </button>
            <SidebarContent pathname={pathname} onNavigate={close} />
          </div>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
          <footer className="mt-10 border-t border-line pb-2 pt-5 text-xs leading-relaxed text-muted">
            <p className="max-w-4xl">
              <span className="font-semibold text-ink">Research prototype · Not a medical device.</span> {DISCLAIMER}
            </p>
            <p className="mt-1.5">OrthoScope Research · open-source orthopedic imaging research platform · no patient uploads, no diagnoses.</p>
          </footer>
        </main>
      </div>
    </div>
  );
}
