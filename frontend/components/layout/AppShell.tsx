"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import {
  Bone,
  BookMarked,
  BookOpen,
  Boxes,
  Database,
  FlaskConical,
  GitCompareArrows,
  Info,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import { Logo, Wordmark } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useApi } from "@/lib/hooks";
import type { HealthResponse } from "@/lib/api";
import { DISCLAIMER } from "@/lib/labels";

type NavItem = { href: string; label: string; icon: typeof Bone };

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Explore",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/anatomy", label: "Anatomy Explorer", icon: Bone },
      { href: "/workspace", label: "Imaging Workspace", icon: ScanLine },
      { href: "/datasets", label: "Dataset Library", icon: Database },
    ],
  },
  {
    label: "Research",
    items: [
      { href: "/experiments", label: "Experiments", icon: FlaskConical },
      { href: "/registry", label: "Model Registry", icon: Boxes },
      { href: "/compare", label: "Model Comparison", icon: GitCompareArrows },
      { href: "/validation", label: "Validation", icon: ShieldCheck },
    ],
  },
  {
    label: "Reference",
    items: [
      { href: "/docs", label: "Research Documentation", icon: BookOpen },
      { href: "/glossary", label: "Glossary", icon: BookMarked },
      { href: "/about", label: "About", icon: Info },
    ],
  },
];

