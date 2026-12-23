"use client";

import { useEffect, useState } from "react";
import { ImageIcon, ScanLine } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Callout } from "@/components/ui/Callout";
import { SyntheticBadge } from "@/components/ui/DomainBadges";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi } from "@/lib/hooks";
import type { ResearchCaseImagesResponse } from "@/lib/releaseTypes";

export interface RadiographViewerProps {
  caseId: string;
  datasetId?: string | null;
}

/**
 * Multi-view radiograph study viewer: an original-resolution image strip with a
 * fit-to-window toggle. No MRI plane controls, no slice stack and no depth slider.
 */
export function RadiographViewer({ caseId, datasetId }: RadiographViewerProps) {
  const res = useApi<ResearchCaseImagesResponse>(`/api/research-cases/${encodeURIComponent(caseId)}/images`);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fit, setFit] = useState<"fit" | "actual">("fit");

  useEffect(() => {
    setActiveIndex(0);
    setFit("fit");
  }, [caseId]);

  const data = res.data;
  const images = data?.images ?? [];
  const safeIndex = Math.max(0, Math.min(activeIndex, images.length - 1));
  const active = images[safeIndex] ?? null;

  if (res.loading) {
    return (
      <section aria-label="Radiograph study viewer" className="rounded-md border border-line bg-surface p-4">
        <LoadingBlock rows={4} label="Loading study images" />
      </section>
    );
  }
  if (res.error) {
    return <ErrorPanel error={res.error} onRetry={res.reload} title="Study images could not be loaded" />;
  }
  if (!data) return null;
  if (images.length === 0) {
    return (
      <EmptyState
        icon={<ImageIcon size={22} aria-hidden />}
        title="No study images are available for this examination"
        description="This study has no readable radiograph image files in the authorized local dataset."
      />
    );
  }

  return (
    <section aria-label="Radiograph study viewer" className="rounded-md border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-[13px] font-semibold text-ink">Study images</h3>
          <Badge tone="neutral">{data.modality}</Badge>
          {data.region && <Badge tone="neutral">{data.region}</Badge>}
          <SyntheticBadge synthetic={data.synthetic} />
          <span className="text-[11px] text-muted">
            {images.length} image{images.length === 1 ? "" : "s"} · study-level view, no plane controls
          </span>
        </div>
        <SegmentedTabs
          ariaLabel="Radiograph zoom mode"
          size="sm"
          value={fit}
          onChange={(v) => setFit(v as "fit" | "actual")}
          tabs={[
            { id: "fit", label: "Fit to window" },
            { id: "actual", label: "Actual pixels" },
          ]}
        />
      </header>

      <div className="space-y-3 p-3">
        {/* Multi-view strip: view buttons are labelled by image order only; no projection or side is inferred. */}
        <div role="group" aria-label="Study images" className="flex flex-wrap gap-1.5">
          {images.map((img, i) => {
            const on = i === safeIndex;
            return (
              <button
                key={img.index}
                type="button"
                onClick={() => setActiveIndex(i)}
                aria-pressed={on}
                aria-label={`${img.label}${img.width && img.height ? `, ${img.width} by ${img.height} pixels` : ""}`}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  on ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface2 text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <ScanLine size={13} aria-hidden />
                {img.label}
              </button>
            );
          })}
        </div>

        <div
          className={`relative rounded-lg border border-line bg-[#04070d] ${
            fit === "fit" ? "flex items-center justify-center overflow-hidden p-2" : "max-h-[560px] overflow-auto p-2"
          }`}
          style={{ minHeight: 220 }}
        >
          {active && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={active.url}
              src={active.url}
              alt={`${data.synthetic ? "Simulated" : "Authorized"} ${data.modality} study image: ${active.label}${data.region ? ` of the ${data.region}` : ""}, order ${safeIndex + 1} of ${images.length}.`}
              className={fit === "fit" ? "max-h-[65vh] w-auto max-w-full object-contain" : "max-w-none"}
              style={fit === "actual" && active.width && active.height ? { width: active.width, height: active.height } : undefined}
            />
          )}
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="font-medium text-ink">
              {active.label} of {images.length}
            </span>
            <span>
              {active.width && active.height ? `${active.width} × ${active.height} px` : "Dimensions unavailable"} · {active.format.toUpperCase()}
            </span>
            <span>{fit === "fit" ? "Scaled to fit the window" : "Original pixel size (scroll to inspect)"}</span>
          </div>
        )}

        <Callout tone="info" title="Reading this study image">
          <p>{data.note}</p>
        </Callout>
        <p className="text-[11px] leading-relaxed text-muted">{data.disclaimer}</p>
      </div>
    </section>
  );
}
