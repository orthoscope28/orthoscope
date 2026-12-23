import { clsx } from "clsx";
import type { ReactNode } from "react";

/**
 * Flat, divider-led section container. Small radius (4–6 px), no shadow,
 * a thin rule under the heading instead of nested card chrome.
 */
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
    <section id={id} className={clsx("min-w-0 rounded-md border border-line bg-surface", className)}>
      {(title || subtitle || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-2.5 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[17px] font-semibold leading-snug text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={clsx(padded && "px-4 py-4 sm:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}
