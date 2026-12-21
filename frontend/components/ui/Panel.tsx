import { clsx } from "clsx";
import type { ReactNode } from "react";

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
  id,
  padded = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
  padded?: boolean;
}) {
  return (
    <section id={id} className={clsx("rounded-xl border border-line bg-surface card-shadow", className)}>
      {(title || subtitle || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold leading-5 text-ink">{title}</h2>}
            {subtitle && <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={clsx(padded && "px-4 py-4 sm:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}
