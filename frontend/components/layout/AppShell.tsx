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
  GraduationCap,
  Home,
  Info,
  Layers,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Search,
  ShieldCheck,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { Logo, Wordmark } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ModeToggle } from "@/components/layout/ModeToggle";
import { Reliability } from "@/components/layout/Reliability";
import { PrivacyControls } from "@/components/PrivacyControls";
import { useApi } from "@/lib/hooks";
import { isStaticEducation, type HealthResponse } from "@/lib/api";
import { DISCLAIMER } from "@/lib/labels";
import { SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";

// Compile-time switch: Next inlines both values, so a default public static build
// folds this to false and drops the private atlas copy from its layout chunk.
const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

type NavItem = { href: string; label: string; icon: typeof Bone; match?: string };
type NavGroup = { label: string; items: NavItem[] };

const FULL_NAV: NavGroup[] = [
  {
    label: "Home",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/search", label: "Search", icon: Search },
    ],
  },
  {
    label: "Explore",
    items: [
      { href: "/anatomy", label: "Anatomy Explorer", icon: Bone },
      { href: "/reference", label: "Reference images", icon: Layers },
      { href: "/workspace", label: "Imaging Workspace", icon: ScanLine },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/learn", label: "Learn", icon: GraduationCap },
      { href: "/educators", label: "For educators", icon: Users },
    ],
  },
  {
    label: "Research",
    items: [
      { href: "/datasets", label: "Dataset Library", icon: Database },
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
      { href: "/feedback", label: "Feedback", icon: MessageSquare },
    ],
  },
];

/**
 * The static educational edition ships its self-contained public routes only.
 * Runtime research tools, documentation and the private owner console are not
 * part of that build and are removed from its navigation.
 */
const STATIC_NAV: NavGroup[] = [
  {
    label: "Home",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/search", label: "Search", icon: Search },
    ],
  },
  {
    label: "Explore",
    items: [
      { href: "/anatomy", label: "Anatomy Explorer", icon: Bone },
      { href: "/reference", label: "Reference images", icon: Layers },
      { href: "/workspace", label: "Imaging Workspace", icon: ScanLine },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/learn", label: "Learn", icon: GraduationCap },
      { href: "/educators", label: "For educators", icon: Users },
    ],
  },
  {
    label: "Research",
    items: [
      { href: "/compare", label: "Model Comparison", icon: GitCompareArrows },
      { href: "/#methods", label: "Methods & limitations", icon: BookOpen, match: "/#methods" },
      { href: "/#regions", label: "Imaging availability", icon: Layers, match: "/#regions" },
    ],
  },
  {
    label: "Project",
    items: [
      { href: "/about", label: "About & methods", icon: Info },
      { href: "/feedback", label: "Feedback", icon: MessageSquare },
      { href: "/about#accessibility", label: "Accessibility", icon: ShieldCheck, match: "/#accessibility" },
      { href: "/about#privacy", label: "Privacy", icon: ShieldCheck, match: "/#privacy" },
    ],
  },
];

function navGroupsFor(staticMode: boolean): NavGroup[] {
  const base = staticMode ? STATIC_NAV : FULL_NAV;
  if (!ATLAS_ENABLED) return base;
  return base.map((group) => {
    if (group.label !== "Explore") return group;
    const items = [...group.items];
    items.splice(Math.min(2, items.length), 0, { href: "/atlas", label: "Slice atlas", icon: Layers });
    return { ...group, items };
  });
}

const COLLAPSE_KEY = "orthoscope-nav-collapsed";

