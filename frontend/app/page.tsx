"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { ReferenceHomePreview } from "@/components/home/ReferenceHomePreview";
import { ImagingAvailability } from "@/components/ImagingAvailability";
import { Button } from "@/components/ui/Button";
import { usePageView } from "@/lib/hooks";
import { ANATOMY_EDUCATION } from "@/lib/anatomyEducation";
import { AVAILABLE_REGIONS, IMAGING_REGIONS, REFERENCE_ONLY_REGIONS, SYNTHETIC_MODEL_EXAM_COUNT } from "@/lib/imagingAvailability";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import {
  REFERENCE_CC0_IMAGES,
  REFERENCE_CT_SLICE_COUNT,
  REFERENCE_IMAGES,
  REFERENCE_PUBLIC_DOMAIN_IMAGES,
  REFERENCE_SELECTION_COUNT,
  REFERENCE_STACKS,
  REFERENCE_STRUCTURE_IDS,
} from "@/lib/referenceImages";
import { SITE_CREATOR } from "@/lib/site";

const HEADLINE = "Explore human anatomy, one image at a time.";
const DESCRIPTION =
  "An interactive platform for exploring musculoskeletal imaging, learning anatomy and understanding the science behind medical imaging AI.";

const TOTAL_STRUCTURES = Object.keys(ANATOMY_EDUCATION).length;
const VIEWABLE_STRUCTURES = REFERENCE_STRUCTURE_IDS.size;
const LESSON_COUNT = LESSON_CATALOG.length;
const XRAY_COUNT = REFERENCE_IMAGES.filter((image) => image.modality === "X-ray").length;
const MRI_COUNT = REFERENCE_IMAGES.filter((image) => image.modality === "MRI").length;
const REFERENCE_ONLY_STRUCTURES = TOTAL_STRUCTURES - VIEWABLE_STRUCTURES;
const REFERENCE_ONLY_NAMES = REFERENCE_ONLY_REGIONS.map((region) => region.name).join(", ");
const LAYERS = [
  { label: "Public reference X-rays", count: XRAY_COUNT, detail: `${REFERENCE_CC0_IMAGES.length} CC0 1.0 · ${REFERENCE_PUBLIC_DOMAIN_IMAGES.length} verified public domain` },
  { label: "MRI reference slices", count: MRI_COUNT, detail: "Knee · CC BY-SA 4.0 · single slices" },
  { label: "Sampled CT stacks", count: REFERENCE_STACKS.length, detail: `${REFERENCE_CT_SLICE_COUNT} axial slices · CC0 1.0 · not DICOM` },
  { label: "Synthetic model exams", count: SYNTHETIC_MODEL_EXAM_COUNT, detail: "Knee MRI · model input + verified heatmap" },
];

