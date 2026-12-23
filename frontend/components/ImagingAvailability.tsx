import Link from "next/link";
import { clsx } from "clsx";
import { ArrowUpRight, CheckCircle2, CircleDashed } from "lucide-react";
import {
  AVAILABLE_REGIONS,
  IMAGING_CATEGORIES,
  IMAGING_REGIONS,
  REFERENCE_ONLY_REGIONS,
} from "@/lib/imagingAvailability";

const STATE_STYLES: Record<string, string> = {
  available: "border-teal/60 bg-teal-soft text-ink",
  none_public: "border-line bg-surface text-muted",
  reference: "border-line bg-surface text-muted",
};

/**
 * Honest overview of what imaging exists in the public edition, by category and
 * region. The counts are static because the public content set is fixed; the
 * homepage also shows live counts loaded from the API.
 */
export function ImagingAvailability({ compact = false }: { compact?: boolean }) {
  return (
    <section aria-labelledby="imaging-availability-heading" className="space-y-4">
      <div>
        <div className="eyebrow mb-1">Imaging availability</div>
        <h2 id="imaging-availability-heading" className="font-display text-[22px] font-semibold leading-snug text-ink sm:text-[26px]">
          What you can image now, and what is still reference only
        </h2>
        <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted">
          <span className="font-medium text-ink">
            {AVAILABLE_REGIONS.length} imaging region with viewable images ({AVAILABLE_REGIONS.map((r) => r.name).join(", ")}: {AVAILABLE_REGIONS[0]?.modality}).
          </span>{" "}
          {REFERENCE_ONLY_REGIONS.length} prioritized regions are reference only. No real CT, MRI or X-ray images and no public
          bone models are included yet: rights clearance and qualified-reader review come first.
        </p>
      </div>

      <ul className={clsx("grid gap-px overflow-hidden rounded-md border border-line bg-line", compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3")}>
        {IMAGING_CATEGORIES.map((cat) => (
          <li key={cat.id} className="bg-surface px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-ink">{cat.label}</h3>
              <span
                className={clsx(
                  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em]",
                  STATE_STYLES[cat.state],
                )}
              >
                {cat.state === "available" ? <CheckCircle2 size={10} aria-hidden /> : <CircleDashed size={10} aria-hidden />}
                {cat.state === "available" ? "Available" : cat.state === "none_public" ? "None yet" : "Reference"}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{cat.detail}</p>
          </li>
        ))}
      </ul>

      <details className="rounded-md border border-line bg-surface px-4 py-3" open={!compact}>
        <summary className="flex min-h-9 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
          <span>Prioritized regions ({IMAGING_REGIONS.length})</span>
          <span className="text-[11.5px] font-normal text-muted">Knee available · {REFERENCE_ONLY_REGIONS.length} reference only</span>
        </summary>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {IMAGING_REGIONS.map((region) => (
            <li key={region.id} className="flex items-start gap-2 rounded border border-line bg-surface2/50 px-2.5 py-2 text-[12px] leading-snug">
              <span
                className={clsx("mt-1 inline-block h-2 w-2 shrink-0 rounded-full", region.available ? "bg-teal" : "bg-faint")}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block font-medium text-ink">
                  {region.name}
                  {region.available ? <span className="ml-1.5 font-mono text-[10px] font-normal uppercase tracking-[0.06em] text-teal">available</span> : null}
                </span>
                <span className="block text-[11px] text-muted">{region.modality ?? "Reference only"}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Reference-only regions have anatomy entries in the explorer but no viewable image.{" "}
          <Link href="/anatomy?has_view=1" className="inline-flex min-h-8 items-center gap-1 font-medium text-accent hover:underline">
            See anatomy with available imaging <ArrowUpRight size={11} aria-hidden />
          </Link>
        </p>
      </details>
    </section>
  );
}
