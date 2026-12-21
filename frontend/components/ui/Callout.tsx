import { clsx } from "clsx";
import { CircleAlert, CircleCheck, FlaskConical, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export type CalloutTone = "info" | "warn" | "danger" | "success" | "neutral" | "violet";

/* Left-rule notes instead of boxed alerts. */
const STYLES: Record<CalloutTone, { box: string; icon: string }> = {
  info: { box: "border-l-accent bg-accent-soft/60", icon: "text-accent" },
  warn: { box: "border-l-warn bg-warn-soft/60", icon: "text-warn" },
  danger: { box: "border-l-danger bg-danger-soft/60", icon: "text-danger" },
  success: { box: "border-l-success bg-success-soft/60", icon: "text-success" },
  neutral: { box: "border-l-line-strong bg-surface2", icon: "text-muted" },
  violet: { box: "border-l-violet bg-violet-soft/60", icon: "text-violet" },
};

const ICONS: Record<CalloutTone, typeof Info> = {
  info: Info,
  warn: TriangleAlert,
  danger: ShieldAlert,
  success: CircleCheck,
  neutral: FlaskConical,
  violet: CircleAlert,
};

export function Callout({ tone = "info", title, children, className, icon }: { tone?: CalloutTone; title?: ReactNode; children?: ReactNode; className?: string; icon?: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div role={tone === "danger" || tone === "warn" ? "note" : undefined} className={clsx("flex gap-2.5 rounded-r border-l-[3px] px-3.5 py-2.5 text-[13px] leading-relaxed text-ink", STYLES[tone].box, className)}>
      <span className={clsx("mt-0.5 shrink-0", STYLES[tone].icon)}>{icon ?? <Icon size={15} aria-hidden />}</span>
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={clsx(title && "mt-0.5", "text-ink/90")}>{children}</div>}
      </div>
    </div>
  );
}
