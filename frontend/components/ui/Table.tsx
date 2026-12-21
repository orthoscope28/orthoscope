import { clsx } from "clsx";
import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";

export function TableWrap({ children, className, maxHeight }: { children: ReactNode; className?: string; maxHeight?: number }) {
  return (
    <div className={clsx("scroll-thin overflow-auto rounded-lg border border-line", className)} style={maxHeight ? { maxHeight } : undefined}>
      <table className="w-full min-w-max border-collapse text-left text-[13px]">{children}</table>
    </div>
  );
}

export function Thead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-10 bg-surface2 text-[11px] uppercase tracking-wide text-faint">{children}</thead>;
}

export function Th({ children, className, align = "left", sticky, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center"; sticky?: boolean }) {
  return (
    <th
      scope="col"
      className={clsx(
        "whitespace-nowrap border-b border-line px-3 py-2 font-semibold",
        align === "right" && "text-right",
        align === "center" && "text-center",
        sticky && "sticky left-0 z-20 bg-surface2",
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export function Td({ children, className, align = "left", sticky, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center"; sticky?: boolean }) {
  return (
    <td
      className={clsx(
        "border-b border-line/70 px-3 py-2 align-top text-ink",
        align === "right" && "tnum text-right",
        align === "center" && "text-center",
        sticky && "sticky left-0 z-[5] bg-surface",
        className,
      )}
      {...rest}
    >
      {children}
    </td>
  );
}

export function Tr({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={clsx("transition-colors hover:bg-surface2/70", className)}>{children}</tr>;
}

export function TableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-8 text-center text-[13px] text-muted">
        {children}
      </td>
    </tr>
  );
}
