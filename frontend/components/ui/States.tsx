"use client";

import { clsx } from "clsx";
import { Inbox, Lock, RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { ApiError } from "@/lib/api";

export function LoadingBlock({ label = "Loading data", rows = 3, className }: { label?: string; rows?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={clsx("space-y-2.5 py-1", className)}>
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-4 rounded" style={{ width: `${100 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx("flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface2 px-6 py-10 text-center", className)}>
      <div className="mb-2 text-faint">{icon ?? <Inbox size={22} aria-hidden />}</div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description && <div className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AccessNotice({ message, className }: { message?: string; className?: string }) {
  return (
    <div className={clsx("flex gap-3 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3.5 text-[13px] leading-relaxed text-ink", className)}>
      <Lock size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />
      <div>
        <div className="font-semibold">Restricted research data</div>
        <p className="mt-0.5 text-ink/90">
          {message ?? "This content belongs to a restricted research dataset. Access requires the authorized local research environment or a valid research token (X-Research-Token). Restricted images and per-exam data are never exposed to the public demonstration."}
        </p>
      </div>
    </div>
  );
}

export function ErrorPanel({ error, onRetry, title, className }: { error: ApiError | Error; onRetry?: () => void; title?: string; className?: string }) {
  const apiErr = error as ApiError;
  const isForbidden = apiErr?.status === 403 || apiErr?.code === "research_access_required";
  if (isForbidden) return <AccessNotice message={apiErr.message} className={className} />;
  return (
    <div role="alert" className={clsx("flex flex-wrap items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3.5 text-[13px] leading-relaxed text-ink", className)}>
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title ?? "This data could not be loaded"}</div>
        <div className="mt-0.5 text-ink/90">{error.message || "Unexpected error."}</div>
        {apiErr?.code && <div className="mt-1 font-mono text-[11px] text-muted">code: {apiErr.code}{typeof apiErr.status === "number" && apiErr.status > 0 ? ` · HTTP ${apiErr.status}` : ""}</div>}
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw size={13} aria-hidden /> Retry
        </Button>
      )}
    </div>
  );
}
