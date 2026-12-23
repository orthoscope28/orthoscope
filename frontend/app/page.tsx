"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { HomeSlicePreview, type HomePreviewState } from "@/components/home/SlicePreview";
import { AtlasHomePreview } from "@/components/home/AtlasHomePreview";
import { ImagingAvailability } from "@/components/ImagingAvailability";
import { Button } from "@/components/ui/Button";
import { useApi, usePageView } from "@/lib/hooks";
import type { AnatomyResponse } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { AVAILABLE_REGIONS, REFERENCE_ONLY_REGIONS } from "@/lib/imagingAvailability";
import { SITE_CREATOR } from "@/lib/site";

// Inlined at build time: false in the default public static build, so the atlas
// hero, preview bundle and copy are removed from that build.
const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

const HEADLINE = "Explore anatomy, one slice at a time.";
const DESCRIPTION =
  "Explore musculoskeletal imaging, discover anatomical structures and understand how medical imaging models work through interactive visualization.";

export default function HomePage() {
  usePageView("overview");
  const capsRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const anatomyRes = useApi<AnatomyResponse>("/api/anatomy");
  const cap = capsRes.data;
  const anatomy = anatomyRes.data;
  const [preview, setPreview] = useState<HomePreviewState | null>(null);
  const handlePreviewState = useCallback((info: HomePreviewState | null) => setPreview(info), []);

  const guideHref = "/workspace?tour=1";
  const exploreHref =
    preview && preview.total > 1
      ? `/workspace?case=${encodeURIComponent(preview.caseId)}&plane=${encodeURIComponent(preview.plane)}&slice=${preview.slice}`
      : preview
        ? `/workspace?case=${encodeURIComponent(preview.caseId)}&plane=${encodeURIComponent(preview.plane)}`
        : "/workspace";
  const compare = cap?.matched_comparison;
  const compareHref = compare && compare.available && compare.matched !== false && compare.url ? compare.url : null;

  const studies = cap?.viewable_studies ?? cap?.datasets?.public?.[0]?.total_exams ?? 0;
  const structures = anatomy?.stats?.structures ?? anatomy?.structures?.length ?? 0;
  const withView = anatomy ? anatomy.structures.filter((s) => (s.example_cases ?? []).length > 0).length : 0;
  const lessons = cap?.lessons?.count ?? 12;
  const availableRegions = AVAILABLE_REGIONS.length;
  const referenceRegions = REFERENCE_ONLY_REGIONS.length;
  const anatomyLoaded = Boolean(anatomy);
  const capsLoaded = Boolean(cap);

  const primaryActions = (
    <div className="mt-5 flex flex-wrap items-center gap-2.5">
      <Link
        href={guideHref}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink px-4 text-[13.5px] font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        Guide me through a scan <ArrowRight size={14} aria-hidden />
      </Link>
      <Link
        href={exploreHref}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        Explore on my own <ArrowRight size={14} aria-hidden />
      </Link>
      <Link
        href="/anatomy"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        Explore anatomy <ArrowRight size={14} aria-hidden />
      </Link>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1240px] space-y-12">
      {/* ---------------------------------------------------------------- Hero */}
      {ATLAS_ENABLED ? (
        <section aria-label="Explore anatomy">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">
            OrthoScope atlas preview · interactive musculoskeletal imaging
          </p>
          <h1 className="mt-2.5 max-w-[15ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[46px] xl:text-[52px]">
            {HEADLINE}
          </h1>
          <p className="mt-3.5 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
            {DESCRIPTION} The owner-preview edition also contains a separate read-only slice atlas of public reference CT volumes and finger bone models.
          </p>

          <AtlasHomePreview
            caps={cap}
            capsLoading={capsRes.loading}
            capsError={capsRes.error}
            onRetry={capsRes.reload}
            onSliceStateChange={handlePreviewState}
          />

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px]">
            <Link href="/atlas" className="inline-flex min-h-11 items-center gap-1 font-medium text-accent hover:underline">
              Open the Slice atlas <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/learn" className="inline-flex min-h-11 items-center gap-1 font-medium text-accent hover:underline">
              Start a lesson <ArrowUpRight size={12} aria-hidden />
            </Link>
            {compareHref && (
              <Link href={compareHref} className="inline-flex min-h-11 items-center gap-1 font-medium text-accent hover:underline">
                See how the models compare <ArrowUpRight size={12} aria-hidden />
              </Link>
            )}
          </div>

          <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
            Owner preview · CT reference slices · bone shape models · simulated knee MRI · education only · no patient uploads
          </p>
        </section>
      ) : (
        <section className="grid items-start gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10" aria-label="Introduction">
          <div className="min-w-0">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">
              Public beta · interactive musculoskeletal imaging
            </p>
            <h1 className="mt-2.5 max-w-[13ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[46px] xl:text-[52px]">
              {HEADLINE}
            </h1>
            <p className="mt-3.5 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">{DESCRIPTION}</p>
            {primaryActions}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
              <Link href="/learn" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
                Start a lesson <ArrowUpRight size={12} aria-hidden />
              </Link>
              {compareHref && (
                <Link href={compareHref} className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
                  See how the models compare <ArrowUpRight size={12} aria-hidden />
                </Link>
              )}
            </div>

            <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
              Simulated knee MRI · {availableRegions} imaging region now · education only · free · no account · no patient uploads
            </p>
          </div>

          <div className="min-w-0">
            <HomeSlicePreview
              caps={cap}
              capsLoading={capsRes.loading}
              capsError={capsRes.error}
              onRetry={capsRes.reload}
              onSliceStateChange={handlePreviewState}
            />
          </div>
        </section>
      )}

      {/* ------------------------------------------------------- Honest counts */}
      <section aria-label="What is in this edition" className="border-t border-line pt-6">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {[
            {
              label: "Imaging regions with viewable images",
              value: capsLoaded ? String(availableRegions) : "—",
              hint: "Knee: simulated MRI. Other regions are reference only.",
            },
            {
              label: "Available imaging cases",
              value: capsLoaded ? String(studies) : "—",
              hint: "Synthetic knee exams. No real CT, MRI or X-ray images yet.",
            },
            {
              label: "Interactive lessons",
              value: capsLoaded ? String(lessons) : "—",
              hint: "Beginner to advanced, with knowledge checks.",
            },
            {
              label: "Anatomy entries",
              value: anatomyLoaded ? String(structures) : "—",
              hint: anatomyLoaded ? `${withView} with a viewable example; the rest are reference only.` : "Loading anatomy index…",
            },
          ].map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{item.label}</dt>
              <dd className="tnum mt-1 font-display text-[30px] font-semibold leading-none text-ink">{item.value}</dd>
              <dd className="mt-1.5 text-[11.5px] leading-snug text-muted">{item.hint}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Counts come from the loaded data, not from marketing copy. This edition does not claim complete anatomical imaging coverage:
          {referenceRegions} prioritized regions have no viewable image yet.{" "}
          <Link href="/#regions" className="font-medium text-accent hover:underline">
            See availability by category and region
          </Link>
          .
        </p>
      </section>

      {/* ------------------------------------------------------------- Ways in */}
      <section aria-label="Ways in" className="border-t border-line pt-7">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow mb-1">Start here</div>
            <h2 className="font-display text-[24px] font-semibold text-ink">Four ways to explore</h2>
          </div>
          <span className="text-[12px] text-muted">Everything runs in your browser. No account needed.</span>
        </div>
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              n: "01",
              title: "Open the imaging workspace",
              body: "Move through a simulated knee MRI slice by slice. Change the plane, compare Original, Processed preview and the exact Model input, and inspect a verified heatmap.",
              href: "/workspace",
              cta: "Open the workspace",
            },
            {
              n: "02",
              title: `Take one of ${lessons} interactive lessons`,
              body: "Start with what an MRI is and how planes work. Finish with how classification models, attention and heatmaps behave — and what they cannot prove.",
              href: "/learn",
              cta: "Open Learn",
            },
            {
              n: "03",
              title: "Explore the anatomy map",
              body: `Search ${structures || "54"} bones, joints and soft-tissue entries on an anterior and posterior body map. Filter to the structures that actually have viewable imaging.`,
              href: "/anatomy",
              cta: "Open the Anatomy Explorer",
            },
            {
              n: "04",
              title: "See how the models compare",
              body: "Inspect the matched comparison where only the aggregation method changes: mean pooling versus attention over the same slices.",
              href: compareHref || "/compare",
              cta: "Open Model Comparison",
            },
          ].map((s) => (
            <div key={s.n} className="flex min-w-0 flex-col border-t border-ink/70 pt-3">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-widest text-teal">{s.n}</span>
                <h3 className="font-display text-[18px] font-semibold leading-snug text-ink">{s.title}</h3>
              </div>
              <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-muted">{s.body}</p>
              <Link href={s.href} className="mt-2.5 inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                {s.cta} <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------- Imaging availability */}
      <section id="regions" aria-label="Imaging availability" className="scroll-mt-20 border-t border-line pt-8">
        <ImagingAvailability compact />
      </section>

      {/* --------------------------------------------------------- Research notes */}
      <section id="methods" aria-label="Methods and limitations" className="scroll-mt-20 border-t border-line pt-8">
        <div className="eyebrow mb-1">Research notes</div>
        <h2 className="max-w-3xl font-display text-[26px] font-semibold leading-snug text-ink sm:text-[30px]">
          What this platform shows — and what it cannot tell you
        </h2>
        <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-muted">
          OrthoScope is an independent education and research initiative. Its imaging exercise asks one controlled question: does
          attention-based slice aggregation change examination-level classification compared with mean pooling when the encoder, data,
          splits and seed are held fixed? The exercise uses a synthetic MRNet-format knee fixture, so it tests the software and the
          teaching experience — not clinical performance.
          {ATLAS_ENABLED
            ? " The separate owner-preview slice atlas adds a read-only layer of reference CT volumes and finger shape models. It is not public and has no AI, overlays or measurements."
            : ""}
        </p>

        <div className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {[
            {
              title: "One slice at a time",
              body: "An MRI examination is a stack of 2D slices. Moving the slider stays inside one series. Changing plane loads a different series. Switching to Model input shows only the retained slices and transform the selected run used.",
            },
            {
              title: "Verified overlays, or none",
              body: "A heatmap is drawn only after the image stack, preprocessing transform, slice indices and stored map pass verification together. If any check fails, the page explains why and offers a compatible example instead of drawing a mismatched map.",
            },
            {
              title: "A heatmap is not an injury map",
              body: "Colors show which image regions most influenced a model's score for one label. They do not locate a tear, prove a diagnosis or predict what a radiologist would say.",
            },
          ].map((c) => (
            <div key={c.title} className="border-t border-ink/70 pt-3">
              <h3 className="font-display text-[18px] font-semibold leading-snug text-ink">{c.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-md border border-line bg-surface p-4 sm:p-5">
            <h3 className="font-display text-[17px] font-semibold text-ink">What is in this edition</h3>
            <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              {[
                capsLoaded ? `${studies} synthetic knee MRI examinations with verified heatmaps and model inputs.` : "A small set of synthetic knee MRI examinations with verified heatmaps and model inputs.",
                capsLoaded ? `${lessons} interactive lessons across beginner, intermediate and advanced levels.` : "Interactive lessons across beginner, intermediate and advanced levels.",
                "One matched model comparison where only the aggregation method changes.",
                anatomyLoaded ? `${structures} anatomy entries, ${withView} with a viewable example and ${structures - withView} reference only.` : "A full-body anatomy reference index with an availability filter.",
                "Read-only files served with the page: no Python server, database or account is needed to explore the demo.",
                ...(ATLAS_ENABLED ? ["A separate owner-preview Slice atlas with reference CT volumes and finger shape models (not public)."] : []),
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-md border border-line bg-surface p-4 sm:p-5">
            <h3 className="font-display text-[17px] font-semibold text-ink">Limitations and provenance</h3>
            <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              {[
                "All public image cases are computer-generated phantoms; no real patient images are included.",
                "No real CT, MRI or X-ray images or public bone models are displayed yet: rights clearance and qualified-reader review come first.",
                "Metrics and heatmaps describe synthetic data only and are not clinical evidence or external validation.",
                "No human pilot or independent accessibility review has been completed yet; the lessons are not medically reviewed.",
                "Anatomical text is provided for general education from standard references and has not been medically verified.",
                "Nothing here is a medical device, a diagnosis or treatment advice.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full bg-faint" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            {compareHref && (
              <Link href={compareHref} className="mt-3 inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                Open the matched comparison <ArrowUpRight size={12} aria-hidden />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- About */}
      <section id="about" aria-label="About this edition" className="scroll-mt-20 border-t border-line pt-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="max-w-2xl">
            <div className="eyebrow mb-1">About OrthoScope</div>
            <h2 className="font-display text-[22px] font-semibold text-ink">Built for learning and research, not diagnosis</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              An independent initiative by {SITE_CREATOR}. This public educational edition is a static, read-only bundle: an imaging
              workspace, interactive lessons, an anatomy reference explorer and a model comparison. The full research application adds
              dataset and experiment records, a model registry, validation reports, exports and a private owner console. Neither edition
              accepts patient uploads or gives medical advice.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/about">
              <Button variant="secondary" size="md">
                About &amp; contact
              </Button>
            </Link>
            <Link href="/feedback">
              <Button variant="secondary" size="md">
                Send feedback
              </Button>
            </Link>
            <Link href="/workspace">
              <Button variant="secondary" size="md">
                Open the workspace <ArrowRight size={13} aria-hidden />
              </Button>
            </Link>
            <Link href="/learn">
              <Button variant="primary" size="md">
                Start learning <ArrowRight size={13} aria-hidden />
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
