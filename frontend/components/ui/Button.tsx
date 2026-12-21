import { clsx } from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "subtle" | "danger";
type Size = "sm" | "md" | "icon";

const VARIANT: Record<Variant, string> = {
  primary: "border border-ink bg-ink text-surface hover:border-teal hover:bg-teal hover:text-white dark:border-teal dark:bg-teal dark:text-[#071210] dark:hover:bg-teal/85",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink hover:bg-surface2",
  ghost: "border border-transparent text-muted hover:bg-surface3 hover:text-ink",
  subtle: "border border-transparent bg-teal-soft text-teal hover:border-teal/40",
  danger: "border border-transparent bg-danger-soft text-danger hover:border-danger/40",
};

const SIZE: Record<Size, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5",
  md: "h-8 px-3 text-[13px] gap-1.5",
  icon: "h-8 w-8 text-sm",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children?: ReactNode;
}

export function Button({ variant = "secondary", size = "md", className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex items-center justify-center rounded font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
