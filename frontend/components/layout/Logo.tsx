/**
 * OrthoScope wordmark: a scope ring with a vertical bone axis and tick marks.
 * Rendered on a dark charcoal square, echoing the imaging canvas.
 */
export function Logo({ size = 36, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  const plate = tone === "dark" ? "#141817" : "#fbfaf7";
  const ink = tone === "dark" ? "#e7ece9" : "#1b1e1d";
  const accent = tone === "dark" ? "#6cc4b6" : "#0f5f58";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="OrthoScope logo" className="shrink-0">
      <rect width="64" height="64" rx="6" fill={plate} />
      <circle cx="32" cy="32" r="19" fill="none" stroke={accent} strokeWidth="2.4" />
      <circle cx="32" cy="32" r="6.5" fill="none" stroke={ink} strokeWidth="1.8" />
      <path d="M32 5v12M32 47v12" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M27 17h10M27 47h10" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9 32h7M48 32h7" stroke={accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ tone = "dark", compact = false }: { tone?: "dark" | "light"; compact?: boolean }) {
  const ink = tone === "dark" ? "text-white" : "text-ink";
  if (compact) return <span className={`font-display text-[17px] font-semibold tracking-tight ${ink}`}>OrthoScope</span>;
  return (
    <span className="min-w-0 leading-tight">
      <span className={`block font-display text-[17px] font-semibold tracking-tight ${ink}`}>OrthoScope</span>
      <span className="block font-mono text-[9.5px] font-medium uppercase tracking-[0.16em] text-sidebar-muted">Interactive imaging</span>
    </span>
  );
}
