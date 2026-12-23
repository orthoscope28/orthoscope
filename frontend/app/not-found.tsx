import Link from "next/link";
import { isStaticEducation } from "@/lib/api";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-teal">404 · Not found</div>
      <h1 className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink">This page does not exist</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        The address may be mistyped, or the experiment you are looking for has not been recorded. Start from the Overview, or jump to one of the main sections below.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex h-9 items-center rounded-md bg-ink px-4 text-sm font-medium text-bg hover:opacity-90">
          Back to Overview
        </Link>
        <Link href="/workspace" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface2">
          Imaging Workspace
        </Link>
        <Link href="/anatomy" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface2">
          Anatomy Explorer
        </Link>
        <Link
          href={isStaticEducation() ? "/#methods" : "/docs"}
          className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface2"
        >
          {isStaticEducation() ? "Methods & limitations" : "Documentation"}
        </Link>
      </div>
    </div>
  );
}
