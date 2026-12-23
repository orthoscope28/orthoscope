"use client";

import { clsx } from "clsx";

export interface TabOption {
  id: string;
  label: string;
  disabled?: boolean;
  title?: string;
  count?: number;
  tourId?: string;
}

export function SegmentedTabs({ tabs, value, onChange, ariaLabel, size = "md", className }: { tabs: TabOption[]; value: string; onChange: (id: string) => void; ariaLabel: string; size?: "sm" | "md"; className?: string }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={clsx("inline-flex flex-wrap rounded-lg border border-line bg-surface2 p-0.5", className)}>
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-tour={tab.tourId}
            disabled={tab.disabled}
            title={tab.title}
            onClick={() => onChange(tab.id)}
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-[13px]",
              active ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink",
            )}
          >
            {tab.label}
            {typeof tab.count === "number" && <span className="tnum rounded-full bg-surface3 px-1.5 text-[10px] text-muted">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
