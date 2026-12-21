import { clsx } from "clsx";
import { CircleAlert, CircleCheck, FlaskConical, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export type CalloutTone = "info" | "warn" | "danger" | "success" | "neutral" | "violet";

const STYLES: Record<CalloutTone, { box: string; icon: string }> = {
  info: { box: "border-accent/25 bg-accent-soft", icon: "text-accent" },
  warn: { box: "border-warn/30 bg-warn-soft", icon: "text-warn" },
  danger: { box: "border-danger/30 bg-danger-soft", icon: "text-danger" },
  success: { box: "border-success/30 bg-success-soft", icon: "text-success" },
  neutral: { box: "border-line bg-surface2", icon: "text-muted" },
  violet: { box: "border-violet/25 bg-violet-soft", icon: "text-violet" },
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
    <div role={tone === "danger" || tone === "warn" ? "note" : undefined} className={clsx("flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed text-ink", STYLES[tone].box, className)}>
      <span className={clsx("mt-0.5 shrink-0", STYLES[tone].icon)}>{icon ?? <Icon size={16} aria-hidden />}</span>
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={clsx(title && "mt-0.5", "text-ink/90")}>{children}</div>}
      </div>
    </div>
  );
}
