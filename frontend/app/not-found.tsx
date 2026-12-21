import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal">404</div>
      <h1 className="mt-2 text-2xl font-semibold text-ink">This page does not exist</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        The address may be mistyped, or the experiment you are looking for has not been recorded. Use the navigation to open the Overview, Experiments or Imaging Workspace.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex h-9 items-center rounded-lg bg-[#2563eb] px-4 text-sm font-medium text-white hover:bg-[#1d4ed8]">
          Back to Overview
        </Link>
        <Link href="/experiments" className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface2">
          Browse experiments
        </Link>
      </div>
    </div>
  );
}
