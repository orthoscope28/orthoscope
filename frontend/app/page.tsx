"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { HomeSlicePreview, type HomePreviewState } from "@/components/home/SlicePreview";
import { AtlasHomePreview } from "@/components/home/AtlasHomePreview";
import { Button } from "@/components/ui/Button";
import { useApi, usePageView } from "@/lib/hooks";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";

// Inlined at build time: false in the default public static build, so the atlas
// hero, preview bundle and copy are removed from that build.
const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

export default function HomePage() {
  usePageView("overview");
  const capsRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const cap = capsRes.data;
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

  return (
    <div className="mx-auto max-w-[1240px] space-y-12">
      {/* ---------------------------------------------------------------- Hero */}
      {ATLAS_ENABLED ? (
        <section aria-label="Explore anatomy">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">
            OrthoScope atlas preview · hands-on education
          </p>
          <h1 className="mt-2.5 max-w-[15ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[46px] xl:text-[52px]">
            Explore anatomy, one slice at a time.
          </h1>
          <p className="mt-3.5 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
            Move through real CT reference slices and bone models, then try the simulated knee MRI lesson with verified AI heatmaps.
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
              Start a short lesson <ArrowUpRight size={12} aria-hidden />
            </Link>
            {compareHref && (
              <Link href={compareHref} className="inline-flex min-h-11 items-center gap-1 font-medium text-accent hover:underline">
                See how the models compare <ArrowUpRight size={12} aria-hidden />
              </Link>
            )}
          </div>

          <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
            Real public CT reference slices · bone shape models · simulated knee MRI · education only · free · no account · no patient uploads
          </p>
        </section>
      ) : (
        <section className="grid items-start gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10">
          <div className="min-w-0">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">Public beta · hands-on education</p>
            <h1 className="mt-2.5 max-w-[13ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[46px] xl:text-[52px]">
              Explore a knee MRI, one slice at a time.
            </h1>
            <p className="mt-3.5 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
              Move through a simulated scan, then see what an AI model sees.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href={guideHref}
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-ink px-4 text-[13.5px] font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                Guide me through a scan <ArrowRight size={14} aria-hidden />
              </Link>
              <Link
                href={exploreHref}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                Explore on my own <ArrowRight size={14} aria-hidden />
              </Link>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
              <Link href="/learn" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                Start a short lesson <ArrowUpRight size={12} aria-hidden />
              </Link>
              {compareHref && (
                <Link href={compareHref} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                  See how the models compare <ArrowUpRight size={12} aria-hidden />
                </Link>
              )}
            </div>

            <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
              Simulated scan · education only · free · no account · no patient uploads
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

      {/* ------------------------------------------------------------- Ways in */}
      <section aria-label="Ways in" className="border-t border-line pt-7">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow mb-1">Start here</div>
            <h2 className="font-display text-[24px] font-semibold text-ink">
              {ATLAS_ENABLED ? "Four ways to explore" : "Three ways to explore the scan"}
            </h2>
          </div>
          <span className="text-[12px] text-muted">Everything runs in your browser. No account needed.</span>
        </div>
        <div className={ATLAS_ENABLED ? "grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4" : "grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-3"}>
          {(ATLAS_ENABLED
            ? [
                {
                  n: "01",
                  title: "Open a real scan in the Slice atlas",
                  body: "Scroll through CT reference volumes of the chest and shoulders or the lower spine and pelvis, and move through cross-sections of finger and foot shape models. Each example states whether it is a CT, a model or simulated.",
                  href: "/atlas",
                  cta: "Open the Slice atlas",
                },
                {
                  n: "02",
                  title: "Move through the simulated knee scan",
                  body: "Open the simulated knee MRI, change slice and plane, and switch between Original, Processed preview and the exact Model input the selected run received.",
                  href: "/workspace",
                  cta: "Open the imaging workspace",
                },
                {
                  n: "03",
                  title: "Take a short lesson",
                  body: "One active exercise at a time explains what changes between slices, what preprocessing discards, and what a model heatmap can and cannot tell you.",
                  href: "/learn",
                  cta: "Open Learn",
                },
                {
                  n: "04",
                  title: "Look up a bone or joint",
                  body: "Search the Anatomy Explorer to see which structures have a viewable example and which are reference only. Dataset and model counts stay under Research details.",
                  href: "/anatomy",
                  cta: "Open the Anatomy Explorer",
                },
              ]
            : [
                {
                  n: "01",
                  title: "Move through the scan yourself",
                  body: "Open a simulated knee MRI, change slice and plane, and switch between Original, Processed preview and the exact Model input the selected run received.",
                  href: "/workspace",
                  cta: "Open the imaging workspace",
                },
                {
                  n: "02",
                  title: "Take a short lesson",
                  body: "One active exercise at a time explains what changes between slices, what preprocessing discards, and what a model heatmap can and cannot tell you.",
                  href: "/learn",
                  cta: "Open Learn",
                },
                {
                  n: "03",
                  title: "Look up a bone or joint",
                  body: "Search the anatomy explorer to see which imaging, datasets and models exist for each structure, and where the gaps are.",
                  href: "/anatomy",
                  cta: "Open the Anatomy Explorer",
                },
              ]
          ).map((s) => (
            <div key={s.n} className="flex min-w-0 flex-col border-t border-ink/70 pt-3">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-widest text-teal">{s.n}</span>
                <h3 className="font-display text-[18px] font-semibold leading-snug text-ink">{s.title}</h3>
              </div>
              <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-muted">{s.body}</p>
              <Link href={s.href} className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                {s.cta} <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------- Research notes */}
      <section id="methods" aria-label="Methods and limitations" className="scroll-mt-20 border-t border-line pt-8">
        <div className="eyebrow mb-1">Research notes</div>
        <h2 className="max-w-3xl font-display text-[26px] font-semibold leading-snug text-ink sm:text-[30px]">
          What this demo shows — and what it cannot tell you
        </h2>
        <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-muted">
          OrthoScope is an open research and education prototype. Its knee exercise asks one controlled question: does attention-based
          slice aggregation change examination-level classification compared with mean pooling when the encoder, data, splits and seed
          are held fixed? The knee exercise uses a synthetic MRNet-format fixture, so it tests the software and the teaching
          experience — not clinical performance.
          {ATLAS_ENABLED
            ? " The owner-preview Slice atlas adds a separate read-only layer of public reference CT volumes and shape models. It has no AI, no overlays and no measurements."
            : ""}
        </p>

        <div className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {[
            {
              title: "One slice at a time",
              body: ATLAS_ENABLED
                ? "A knee MRI is a stack of 2D slices. Moving the slider stays inside one series. Changing plane loads a different series. The atlas works the same way for one CT volume: its three planes are reformats of the same scan, and its shared guides follow one point. Switching to Model input in the knee workspace shows only the retained slices and transform the selected run used."
                : "A knee MRI is a stack of 2D slices. Moving the slider stays inside one series. Changing plane loads a different series. Switching to Model input shows only the retained slices and transform the selected run used.",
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
              {(ATLAS_ENABLED
                ? [
                    "Two public CT reference volumes (chest & shoulders; lower spine & pelvis) and five bone shape models in a separate owner-preview Slice atlas.",
                    "A small set of synthetic knee MRI cases with verified heatmaps and model inputs.",
                    "One hands-on guided knee walkthrough and one short lesson exercise.",
                    "One matched model comparison where only the aggregation method changes.",
                    "Read-only files served with the page: no Python server, database or account is needed to explore the demo.",
                  ]
                : [
                    "A small set of synthetic knee MRI cases with verified heatmaps and model inputs.",
                    "One hands-on guided walkthrough and one short lesson exercise.",
                    "One matched model comparison where only the aggregation method changes.",
                    "Read-only files served with the page: no Python server, database or account is needed to explore the demo.",
                  ]
              ).map((line) => (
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
              {ATLAS_ENABLED
                ? [
                    "The knee MRI cases, model inputs and heatmaps are computer-generated phantoms; they contain no real patient images.",
                    "The atlas CT examples are public research reference volumes, not scans collected for OrthoScope. Each example is private preview only until rights and reader review are complete.",
                    "Atlas bone models show finger and foot shape only; there is no thumb, wrist, ankle, elbow, head or neck scan included yet.",
                    "CT atlas views are 8-bit display derivatives with no HU values or measurements; the lower-spine volume is coarse.",
                    "Metrics and knee heatmaps describe synthetic data only and are not clinical evidence or external validation.",
                    "Nothing here is a medical device, a diagnosis or treatment advice.",
                  ]
                : [
                    "All public cases are computer-generated phantoms; no real patient images are included.",
                    "Metrics describe synthetic data only and are not clinical evidence or external validation.",
                    "Heatmaps can reflect dataset artefacts or shortcuts and never establish cause or injury.",
                    "Nothing here is a medical device, a diagnosis or treatment advice.",
                  ]
              }
            </ul>
            {compareHref && (
              <Link href={compareHref} className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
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
            <div className="eyebrow mb-1">About this edition</div>
            <h2 className="font-display text-[22px] font-semibold text-ink">Built for learning, not diagnosis</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              {ATLAS_ENABLED
                ? "This owner-preview educational edition is a static, read-only bundle with a separate anatomy atlas layer: public CT reference volumes and shape models, plus the synthetic knee MRI exercise with verified heatmaps. The full research application adds dataset and experiment records, model registry, validation reports, exports and a private owner console. Neither edition accepts patient uploads or gives medical advice."
                : "This public educational edition is a static, read-only bundle. The full research application adds dataset and experiment records, model registry, validation reports, exports and a private owner console. Neither edition accepts patient uploads or gives medical advice."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ATLAS_ENABLED && (
              <Link href="/atlas">
                <Button variant="secondary" size="md">
                  Open the Slice atlas <ArrowRight size={13} aria-hidden />
                </Button>
              </Link>
            )}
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