const COLLAPSE_KEY = "orthoscope-nav-collapsed";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({
  pathname,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  pathname: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const health = useApi<HealthResponse>("/api/health");
  const online = Boolean(health.data) && !health.error;
  const mode = health.data?.mode ?? "demo";

  return (
    <div className="flex h-full flex-col">
      <div className={clsx("flex h-[52px] items-center border-b border-white/[0.08]", collapsed ? "justify-center px-2" : "gap-2.5 px-4")}>
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5" title="OrthoScope Research">
          <Logo size={collapsed ? 30 : 32} />
          {!collapsed && <Wordmark />}
        </Link>
        {!collapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse navigation"
            title="Collapse navigation"
            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white"
          >
            <PanelLeftClose size={15} aria-hidden />
          </button>
        )}
      </div>

      {collapsed && onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand navigation"
          title="Expand navigation"
          className="mx-auto mt-2 inline-flex h-8 w-8 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white"
        >
          <PanelLeftOpen size={15} aria-hidden />
        </button>
      )}

      <nav aria-label="Primary" className="scroll-thin flex-1 overflow-y-auto px-2 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4 last:mb-0">
            {!collapsed && <div className="mb-1.5 px-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted/80">{group.label}</div>}
            <ul className="space-y-px">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "relative flex items-center rounded text-[13px] font-medium transition-colors",
                        collapsed ? "h-9 justify-center" : "gap-2.5 px-2.5 py-[7px]",
                        active ? "bg-sidebar-active text-white" : "text-sidebar-text hover:bg-white/[0.05] hover:text-white",
                      )}
                    >
                      {active && !collapsed && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-teal" aria-hidden />}
                      <Icon size={16} className={clsx("shrink-0", active ? "text-teal" : "text-sidebar-muted")} aria-hidden />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={clsx("border-t border-white/[0.08] py-3", collapsed ? "px-2" : "px-3")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <ThemeToggle variant="rail" />
            <Link href="/feedback" title="Feedback" aria-label="Feedback" className="inline-flex h-8 w-8 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white">
              <MessageSquare size={15} aria-hidden />
            </Link>
            <Link href="/admin" title="Owner console" aria-label="Owner console" className="inline-flex h-8 w-8 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white">
              <KeyRound size={14} aria-hidden />
            </Link>
            <span
              title={online ? `API online · ${mode === "research" ? "research mode" : "public demo"}` : "API offline"}
              className={clsx("mt-1 inline-block h-1.5 w-1.5 rounded-full", online ? (mode === "research" ? "bg-teal" : "bg-[#7fb5ad]") : "bg-danger")}
              aria-hidden
            />
          </div>
        ) : (
          <>
            <div className="px-1.5 font-mono text-[10px] leading-relaxed text-sidebar-muted">
              <div className="flex items-center gap-2">
                <span className={clsx("inline-block h-1.5 w-1.5 rounded-full", online ? (mode === "research" ? "bg-teal" : "bg-[#7fb5ad]") : "bg-danger")} aria-hidden />
                <span className="font-semibold uppercase tracking-[0.08em] text-sidebar-text">
                  {online ? (mode === "research" ? "API · research mode" : "API · public demo") : "API offline"}
                </span>
              </div>
              {health.data ? (
                <div className="mt-1 pl-3.5">
                  v{health.data.version} · {health.data.datasets_available} dataset{health.data.datasets_available === 1 ? "" : "s"} · {health.data.experiments_completed} run{health.data.experiments_completed === 1 ? "" : "s"}
                </div>
              ) : (
                <div className="mt-1 flex items-start gap-1.5 pl-3.5">
                  <WifiOff size={11} className="mt-0.5 shrink-0" aria-hidden />
                  <span>Start the API on port 8000.</span>
                </div>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Link
                href="/feedback"
                onClick={onNavigate}
                className="inline-flex flex-1 items-center gap-1.5 rounded border border-white/10 px-2.5 py-1.5 text-xs font-medium text-sidebar-text hover:border-white/25 hover:text-white"
              >
                <MessageSquare size={13} aria-hidden /> Feedback
              </Link>
              <ThemeToggle variant="sidebar" />
            </div>
            <div className="mt-2.5 flex items-center justify-between px-1">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-sidebar-muted">Research prototype · not a medical device</span>
              <Link href="/admin" title="Owner console" className="text-sidebar-muted hover:text-white">
                <KeyRound size={12} aria-hidden />
                <span className="sr-only">Owner console</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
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
    try {
      if (window.localStorage.getItem(COLLAPSE_KEY) === "1") setCollapsed(true);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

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

  const asideWidth = collapsed ? "w-[60px]" : "w-[232px]";

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className={clsx("fixed inset-y-0 left-0 z-40 hidden bg-sidebar transition-[width] duration-150 lg:block", asideWidth)} aria-label="Sidebar">
        <SidebarContent pathname={pathname} collapsed={collapsed} onToggleCollapse={toggleCollapse} />
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-line text-muted hover:text-ink"
        >
          <Menu size={17} aria-hidden />
        </button>
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <Logo size={26} />
          <span className="truncate font-display text-[15px] font-semibold text-ink">OrthoScope Research</span>
        </Link>
        <div className="ml-auto">
          <ThemeToggle variant="topbar" />
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu" id="mobile-navigation">
          <button type="button" aria-label="Close navigation menu" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-black/55" tabIndex={-1} />
          <div className="absolute inset-y-0 left-0 flex w-[264px] max-w-[86vw] flex-col bg-sidebar shadow-2xl">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={close}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 text-sidebar-text hover:bg-white/10 hover:text-white"
            >
              <X size={15} aria-hidden />
            </button>
            <SidebarContent pathname={pathname} onNavigate={close} />
          </div>
        </div>
      )}

      <div className={clsx("transition-[padding] duration-150", collapsed ? "lg:pl-[60px]" : "lg:pl-[232px]")}>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-7">
          {children}
          <footer className="mt-12 border-t border-line pb-2 pt-4 text-[11.5px] leading-relaxed text-muted">
            <p className="max-w-4xl">
              <span className="font-semibold text-ink">Research prototype · Not a medical device.</span> {DISCLAIMER}
            </p>
            <p className="mt-1.5 font-mono text-[10.5px] text-faint">
              OrthoScope Research · open research platform for musculoskeletal imaging and computational orthopedics · no patient uploads · no diagnoses
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
