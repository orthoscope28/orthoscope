"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { usePageView } from "@/lib/hooks";
import { annotationForImage } from "@/lib/annotations";
import { EXPLORE_REGIONS, exploreRegionById, regionHasAnnotations } from "@/lib/explore";
import { COUNTS } from "@/lib/contentCounts";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { referenceImageById } from "@/lib/referenceImages";
import { SITE_CREATOR } from "@/lib/site";

const INSTAGRAM_URL = "https://www.instagram.com/orthoscopeai/";

type HomeDemo = {
  id: string;
  region: string;
  imageId: string;
  kind: "outline" | "landmark";
  caption: string;
};

const HOME_DEMOS: HomeDemo[] = [
  {
    id: "knee",
    region: "Knee",
    imageId: "knee-ap",
    kind: "outline",
    caption: "A real knee X-ray. The four bone outlines are draft annotations, not medically reviewed.",
  },
  {
    id: "hand",
    region: "Hand",
    imageId: "hand-dorsoplantar",
    kind: "outline",
    caption: "A real hand X-ray. The 14 bone outlines are draft annotations, not medically reviewed.",
  },
  {
    id: "chest",
    region: "Chest",
    imageId: "chest-pa",
    kind: "landmark",
    caption: "A real chest X-ray. The teal markers are draft landmark points, not outlines and not medically reviewed.",
  },
  {
    id: "spine",
    region: "Spine",
    imageId: "cervical-spine-lateral",
    kind: "landmark",
    caption: "A real neck X-ray. The teal markers are draft landmark points on the vertebrae and discs, not medically reviewed.",
  },
  {
    id: "brain",
    region: "Brain",
    imageId: "brain-mri-t1",
    kind: "landmark",
    caption: "A real T1-weighted brain MRI. The teal markers are draft landmark points, not medically reviewed.",
  },
  {
    id: "foot",
    region: "Foot",
    imageId: "foot-dorsoplantar",
    kind: "landmark",
    caption: "A real foot X-ray. The teal markers are draft landmark points on the midfoot and forefoot, not medically reviewed.",
  },
  {
    id: "shoulder",
    region: "Shoulder",
    imageId: "shoulder-grashey",
    kind: "landmark",
    caption: "A real shoulder X-ray. The teal markers are draft landmark points, not medically reviewed.",
  },
];

const FEATURED_REGION_IDS = [
  "knee",
  "hand",
  "shoulder",
  "chest",
  "brain",
  "cervical-spine",
  "lumbar-spine",
  "spine-mri",
  "wrist",
  "ankle",
  "foot",
  "pelvis",
];

function countFor(imageId: string): number {
  return annotationForImage(imageId)?.structures.length ?? 0;
}

