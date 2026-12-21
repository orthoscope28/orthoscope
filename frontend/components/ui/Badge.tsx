import { clsx } from "clsx";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "blue" | "teal" | "amber" | "red" | "green" | "violet";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-surface3 text-muted border-line",
  blue: "bg-accent-soft text-accent border-transparent",
  teal: "bg-teal-soft text-teal border-transparent",
  amber: "bg-warn-soft text-warn border-transparent",
  red: "bg-danger-soft text-danger border-transparent",
  green: "bg-success-soft text-success border-transparent",
  violet: "bg-violet-soft text-violet border-transparent",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: BadgeTone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4", TONE[tone], className)}>
      {children}
    </span>
  );
}
