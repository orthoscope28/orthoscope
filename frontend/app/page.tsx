"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { usePageView } from "@/lib/hooks";
import { ANNOTATED_IMAGES, ANNOTATION_STRUCTURE_COUNT } from "@/lib/annotations";
import { EXPLORE_REGIONS, regionHasAnnotations } from "@/lib/explore";
import { COUNTS } from "@/lib/contentCounts";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { REFERENCE_IMAGES, REFERENCE_STACKS, referenceImageById } from "@/lib/referenceImages";
import { SITE_CREATOR } from "@/lib/site";

const INSTAGRAM_URL = "https://www.instagram.com/orthoscopeai/";

export default function HomePage() {
  usePageView("overview");
  const mriT1 = referenceImageById("knee-mri-t1");
  const mriPd = referenceImageById("knee-mri-pd-fs");

  return (
    <div className="mx-auto max-w-[1180px]">
      {/* ------------------------------------------------------------- Hero */}
      <section className="grid items-center gap-7 pt-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-10" aria-label="Introduction">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.15em] text-teal">
            OrthoScope · Interactive medical imaging
          </p>
          <h1 className="mt-3 max-w-[15ch] font-display text-[38px] font-semibold leading-[1.03] tracking-tight text-ink sm:text-[48px] xl:text-[54px]">
            Explore the human body through medical imaging.
          </h1>
          <p className="mt-4 max-w-[52ch] text-[15.5px] leading-relaxed text-muted sm:text-[16.5px]">
            Discover anatomy through interactive X-rays, CT scans and MRI images. Hover over a real knee X-ray to see the femur, tibia and patella named. Tap or click to lock a structure and learn what it does.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link
              href="/explore"
              className="inline-flex min-h-12 items-center gap-2 rounded-md bg-ink px-5 text-[14px] font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Start exploring <ArrowRight size={15} aria-hidden />
            </Link>
            <Link
              href="/explore?tour=1"
              className="inline-flex min-h-12 items-center gap-2 rounded-md border border-line-strong bg-surface px-5 text-[14px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Take a quick tour
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
            <Link href="/learn#daily-challenge" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Today&apos;s anatomy challenge <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/compare" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Compare two images <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>

          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.09em] text-faint">
            <span>Free</span>
            <span aria-hidden>·</span>
            <span>No account</span>
            <span aria-hidden>·</span>
            <span>Real public teaching images</span>
            <span aria-hidden>·</span>
            <span>Education only, not diagnosis</span>
          </p>
        </div>

        <div className="min-w-0">
          <AnnotatedXray
            imageId="knee-ap"
            surface="overview"
            variant="hero"
            heightClass="h-[300px] sm:h-[400px] lg:h-[470px]"
            showPanel={false}
            showChips={false}
            showToolbar
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-[11.5px] leading-relaxed text-muted">
              <span className="font-medium text-ink">This is a real knee X-ray.</span> Move over a bone, or tap one. Outlines are draft annotations, not medically reviewed.
            </p>
            <Link href="/explore?region=knee&image=knee-ap" className="inline-flex min-h-9 shrink-0 items-center gap-1 text-[12.5px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              Open in Explore <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- Choose a body part */}
      <section aria-labelledby="regions-title" className="mt-12 border-t border-line pt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow">Start with a body part</div>
            <h2 id="regions-title" className="mt-1 font-display text-[24px] font-semibold text-ink">
              {EXPLORE_REGIONS.length} regions, real images
            </h2>
          </div>
          <Link href="/explore" className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            All images in Explore <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
          {EXPLORE_REGIONS.map((region) => (
            <Link
              key={region.id}
              href={`/explore?region=${region.id}`}
              className="group flex min-h-[62px] items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 py-2.5 transition-colors hover:border-teal hover:bg-teal-soft/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <span className="text-[13px] font-semibold leading-tight text-ink">{region.name}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {regionHasAnnotations(region) ? (
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-teal" title="Has interactive draft outlines" aria-label="Has interactive draft outlines" />
                ) : null}
                <ArrowUpRight size={13} className="text-faint transition-colors group-hover:text-teal" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-faint">
          <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-teal align-middle" aria-hidden /> marks a region with interactive labels (draft outlines on X-rays or a labelled volume). The library holds {COUNTS.referenceImages} public reference images, {COUNTS.ctStacks} scrollable CT stacks, {COUNTS.volumes} real labelled volumes ({COUNTS.ctVolumes} CT, {COUNTS.mriVolumes} MRI) and {COUNTS.cases} documented cases.
        </p>
      </section>

      {/* ---------------------------------------------------------- Three things */}
      <section aria-label="What you can do" className="mt-10 grid gap-7 border-t border-line pt-6 md:grid-cols-3">
        {[
          {
            n: "01",
            title: "Identify what you see",
            body: `Hover or tap a structure on a real image, lock it, and read about it. ${ANNOTATED_IMAGES.length} X-rays carry ${ANNOTATION_STRUCTURE_COUNT} draft outlines, and ${COUNTS.volumes} real volumes carry ${COUNTS.volumeLabels} dataset labels across axial, coronal and sagittal planes. Images without reviewed labels stay unlabelled.`,
            href: "/explore",
            cta: "Open Explore",
          },
          {
            n: "02",
            title: "Compare views and methods",
            body: "Put a front and side X-ray side by side, compare X-ray with CT or MRI, and see how T1-weighted and fat-suppressed MRI show different tissues. Every example states where it comes from.",
            href: "/compare",
            cta: "Open Compare",
          },
          {
            n: "03",
            title: "Test yourself",
            body: `Try today's five-question challenge, then work through ${LESSON_CATALOG.length} lessons with activities and knowledge checks. Explanations follow every answer. No account, no saved score.`,
            href: "/learn#daily-challenge",
            cta: "Open Learn",
          },
        ].map((item) => (
          <div key={item.n} className="min-w-0 border-t border-ink/60 pt-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[10.5px] font-semibold tracking-[0.12em] text-teal">{item.n}</span>
              <h3 className="font-display text-[20px] font-semibold leading-snug text-ink">{item.title}</h3>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.body}</p>
            <Link href={item.href} className="mt-2.5 inline-flex min-h-9 items-center gap-1 text-[13px] font-medium text-accent hover:underline">
              {item.cta} <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
        ))}
      </section>

      {/* -------------------------------------------------------- Compare teaser */}
      {mriT1 && mriPd ? (
        <section aria-labelledby="compare-title" className="mt-10 overflow-hidden rounded-lg border border-line bg-surface">
          <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="grid grid-cols-2 gap-px bg-white/10">
              {[mriT1, mriPd].map((img) => (
                <div key={img.id} className="flex items-center justify-center bg-[#05080a] p-3">
                  <img
                    src={img.file}
                    width={img.width}
                    height={img.height}
                    alt={`${img.title} — ${img.subtitle}. Public reference MRI slice.`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full max-w-[230px] rounded object-contain"
                  />
                </div>
              ))}
            </div>
            <div className="flex flex-col justify-center px-5 py-5 sm:px-7">
              <div className="eyebrow">Compare · MRI sequences</div>
              <h2 id="compare-title" className="mt-1.5 font-display text-[24px] font-semibold leading-snug text-ink">
                Same knee plane. Two different weightings.
              </h2>
              <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-muted">
                Fat is bright on T1-weighted images and dark on fat-suppressed images, so fluid stands out. Look at the two slices, make a prediction, then read the explanation.
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link href="/compare?preset=knee-mri-sequences" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline">
                  Try the MRI comparison <ArrowRight size={13} aria-hidden />
                </Link>
                <span className="text-[11px] text-faint">CC BY-SA 4.0 · Ptrump16 · Wikimedia Commons · not for diagnosis</span>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------------- Teaching & research */}
      <section aria-label="For teaching and research" className="mt-10 border-t border-line pt-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <h2 className="font-display text-[20px] font-semibold text-ink">For teaching, review and research</h2>
            <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">
              Every image shows its author, licence, source and modifications. Outlines are labelled as drafts until a qualified reviewer checks them. The 1.0 research tools, datasets and model comparison moved to the Research section, and the owner console is unchanged.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
              <Link href="/research" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                Research tools <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/educators" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                For educators <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/about" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                About, sources &amp; review <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/feedback" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                Send feedback <ArrowUpRight size={12} aria-hidden />
              </Link>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h3 className="font-display text-[17px] font-semibold text-ink">What is real here, and what is draft</h3>
            <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              {[
                `${COUNTS.referenceImages} public reference images (${COUNTS.xrayImages} X-rays, ${COUNTS.mriImages} MRI slices, ${COUNTS.ctSliceImages} CT slices) and ${COUNTS.ctStacks} sampled CT stacks from Wikimedia Commons.`,
                `${COUNTS.volumes} real volumes from TotalSegmentator (CC BY 4.0) with ${COUNTS.volumeLabels} dataset labels, a three-plane viewer and ${COUNTS.threeDModels} simplified 3D surfaces. Labels are automatic segmentations, not medically reviewed.`,
                `${COUNTS.draftOutlines} draft outlines on ${COUNTS.labelledImages} X-rays: traced with AI help and computer-assisted contours. Not medically reviewed.`,
                `${COUNTS.cases} documented pathology cases with ${COUNTS.caseImages} public source images, kept separate from normal anatomy.`,
                "3 simulated knee MRI exams and the model comparison are synthetic research demonstrations, kept separate from real images.",
                "No patient uploads, no accounts, no diagnoses. Nothing here is a medical device.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
              OrthoScope on Instagram <ArrowUpRight size={12} aria-hidden />
            </a>
          </div>
        </div>
        <p className="mt-6 text-[11px] text-faint">
          OrthoScope is an independent education project by {SITE_CREATOR}. Education only. Public reference images are normal-anatomy examples and are not medically reviewed by OrthoScope.
        </p>
      </section>
    </div>
  );
}
