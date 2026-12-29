"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { ArrowUpRight, Menu, MessageSquare, Search, X } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ModeToggle } from "@/components/layout/ModeToggle";
import { Reliability } from "@/components/layout/Reliability";
import { PrivacyControls } from "@/components/PrivacyControls";
import { isStaticEducation } from "@/lib/api";
import { DISCLAIMER } from "@/lib/labels";
import { SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";

// Compile-time switch: Next inlines both values, so a default public static build
// folds this to false and drops the private atlas copy completely.
const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

const INSTAGRAM_URL = "https://www.instagram.com/orthoscopeai/";

type PrimaryLink = { href: string; label: string; match: string[] };

const PRIMARY: PrimaryLink[] = [
  { href: "/explore", label: "Explore", match: ["/explore", "/reference", "/anatomy", "/atlas"] },
  { href: "/compare", label: "Compare", match: ["/compare"] },
  { href: "/cases", label: "Cases", match: ["/cases"] },
  { href: "/learn", label: "Learn", match: ["/learn", "/educators"] },
  { href: "/research", label: "Research", match: ["/research", "/datasets", "/experiments", "/registry", "/validation", "/docs", "/glossary", "/workspace"] },
  { href: "/about", label: "About", match: ["/about", "/feedback"] },
];

type FooterGroup = { label: string; links: Array<{ href: string; label: string; external?: boolean }> };

function footerGroups(staticMode: boolean): FooterGroup[] {
  const explore: FooterGroup = {
    label: "Explore",
    links: [
      { href: "/explore", label: "Explore images" },
      { href: "/compare", label: "Compare views" },
      { href: "/reference", label: "Reference gallery" },
      { href: "/cases", label: "Documented cases" },
      { href: "/anatomy", label: "Anatomy Explorer" },
      ...(ATLAS_ENABLED && !staticMode ? [{ href: "/atlas", label: "Slice atlas (owner preview)" }] : []),
    ],
  };
  const learn: FooterGroup = {
    label: "Learn",
    links: [
      { href: "/learn", label: "Lessons & daily challenge" },
      { href: "/educators", label: "For educators" },
      { href: "/workspace", label: "Imaging Workspace" },
      { href: "/glossary", label: "Glossary" },
    ],
  };
  const research: FooterGroup = staticMode
    ? {
        label: "Research",
        links: [
          { href: "/compare", label: "Compare views" },
          { href: "/#methods", label: "Methods & limitations" },
        ],
      }
    : {
        label: "Research",
        links: [
          { href: "/research", label: "Research hub" },
          { href: "/research/model-comparison", label: "Model comparison" },
          { href: "/datasets", label: "Datasets" },
          { href: "/experiments", label: "Experiments" },
          { href: "/registry", label: "Model registry" },
          { href: "/validation", label: "Validation" },
          { href: "/docs", label: "Documentation" },
        ],
      };
  const about: FooterGroup = {
    label: "About",
    links: [
      { href: "/about", label: "About OrthoScope" },
      { href: "/about#credits", label: "Sources & credits" },
      { href: "/about#privacy", label: "Privacy" },
      { href: "/about#accessibility", label: "Accessibility" },
      { href: "/feedback", label: "Feedback" },
      { href: INSTAGRAM_URL, label: "Instagram", external: true },
    ],
  };
  return [explore, learn, research, about];
}

function isActive(pathname: string, item: PrimaryLink): boolean {
  if (item.href === "/") return pathname === "/";
  return item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

function NavLinks({ pathname, onNavigate, className }: { pathname: string; onNavigate?: () => void; className?: string }) {
  return (
    <ul className={clsx("flex items-center gap-0.5", className)}>
      {PRIMARY.map((item) => {
        const active = isActive(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "relative inline-flex min-h-10 items-center rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                active ? "text-ink" : "text-muted hover:bg-surface2 hover:text-ink",
              )}
            >
              {item.label}
              {active ? <span className="absolute inset-x-3 -bottom-[15px] h-[2px] bg-teal lg:block" aria-hidden /> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const staticMode = isStaticEducation();
  const [open, setOpen] = useState(false);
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

  const groups = footerGroups(staticMode);

  return (
    <div className="min-h-screen bg-bg">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-bg/92 backdrop-blur supports-[backdrop-filter]:bg-bg/85">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-2 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal" title="OrthoScope — Interactive medical imaging">
            <Logo size={28} />
            <span className="font-display text-[17px] font-semibold tracking-tight text-ink">OrthoScope</span>
          </Link>

          <nav aria-label="Primary" className="ml-5 hidden lg:block">
            <NavLinks pathname={pathname} />
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search OrthoScope"
              title="Search"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <Search size={16} aria-hidden />
            </Link>
            <div className="hidden lg:block">
              <ModeToggle variant="topbar" />
            </div>
            <ThemeToggle variant="topbar" />
            <Link
              href="/feedback"
              className="ml-1 hidden min-h-10 items-center gap-1.5 rounded-md border border-line px-3 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal sm:inline-flex"
            >
              <MessageSquare size={13} aria-hidden /> Feedback
            </Link>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={open}
              aria-controls="mobile-navigation"
              className="ml-1 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal lg:hidden"
            >
              <Menu size={18} aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {open ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          id="mobile-navigation"
          onKeyDown={trapFocus}
        >
          <button type="button" aria-label="Close navigation menu" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-black/55" tabIndex={-1} />
          <div ref={drawerRef} className="absolute inset-y-0 right-0 flex w-[320px] max-w-[90vw] flex-col overflow-y-auto border-l border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="flex items-center gap-2">
                <Logo size={26} />
                <span className="font-display text-[16px] font-semibold text-ink">OrthoScope</span>
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={close}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                <X size={17} aria-hidden />
              </button>
            </div>

            <nav aria-label="Mobile primary" className="px-3 py-3">
              <ul className="space-y-0.5">
                {PRIMARY.map((item) => {
                  const active = isActive(pathname, item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={close}
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          "flex min-h-12 items-center justify-between rounded-md px-3 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                          active ? "bg-ink text-bg" : "text-ink hover:bg-surface2",
                        )}
                      >
                        {item.label}
                        {active ? <span className="h-1.5 w-1.5 rounded-full bg-[#5eead4]" aria-hidden /> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex items-center gap-2">
                <Link href="/feedback" onClick={close} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-line px-3 text-[12.5px] font-medium text-ink">
                  <MessageSquare size={13} aria-hidden /> Feedback
                </Link>
                <Link href="/search" onClick={close} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-line px-3 text-[12.5px] font-medium text-ink">
                  <Search size={13} aria-hidden /> Search
                </Link>
              </div>
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Detail level</div>
                <ModeToggle variant="topbar" />
              </div>
            </nav>

            <div className="mt-auto border-t border-line px-4 py-3">
              <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                {groups.map((group) => (
                  <div key={group.label}>
                    <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-faint">{group.label}</div>
                    <ul className="mt-1.5 space-y-0.5">
                      {group.links.map((l) => (
                        <li key={l.href}>
                          {l.external ? (
                            <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-[12px] text-muted hover:text-accent">
                                {l.label} <ArrowUpRight size={10} aria-hidden />
                              </a>
                          ) : (
                            <Link href={l.href} onClick={close} className="inline-flex min-h-8 items-center text-[12px] text-muted hover:text-accent">
                              {l.label}
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main */}
      <div>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-5 focus:outline-none sm:px-6 sm:py-6 lg:px-8 lg:py-7">
          <Reliability />
          {children}

          <footer className="mt-14 border-t border-line pb-4 pt-6">
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
              <div className="min-w-0">
                <Link href="/" className="inline-flex items-center gap-2">
                  <Logo size={26} />
                  <span className="font-display text-[16px] font-semibold text-ink">OrthoScope</span>
                </Link>
                <p className="mt-2 max-w-xs text-[12px] leading-relaxed text-muted">
                  Understand what you are looking at in a medical image. Real public images, clear explanations, honest limits.
                </p>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.09em] text-faint">
                  {staticMode ? "Educational edition" : "Education & research"} · not a medical device
                </p>
              </div>
              {groups.map((group) => (
                <div key={group.label} className="min-w-0">
                  <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-faint">{group.label}</div>
                  <ul className="mt-2 space-y-0.5">
                    {group.links.map((l) => (
                      <li key={l.href}>
                        {l.external ? (
                          <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-[12px] text-muted hover:text-accent hover:underline">
                            {l.label} <ArrowUpRight size={10} aria-hidden />
                          </a>
                        ) : (
                          <Link href={l.href} className="inline-flex min-h-8 items-center text-[12px] text-muted hover:text-accent hover:underline">
                            {l.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-7 border-t border-line pt-3">
              <p className="max-w-4xl text-[11.5px] leading-relaxed text-muted">
                <span className="font-semibold text-ink">{staticMode ? "Educational edition · Not a medical device." : "Research prototype · Not a medical device."}</span> {DISCLAIMER}
              </p>
              <details className="mt-1.5 max-w-3xl">
                <summary className="inline-flex min-h-8 cursor-pointer items-center font-mono text-[10.5px] text-faint hover:text-ink">
                  Privacy &amp; analytics
                </summary>
                <div className="mt-1.5 rounded-md border border-line bg-surface px-3 py-2.5">
                  <PrivacyControls showToggle />
                </div>
              </details>
              <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-faint">
                OrthoScope {SITE_VERSION} · updated {SITE_LAST_UPDATED} · no patient uploads · no diagnoses · no cookies or personal tracking
              </p>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