export default function HomePage() {
  usePageView("overview");

  return (
    <div className="mx-auto max-w-[1240px] space-y-12">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="grid items-start gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10" aria-label="Introduction">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">
            OrthoScope · Interactive Musculoskeletal Imaging
          </p>
          <h1 className="mt-2.5 max-w-[15ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[46px] xl:text-[52px]">
            {HEADLINE}
          </h1>
          <p className="mt-3.5 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">{DESCRIPTION}</p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href="/reference"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink px-4 text-[13.5px] font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Explore medical imaging <ArrowRight size={14} aria-hidden />
            </Link>
            <Link
              href="/anatomy?has_view=1"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Learn anatomy <ArrowRight size={14} aria-hidden />
            </Link>
            <Link
              href="/workspace?tour=1"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Investigate imaging research <ArrowRight size={14} aria-hidden />
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
            <Link href="/learn" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
              Take an interactive lesson <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/compare" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
              See how the models compare <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/educators" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
              For educators and reviewers <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>

          <p className="mt-4 max-w-xl font-mono text-[10.5px] uppercase leading-relaxed tracking-[0.08em] text-faint">
            Public reference X-rays, CT and MRI · {SYNTHETIC_MODEL_EXAM_COUNT} simulated knee MRI exams · {AVAILABLE_REGIONS.length} of {IMAGING_REGIONS.length} body regions with images · education only · no patient uploads
          </p>
        </div>

        <div className="min-w-0">
          <ReferenceHomePreview />
        </div>
      </section>

      {/* ------------------------------------------------------- Honest counts */}
      <section aria-label="What is in this edition" className="border-t border-line pt-6">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {[
            {
              label: "Viewable imaging selections",
              value: String(REFERENCE_SELECTION_COUNT + SYNTHETIC_MODEL_EXAM_COUNT),
              hint: `${REFERENCE_SELECTION_COUNT} public reference selections (${REFERENCE_IMAGES.length} images + ${REFERENCE_STACKS.length} CT stacks) and ${SYNTHETIC_MODEL_EXAM_COUNT} simulated model exams.`,
            },
            {
              label: "Body regions with viewable images",
              value: `${AVAILABLE_REGIONS.length} / ${IMAGING_REGIONS.length}`,
              hint: REFERENCE_ONLY_NAMES ? `Reference only: ${REFERENCE_ONLY_NAMES}.` : "All prioritized regions have a viewable image.",
            },
            {
              label: "Interactive lessons",
              value: String(LESSON_COUNT),
              hint: "Beginner to advanced, each with an activity and a knowledge check.",
            },
            {
              label: "Anatomy entries",
              value: String(TOTAL_STRUCTURES),
              hint: `${VIEWABLE_STRUCTURES} have a viewable example; ${REFERENCE_ONLY_STRUCTURES} are reference only.`,
            },
          ].map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{item.label}</dt>
              <dd className="tnum mt-1 font-display text-[30px] font-semibold leading-none text-ink">{item.value}</dd>
              <dd className="mt-1.5 text-[11.5px] leading-snug text-muted">{item.hint}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 max-w-4xl text-[11.5px] leading-relaxed text-muted">
          Counts come from the loaded content, not from marketing copy. Single images and CT stacks are counted separately; a CT stack is one
          sampled series, not 40 examinations. Public reference images are normal-anatomy examples from Wikimedia Commons, not a diagnostic case
          library.{" "}
          <Link href="/reference" className="font-medium text-accent hover:underline">
            Open Reference images
          </Link>{" "}
          or{" "}
          <Link href="/#regions" className="font-medium text-accent hover:underline">
            see availability by region
          </Link>
          .
        </p>
      </section>

      {/* -------------------------------------------------------- Imaging layers */}
      <section aria-label="Imaging by type" className="border-t border-line pt-7">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow mb-1">What you can view</div>
            <h2 className="font-display text-[24px] font-semibold text-ink">Different image types, kept clearly apart</h2>
          </div>
          <Link href="/reference" className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            Open Reference images <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {LAYERS.map((layer) => (
            <div key={layer.label} className="border-t border-ink/70 pt-3">
              <dt className="text-[12px] font-semibold text-ink">{layer.label}</dt>
              <dd className="tnum mt-1 font-display text-[28px] font-semibold leading-none text-ink">{layer.count}</dd>
              <dd className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{layer.detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 max-w-4xl text-[12px] leading-relaxed text-muted">
          X-rays, CT and MRI are different measurements and are never converted into each other. Reference images have no model prediction,
          heatmap, measurements or diagnosis. The synthetic knee exams are separate research demonstrations and do not establish clinical accuracy.
        </p>
      </section>

      {/* ------------------------------------------------------------- Ways in */}
      <section aria-label="Ways in" className="border-t border-line pt-7">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow mb-1">Start here</div>
            <h2 className="font-display text-[24px] font-semibold text-ink">Three ways to explore</h2>
          </div>
          <span className="text-[12px] text-muted">Everything runs in your browser. No account needed.</span>
        </div>
        <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">
          {[
            {
              n: "01",
              title: "Explore medical imaging",
              body: `Scroll through ${REFERENCE_STACKS.length} sampled CT stacks, ${XRAY_COUNT} normal-anatomy X-rays including the cervical spine, and ${MRI_COUNT} knee MRI slices. Zoom, bookmark, share a slice, and read the source and licence for every image.`,
              href: "/reference",
              cta: "Open Reference images",
            },
            {
              n: "02",
              title: "Learn anatomy and imaging",
              body: `Search ${TOTAL_STRUCTURES} bones, joints and soft-tissue entries on an anterior and posterior body map. ${VIEWABLE_STRUCTURES} have a viewable example, and ${LESSON_COUNT} interactive lessons cover planes, modalities, preprocessing, models and validation.`,
              href: "/anatomy?has_view=1",
              cta: "Open the Anatomy Explorer",
              secondary: { href: "/learn", label: `Take one of ${LESSON_COUNT} lessons` },
            },
            {
              n: "03",
              title: "Investigate imaging research",
              body: `Use the guided walkthrough on ${SYNTHETIC_MODEL_EXAM_COUNT} simulated knee MRI exams. Change slices and planes, see the exact model input, inspect verified heatmaps, and compare mean pooling with attention.`,
              href: "/workspace?tour=1",
              cta: "Start the guided walkthrough",
              secondary: { href: "/compare", label: "Open model comparison" },
            },
          ].map((s) => (
            <div key={s.n} className="flex min-w-0 flex-col border-t border-ink/70 pt-3">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-widest text-teal">{s.n}</span>
                <h3 className="font-display text-[19px] font-semibold leading-snug text-ink">{s.title}</h3>
              </div>
              <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-muted">{s.body}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link href={s.href} className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                  {s.cta} <ArrowRight size={13} aria-hidden />
                </Link>
                {s.secondary && (
                  <Link href={s.secondary.href} className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-muted hover:text-accent hover:underline">
                    {s.secondary.label} <ArrowUpRight size={12} aria-hidden />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------- Imaging availability */}
      <section id="regions" aria-label="Imaging availability" className="scroll-mt-20 border-t border-line pt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <div className="eyebrow mb-1">Coverage matrix</div>
            <h2 className="font-display text-[24px] font-semibold text-ink">Coverage by region and imaging type</h2>
          </div>
          <Link href="/educators#teaching-collections" className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            Teaching collections <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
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
                `${SYNTHETIC_MODEL_EXAM_COUNT} synthetic knee MRI examinations with verified heatmaps and model inputs.`,
                `${REFERENCE_IMAGES.length} public reference X-ray and MRI images and ${REFERENCE_STACKS.length} scrollable CT slice stacks on Reference images (CC0 1.0, verified public domain and CC BY-SA 4.0).`,
                `${LESSON_COUNT} interactive lessons across beginner, intermediate and advanced levels.`,
                "One matched model comparison where only the aggregation method changes.",
                `${TOTAL_STRUCTURES} anatomy entries, ${VIEWABLE_STRUCTURES} with a viewable example and ${REFERENCE_ONLY_STRUCTURES} reference only.`,
                "Read-only files served with the page: no Python server, database or account is needed to explore the demo.",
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
                "The model exercise uses only computer-generated knee MRI phantoms. Reference images are public normal-anatomy X-rays, CT slices and two knee MRI slices from Wikimedia Commons; no patient-uploaded images are accepted.",
                "Public reference images are normal-anatomy examples with author, source and licence shown. They are not DICOM, not a diagnostic case library, not labelled for disease and not medically reviewed by OrthoScope.",
                "Metrics and heatmaps describe synthetic data only and are not clinical evidence or external validation.",
                "No human pilot or independent accessibility review has been completed yet; the lessons and anatomy notes are not medically reviewed.",
                "Nothing here is a medical device, a diagnosis or treatment advice.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full bg-faint" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-x-4">
              <Link href="/about#methods" className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                Methods &amp; limitations <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/compare" className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                Matched comparison <ArrowUpRight size={12} aria-hidden />
              </Link>
            </div>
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
              workspace, interactive lessons, an anatomy reference explorer, public reference images and a model comparison. The full research
              application adds dataset and experiment records, a model registry, validation reports, exports and a private owner console.
              Neither edition accepts patient uploads or gives medical advice.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/educators">
              <Button variant="secondary" size="md">
                For educators
              </Button>
            </Link>
            <Link href="/about">
              <Button variant="secondary" size="md">
                About &amp; methods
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
