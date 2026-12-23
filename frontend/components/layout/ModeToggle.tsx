"use client";

import { clsx } from "clsx";
import { BookOpen, Microscope } from "lucide-react";
import { useUiMode, type UiMode } from "@/lib/uiMode";
import { track } from "@/lib/analytics";

/**
 * Switches between Explore mode (plain wording, guided help) and Research mode
 * (dataset, preprocessing, model and provenance detail). The current case, slice,
 * plane and view are not changed.
 */
export function ModeToggle({ variant = "sidebar", surface = "overview" }: { variant?: "sidebar" | "topbar"; surface?: string }) {
  const [mode, setMode] = useUiMode();
  const change = (next: UiMode) => {
    if (next === mode) return;
    setMode(next);
    track("mode_changed", surface as never, { mode: next });
  };
  const options: Array<{ id: UiMode; label: string; icon: typeof BookOpen; title: string }> = [
    { id: "explore", label: "Explore", icon: BookOpen, title: "Explore mode: simple wording, guided explanations, fewer technical details" },
    { id: "research", label: "Research", icon: Microscope, title: "Research mode: dataset, preprocessing, model and provenance details" },
  ];
  const dark = variant === "sidebar";
  return (
    <div
      role="group"
      aria-label="Interface mode"
      className={clsx(
        "grid grid-cols-2 gap-1 rounded-md p-1",
        dark ? "border border-white/10 bg-white/[0.03]" : "border border-line bg-surface2",
      )}
    >
      {options.map((opt) => {
        const active = mode === opt.id;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => change(opt.id)}
            aria-pressed={active}
            title={opt.title}
            className={clsx(
              "inline-flex min-h-8 items-center justify-center gap-1.5 rounded px-2 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1",
              active
                ? dark
                  ? "bg-teal text-[#07110f]"
                  : "bg-teal text-[#07110f]"
                : dark
                  ? "text-sidebar-text hover:bg-white/[0.06] hover:text-white"
                  : "text-muted hover:bg-surface hover:text-ink",
              "focus-visible:outline-teal",
            )}
          >
            <Icon size={13} aria-hidden />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