export default function HomePage() {
  usePageView("overview");
  const [demoId, setDemoId] = useState("knee");
  const demo = HOME_DEMOS.find((item) => item.id === demoId) ?? HOME_DEMOS[0];
  const mriT1 = referenceImageById("knee-mri-t1");
  const mriPd = referenceImageById("knee-mri-pd-fs");
  const featuredRegions = FEATURED_REGION_IDS.map((id) => exploreRegionById(id)).filter(
    (region): region is NonNullable<typeof region> => Boolean(region),
  );
  const totalDemoAnnotations = countFor(demo.imageId);

  return (
    <div className="mx-auto max-w-[1180px]">
      {/* ------------------------------------------------------------- Hero */}
      <section className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,0.84fr)_minmax(0,1.16fr)] lg:grid-rows-[auto_auto]" aria-label="Introduction">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.15em] text-teal">
            OrthoScope · Interactive medical imaging
          </p>
          <h1 className="mt-2.5 max-w-[16ch] font-display text-[34px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[44px] xl:text-[50px]">
            Explore the human body through medical imaging.
          </h1>
          <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-muted sm:text-[16px]">
            Look at real X-rays, CT and MRI scans. Point to a structure to see its name, then click or tap to lock it and read what it does.
          </p>
        </div>

        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div role="group" aria-label="Choose an interactive image" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            {HOME_DEMOS.map((item) => {
              const selected = item.id === demo.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDemoId(item.id)}
                  aria-pressed={selected}
                  className={
                    "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal " +
                    (selected
                      ? "border-ink bg-ink text-bg"
                      : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/60")
                  }
                >
                  {item.region}
                  <span className={"font-mono text-[10px] font-medium " + (selected ? "text-bg/70" : "text-faint")}>
                    {countFor(item.imageId)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-0.5">
            <AnnotatedXray
              key={demo.imageId}
              imageId={demo.imageId}
              surface="overview"
              variant="hero"
              heightClass="h-[300px] sm:h-[390px] lg:h-[460px]"
              showPanel={false}
              showChips={false}
              showToolbar
            />
          </div>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <p className="max-w-[58ch] text-[11.5px] leading-relaxed text-muted">
              <span className="font-medium text-ink">{demo.region}:</span> {demo.caption}
              {totalDemoAnnotations > 0 ? (
                <span className="text-faint">
                  {" "}
                  {demo.kind === "outline" ? `${totalDemoAnnotations} draft ${totalDemoAnnotations === 1 ? "outline" : "outlines"}` : `${totalDemoAnnotations} draft landmark points`}.
                </span>
              ) : null}
            </p>
            <Link
              href={`/explore?region=${demo.region.toLowerCase() === "spine" ? "cervical-spine" : demo.id}&image=${demo.imageId}`}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 text-[12.5px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Open in Explore <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5 lg:col-start-1 lg:row-start-2 lg:flex-col lg:items-start">
          <div className="flex flex-wrap items-center gap-2.5">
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
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
            <span>Free</span>
            <span aria-hidden>·</span>
            <span>No account</span>
            <span aria-hidden>·</span>
            <span>Education only, not diagnosis</span>
          </p>
        </div>
      </section>

      {/* --------------------------------------------------- Choose a body part */}
      <section id="regions" aria-labelledby="regions-title" className="mt-11 scroll-mt-20 border-t border-line pt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <div className="eyebrow">Start with a body part</div>
            <h2 id="regions-title" className="mt-1 font-display text-[24px] font-semibold text-ink">
              Pick a region and open a real scan
            </h2>
          </div>
          <Link href="/explore" className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            All {COUNTS.regions} regions in Explore <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {featuredRegions.map((region) => (
            <Link
              key={region.id}
              href={`/explore?region=${region.id}`}
              className="group flex min-h-[58px] items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 py-2.5 transition-colors hover:border-teal hover:bg-teal-soft/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <span className="text-[13px] font-semibold leading-tight text-ink">{region.name}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {regionHasAnnotations(region) ? (
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-teal" title="Has draft annotations or a labeled volume" aria-label="Has draft annotations or a labeled volume" />
                ) : null}
                <ArrowUpRight size={13} className="text-faint transition-colors group-hover:text-teal" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-faint">
          <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-teal align-middle" aria-hidden /> marks a region with draft annotations or a labeled volume. The library holds {COUNTS.referenceImages} public reference images, {COUNTS.ctStacks} scrollable CT stacks, {COUNTS.volumes} real labeled volumes ({COUNTS.ctVolumes} CT, {COUNTS.mriVolumes} MRI) and {COUNTS.cases} documented cases.
        </p>
      </section>

      {/* -------------------------------------------- Challenge and comparison */}
      <section aria-label="Learn and compare" className="mt-9 grid gap-5 border-t border-line pt-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col justify-between rounded-lg border border-line bg-surface p-5">
          <div>
            <div className="eyebrow">Daily challenge · about 2 minutes</div>
            <h2 className="mt-1.5 font-display text-[24px] font-semibold leading-snug text-ink">Test your eye on today&apos;s scans.</h2>
            <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-muted">
              Five questions mix anatomy identification, imaging method and body region. Every answer has a short explanation, and the set stays the same for everyone all day (UTC).
            </p>
            <ul className="mt-4 space-y-1.5 text-[12.5px] text-muted">
              <li className="flex items-start gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />Identify a marked structure on a real image</li>
              <li className="flex items-start gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />Recognize the imaging method</li>
              <li className="flex items-start gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />Name the body region</li>
            </ul>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/learn#daily-challenge" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline">
              Start today&apos;s challenge <ArrowRight size={13} aria-hidden />
            </Link>
            <span className="text-[11.5px] text-faint">{LESSON_CATALOG.length} lessons · {COUNTS.comparisons} comparisons</span>
          </div>
        </div>

        {mriT1 && mriPd ? (
          <div className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface">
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
                    className="aspect-square w-full max-w-[210px] rounded object-contain"
                  />
                </div>
              ))}
            </div>
            <div className="p-4 sm:p-5">
              <div className="eyebrow">Featured comparison · MRI sequences</div>
              <h2 className="mt-1.5 font-display text-[21px] font-semibold leading-snug text-ink">Same knee plane. Two different weightings.</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Fat is bright on T1 and dark on fat-suppressed images, so fluid stands out. Predict, then read the explanation.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link href="/compare?preset=knee-mri-sequences" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline">
                  Try the MRI comparison <ArrowRight size={13} aria-hidden />
                </Link>
                <span className="text-[11px] text-faint">CC BY-SA 4.0 · Ptrump16 · Wikimedia Commons · not for diagnosis</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* -------------------------------------------------- What you can do */}
      <section aria-label="What you can do" className="mt-9 border-t border-line pt-6">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              n: "01",
              title: "Identify what you see",
              body: `${COUNTS.labelledImages} public images carry ${COUNTS.annotationInstances} draft annotations: ${COUNTS.draftOutlines} outlines on ${COUNTS.outlineImages} X-rays and ${COUNTS.landmarkPoints} point landmarks on ${COUNTS.landmarkImages} images. Two real volumes add ${COUNTS.volumeLabels} dataset labels in three planes. Nothing is medically reviewed yet.`,
              href: "/explore",
              cta: "Open Explore",
            },
            {
              n: "02",
              title: "Compare views and methods",
              body: `Put two projections side by side, compare X-ray with CT or MRI, and see how T1-weighted and fat-suppressed MRI show different tissues. ${COUNTS.comparisons} comparisons, each with its source and a short explanation.`,
              href: "/compare",
              cta: "Open Compare",
            },
            {
              n: "03",
              title: "Test yourself",
              body: `Try today's challenge, then work through ${LESSON_CATALOG.length} lessons in four learning pathways. Each lesson has a hands-on activity and a knowledge check with explanations. No account needed; progress stays in your browser.`,
              href: "/learn",
              cta: "Open Learn",
            },
          ].map((item) => (
            <div key={item.n} className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[10.5px] font-semibold tracking-[0.12em] text-teal">{item.n}</span>
                <h3 className="font-display text-[19px] font-semibold leading-snug text-ink">{item.title}</h3>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{item.body}</p>
              <Link href={item.href} className="mt-2 inline-flex min-h-9 items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                {item.cta} <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------- Deeper resources / detail */}
      <section aria-label="More about OrthoScope" className="mt-9 border-t border-line pt-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <h2 className="font-display text-[21px] font-semibold text-ink">For teaching, review and research</h2>
            <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">
              Every image shows its author, license, source and changes. Public reference images are normal-anatomy examples; documented pathology cases are kept separately on the Cases page. Labels stay marked as drafts until a qualified reviewer checks them.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
              <Link href="/educators" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                For educators <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/research" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                Research tools <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/about" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                About, sources &amp; review <ArrowUpRight size={12} aria-hidden />
              </Link>
              <Link href="/feedback" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                Send feedback <ArrowUpRight size={12} aria-hidden />
              </Link>
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                Instagram <ArrowUpRight size={12} aria-hidden />
              </a>
            </div>
          </div>

          <details className="group self-start rounded-lg border border-line bg-surface p-4 sm:p-5">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              What is real here, and what is draft?
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-faint group-open:hidden">Show</span>
              <span className="hidden font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-faint group-open:inline">Hide</span>
            </summary>
            <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted">
              {[
                `${COUNTS.referenceImages} public reference images (${COUNTS.xrayImages} X-rays, ${COUNTS.mriImages} MRI slices, ${COUNTS.ctSliceImages} CT slices) and ${COUNTS.ctStacks} sampled CT stacks from Wikimedia Commons.`,
                `${COUNTS.volumes} real volumes from TotalSegmentator (CC BY 4.0) with ${COUNTS.volumeLabels} dataset labels, a three-plane viewer and ${COUNTS.threeDModels} simplified 3D surfaces. Labels are automatic segmentations, not medically reviewed.`,
                `${COUNTS.draftOutlines} draft outlines on ${COUNTS.outlineImages} X-rays and ${COUNTS.landmarkPoints} draft point landmarks on ${COUNTS.landmarkImages} images. Not medically reviewed.`,
                `${COUNTS.cases} documented pathology cases with ${COUNTS.caseImages} public source images, kept separate from normal anatomy.`,
                "The research workspace and model comparison use a computer-generated knee MRI test dataset. They are not patient scans and not clinical evidence.",
                "No patient uploads, no accounts, no diagnoses. Nothing here is a medical device.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
        <p className="mt-6 text-[11px] leading-relaxed text-faint">
          OrthoScope is an independent education project by {SITE_CREATOR}. Education only. Public reference images are normal-anatomy examples and are not medically reviewed by OrthoScope.
        </p>
      </section>
    </div>
  );
}
