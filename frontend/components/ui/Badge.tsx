import { clsx } from "clsx";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "blue" | "teal" | "amber" | "red" | "green" | "violet";

/* Quiet tags: a hairline border and coloured text, not filled pills. */
const TONE: Record<BadgeTone, string> = {
  neutral: "border-line-strong text-muted",
  blue: "border-line-strong text-ink",
  teal: "border-teal/50 text-teal",
  amber: "border-warn/50 text-warn",
  red: "border-danger/50 text-danger",
  green: "border-success/50 text-success",
  violet: "border-violet/50 text-violet",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: BadgeTone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded border bg-transparent px-1.5 py-px text-[10.5px] font-medium leading-4", TONE[tone], className)}>
      {children}
    </span>
  );
}
