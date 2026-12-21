import { clsx } from "clsx";
import type { ReactNode } from "react";

const TONE_ICON: Record<string, string> = {
  blue: "bg-accent-soft text-accent",
  teal: "bg-teal-soft text-teal",
  amber: "bg-warn-soft text-warn",
  violet: "bg-violet-soft text-violet",
  neutral: "bg-surface3 text-muted",
};

export function StatCard({ label, value, hint, icon, tone = "blue", className }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "blue" | "teal" | "amber" | "violet" | "neutral"; className?: string }) {
  return (
    <div className={clsx("flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-4 card-shadow", className)}>
      {icon && <div className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", TONE_ICON[tone])}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{label}</div>
        <div className="tnum mt-1 text-[26px] font-semibold leading-none tracking-tight text-ink">{value}</div>
        {hint && <div className="mt-1.5 text-xs leading-snug text-muted">{hint}</div>}
      </div>
    </div>
  );
}
