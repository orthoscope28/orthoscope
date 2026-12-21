import { clsx } from "clsx";
import type { ReactNode } from "react";

const TONE_RULE: Record<string, string> = {
  blue: "border-ink/70",
  teal: "border-teal",
  amber: "border-warn",
  violet: "border-violet",
  neutral: "border-line-strong",
};

const TONE_TEXT: Record<string, string> = {
  blue: "text-ink",
  teal: "text-teal",
  amber: "text-warn",
  violet: "text-violet",
  neutral: "text-muted",
};

/**
 * Ledger-style figure: a top rule, a small mono label, a large serif value.
 * No card chrome, so figures read as one continuous data strip.
 */
export function StatCard({ label, value, hint, icon, tone = "teal", className }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "blue" | "teal" | "amber" | "violet" | "neutral"; className?: string }) {
  return (
    <div className={clsx("border-t-2 pt-2.5", TONE_RULE[tone], className)}>
      <div className="flex items-center gap-1.5 text-faint">
        {icon && <span className={clsx("shrink-0", TONE_TEXT[tone])}>{icon}</span>}
        <span className="rule-label truncate">{label}</span>
      </div>
      <div className="tnum mt-1.5 font-display text-[30px] font-semibold leading-none tracking-tight text-ink">{value}</div>
      {hint && <div className="mt-1.5 text-[11.5px] leading-snug text-muted">{hint}</div>}
    </div>
  );
}
