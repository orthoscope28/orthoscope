import type { ReactNode } from "react";

/** Editorial page heading: mono eyebrow, serif display title, muted summary. */
export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-3 border-b border-line pb-3 sm:mb-6 sm:pb-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          {eyebrow && <div className="eyebrow mb-2 hidden sm:block">{eyebrow}</div>}
          <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[36px]">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