function isActive(pathname: string, item: NavItem): boolean {
  if (item.href.includes("#")) return false;
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({
  pathname,
  onNavigate,
  staticMode,
  collapsed = false,
  onToggleCollapse,
}: {
  pathname: string;
  onNavigate?: () => void;
  staticMode: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const health = useApi<HealthResponse>("/api/health");
  const online = Boolean(health.data) && !health.error;
  const mode = health.data?.mode ?? "demo";
  const navGroups = navGroupsFor(staticMode);
  const staticStatus = staticMode ? "Static education edition" : online ? (mode === "research" ? "API · research mode" : "API · public demo") : "API offline";

  return (
    <div className="flex h-full flex-col">
      <div className={clsx("flex h-[52px] items-center border-b border-white/[0.08]", collapsed ? "justify-center px-2" : "gap-2.5 px-4")}>
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5" title="OrthoScope — Interactive Musculoskeletal Imaging">
          <Logo size={collapsed ? 30 : 32} />
          {!collapsed && <Wordmark />}
        </Link>
        {!collapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse navigation"
            title="Collapse navigation"
            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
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
          className="mx-auto mt-2 inline-flex h-9 w-9 items-center justify-center rounded text-sidebar-muted hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <PanelLeftOpen size={15} aria-hidden />
        </button>
      )}

      <nav aria-label="Primary" className="scroll-thin flex-1 overflow-y-auto px-2 py-3">
        {navGroups.map((group) => (
          <div key={group.label} className="mb-3 last:mb-0">
            {!collapsed && (
              <div className="mb-1.5 px-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted">{group.label}</div>
            )}
            <ul className="space-y-px">
              {group.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "relative flex items-center rounded text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal",
                        collapsed ? "h-10 justify-center" : "gap-2.5 px-2.5 py-[7px]",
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
            <span
              title={staticMode ? "Static education edition" : online ? staticStatus : "API offline"}
              className={clsx("mt-1 inline-block h-1.5 w-1.5 rounded-full", staticMode || online ? "bg-teal" : "bg-danger")}
              aria-hidden
            />
          </div>
        ) : (
          <>
            <div className="px-1.5 font-mono text-[10px] leading-relaxed text-sidebar-muted">
              <div className="flex items-center gap-2">
                <span className={clsx("inline-block h-1.5 w-1.5 rounded-full", staticMode || online ? "bg-teal" : "bg-danger")} aria-hidden />
                <span className="font-semibold uppercase tracking-[0.08em] text-sidebar-text">{staticStatus}</span>
              </div>
              {staticMode ? (
                <div className="mt-1 pl-3.5">No server · no accounts · education only</div>
              ) : health.data ? (
                <div className="mt-1 pl-3.5">
                  v{health.data.version} · {health.data.datasets_available} dataset{health.data.datasets_available === 1 ? "" : "s"} · {health.data.experiments_completed} run{health.data.experiments_completed === 1 ? "" : "s"}
                </div>
              ) : (
                <div className="mt-1 flex items-start gap-1.5 pl-3.5">
                  <WifiOff size={11} className="mt-0.5 shrink-0" aria-hidden />
                  <span>Demo API offline. Try again shortly.</span>
                </div>
              )}
            </div>
            <div className="mt-3 px-1">
              <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-sidebar-muted">Interface mode</div>
              <ModeToggle variant="sidebar" />
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Link
                href="/feedback"
                onClick={onNavigate}
                className="inline-flex min-h-9 flex-1 items-center gap-1.5 rounded border border-white/10 px-2.5 py-1.5 text-xs font-medium text-sidebar-text hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                <MessageSquare size={13} aria-hidden /> Feedback
              </Link>
              <ThemeToggle variant="sidebar" />
            </div>
            <div className="mt-2.5 px-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-sidebar-muted">
              {staticMode ? "Static educational edition · not a medical device" : "Research prototype · not a medical device"}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const staticMode = isStaticEducation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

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

  // Keep keyboard focus inside the open mobile drawer.
  const trapFocus = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const root = drawerRef.current;
    if (!root) return;
    const focusables = Array.from(
      root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  const asideWidth = collapsed ? "w-[60px]" : "w-[232px]";
  const surfaceLabel = pathname === "/" ? "overview" : pathname.split("/")[1] || "overview";

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className={clsx("fixed inset-y-0 left-0 z-40 hidden bg-sidebar transition-[width] duration-150 lg:block", asideWidth)} aria-label="Sidebar">
        <SidebarContent pathname={pathname} staticMode={staticMode} collapsed={collapsed} onToggleCollapse={toggleCollapse} />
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
          className="inline-flex h-10 w-10 items-center justify-center rounded border border-line text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <Menu size={17} aria-hidden />
        </button>
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <Logo size={26} />
          <span className="truncate font-display text-[15px] font-semibold text-ink">OrthoScope</span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/search"
            aria-label="Search OrthoScope"
            className="inline-flex h-10 w-10 items-center justify-center rounded border border-line text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <Search size={16} aria-hidden />
          </Link>
          <ThemeToggle variant="topbar" />
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          id="mobile-navigation"
          onKeyDown={trapFocus}
        >
          <button type="button" aria-label="Close navigation menu" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-black/55" tabIndex={-1} />
          <div ref={drawerRef} className="absolute inset-y-0 left-0 flex w-[280px] max-w-[88vw] flex-col bg-sidebar shadow-2xl">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={close}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 text-sidebar-text hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <X size={15} aria-hidden />
            </button>
            <SidebarContent pathname={pathname} onNavigate={close} staticMode={staticMode} />
          </div>
        </div>
      )}

      <div className={clsx("transition-[padding] duration-150", collapsed ? "lg:pl-[60px]" : "lg:pl-[232px]")}>
        {/* py-3 on phones keeps the workspace scan near the top; roomier padding on larger screens. */}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-3 focus:outline-none sm:px-6 sm:py-4 lg:px-8 lg:py-6">
          <Reliability />
          {children}
          <footer className="mt-12 border-t border-line pb-2 pt-4 text-[11.5px] leading-relaxed text-muted">
            <p className="max-w-4xl">
              <span className="font-semibold text-ink">{staticMode ? "Educational edition · Not a medical device." : "Research prototype · Not a medical device."}</span>{" "}
              {DISCLAIMER}
            </p>
            <nav aria-label="Footer" className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
              {staticMode ? (
                <>
                  <Link href="/workspace" className="font-medium text-ink hover:text-accent hover:underline">
                    Imaging Workspace
                  </Link>
                  <Link href="/learn" className="hover:text-accent hover:underline">
                    Learn
                  </Link>
                  <Link href="/anatomy" className="hover:text-accent hover:underline">
                    Anatomy Explorer
                  </Link>
                  <Link href="/reference" className="hover:text-accent hover:underline">
                    Reference images
                  </Link>
                  <Link href="/search" className="hover:text-accent hover:underline">
                    Search
                  </Link>
                  <Link href="/educators" className="hover:text-accent hover:underline">
                    For educators
                  </Link>
                  <Link href="/compare" className="hover:text-accent hover:underline">
                    Model Comparison
                  </Link>
                  <Link href="/#regions" className="hover:text-accent hover:underline">
                    Imaging availability
                  </Link>
                  <Link href="/#methods" className="hover:text-accent hover:underline">
                    Methods &amp; limitations
                  </Link>
                  <Link href="/about" className="hover:text-accent hover:underline">
                    About &amp; methods
                  </Link>
                  <Link href="/about#accessibility" className="hover:text-accent hover:underline">
                    Accessibility
                  </Link>
                  <Link href="/about#credits" className="hover:text-accent hover:underline">
                    Image credits
                  </Link>
                  <Link href="/feedback" className="hover:text-accent hover:underline">
                    Feedback
                  </Link>
                  <Link href="/about#privacy" className="hover:text-accent hover:underline">
                    Privacy
                  </Link>
                </>
              ) : (
                <>
                  {ATLAS_ENABLED && (
                    <Link href="/atlas" className="font-medium text-ink hover:text-accent hover:underline">
                      Slice atlas (owner preview)
                    </Link>
                  )}
                  <Link href="/reference" className="font-medium text-ink hover:text-accent hover:underline">
                    Reference images
                  </Link>
                  <Link href="/about" className="font-medium text-ink hover:text-accent hover:underline">
                    About this project
                  </Link>
                  <Link href="/docs?doc=methodology" className="hover:text-accent hover:underline">
                    Methodology
                  </Link>
                  <Link href="/docs?doc=validation" className="hover:text-accent hover:underline">
                    Limitations
                  </Link>
                  <Link href="/about#privacy" className="hover:text-accent hover:underline">
                    Privacy
                  </Link>
                  <Link href="/glossary" className="hover:text-accent hover:underline">
                    Glossary
                  </Link>
                  <Link href="/feedback" className="hover:text-accent hover:underline">
                    Feedback
                  </Link>
                </>
              )}
            </nav>
            <details className="mt-2 max-w-3xl">
              <summary className="inline-flex min-h-8 cursor-pointer items-center font-mono text-[10.5px] text-faint hover:text-ink">
                Privacy &amp; analytics
              </summary>
              <div className="mt-1.5 rounded border border-line bg-surface px-3 py-2.5">
                <PrivacyControls showToggle />
              </div>
            </details>
            <p className="mt-2 font-mono text-[10.5px] leading-relaxed text-faint">
              OrthoScope {SITE_VERSION} · updated {SITE_LAST_UPDATED} · interactive musculoskeletal imaging · public reference images and simulated knee MRI · no patient uploads · no diagnoses · no cookies or personal tracking
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
