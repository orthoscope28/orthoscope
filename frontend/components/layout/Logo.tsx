export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="OrthoScope Research logo" className="shrink-0">
      <rect width="64" height="64" rx="14" fill="#0f2a44" />
      <circle cx="32" cy="32" r="20" fill="none" stroke="#2dd4bf" strokeWidth="3" />
      <circle cx="32" cy="32" r="11" fill="none" stroke="#60a5fa" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="3.2" fill="#e2e8f0" />
      <path d="M32 6v10M32 48v10M6 32h10M48 32h10" stroke="#93c5fd" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M22 32c4-7 12-9 20-9" fill="none" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 5" />
    </svg>
  );
}
