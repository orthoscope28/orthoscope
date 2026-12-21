"use client";

import { clsx } from "clsx";

/** Categorical series colors readable on light and dark chart surfaces. */
export const CHART_COLORS = ["#2563eb", "#0d9488", "#d97706", "#7c3aed", "#db2777", "#0284c7", "#65a30d", "#dc2626"];

export const AXIS_TICK = { fill: "var(--chart-text)", fontSize: 11 };
export const AXIS_LINE = { stroke: "var(--chart-axis)" };
export const GRID_PROPS = { stroke: "var(--chart-grid)", strokeDasharray: "3 3", vertical: false } as const;

export interface TooltipEntry {
  name?: string | number;
  value?: number | string | null;
  color?: string;
  dataKey?: string | number;
}

export function ChartTooltip({
  active,
  payload,
  label,
  digits = 3,
  labelPrefix = "",
  valueSuffix = "",
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  digits?: number;
  labelPrefix?: string;
  valueSuffix?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      {label !== undefined && label !== null && <div className="mb-1 font-semibold text-ink">{labelPrefix}{label}</div>}
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 shrink-0 rounded-sm" style={{ background: p.color ?? "var(--accent)" }} aria-hidden />
            <span className="text-muted">{p.name}</span>
            <span className="tnum ml-auto pl-4 font-mono text-ink">
              {typeof p.value === "number" ? `${p.value.toFixed(digits)}${valueSuffix}` : p.value ?? "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface LegendItem {
  label: string;
  color: string;
  muted?: boolean;
}

export function LegendChips({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={clsx("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted", className)}>
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: item.color }} aria-hidden />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Chart area with fixed responsive height. */
export function ChartBox({ height = 260, children, label }: { height?: number; children: React.ReactNode; label?: string }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      {children}
    </div>
  );
}
