"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Info } from "lucide-react";
import { clsx } from "clsx";
import { CASES, CASES_NOTE, caseImagesForCase, type PathologyCase } from "@/lib/cases";
import { comparePresetById, exploreRegionByName } from "@/lib/explore";
import { licenseTextHref, referenceImageById } from "@/lib/referenceImages";
import { usePageView } from "@/lib/hooks";

function CaseCard({ item, open, onToggle }: { item: PathologyCase; open: boolean; onToggle: () => void }) {
  const images = caseImagesForCase(item);
  const preset = item.relatedPresetId ? comparePresetById(item.relatedPresetId) : null;
  const region = exploreRegionByName(item.region);
  const normalImages = item.normalImageIds.map((id) => referenceImageById(id)).filter((img): img is NonNullable<typeof img> => Boolean(img));
  return (
    <article id={item.id} className="scroll-mt-24 overflow-hidden rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded border border-warn/40 bg-warn-soft/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink">Documented finding</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">{item.region} · not reviewed by OrthoScope</span>
        </div>
        <h2 className="mt-2 font-display text-[21px] font-semibold leading-snug text-ink sm:text-[24px]">{item.title}</h2>
        <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-muted">{item.summary}</p>
      </div>

      <div className={clsx("grid gap-px bg-line", images.length === 1 ? "grid-cols-1" : images.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
        {images.map((img) => (
          <figure key={img.id} className="flex min-w-0 flex-col bg-[#05080a]">
            <div className="flex flex-1 items-center justify-center p-2">
              <img
                src={img.file}
                alt={`${img.title}. ${img.description} Documented pathology case image, not medically reviewed.`}
                width={img.width}
                height={img.height}
                loading="lazy"
                className="max-h-[420px] w-auto max-w-full object-contain"
                draggable={false}
              />
            </div>
            <figcaption className="border-t border-white/10 bg-[#0a0f0e] px-3 py-2 text-[11px] leading-relaxed text-white/70">
              <span className="block font-medium text-white">{img.title}</span>
              <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-white/45">{img.modality}</span>
              <span className="mt-1 block">
                {img.author} · {img.license} ·{" "}
                <a href={img.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                  source
                </a>{" "}
                ·{" "}
                <a href={licenseTextHref(img.licenseUrl)} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                  licence
                </a>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="px-4 py-3.5 sm:px-5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${item.id}-details`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          {open ? "Hide findings and what to notice" : "Show findings and what to notice"}
          <ChevronDown size={14} className={clsx("transition-transform", open && "rotate-180")} aria-hidden />
        </button>

        {open ? (
          <div id={`${item.id}-details`} className="mt-3 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">What the source shows</h3>
              <ul className="mt-2 space-y-1.5">
                {item.findings.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-[13px] leading-relaxed text-muted">
                    <span className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Look for this</h3>
              <ul className="mt-2 space-y-1.5">
                {item.pointsToNotice.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-[13px] leading-relaxed text-muted">
                    <span className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-warn" aria-hidden />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-start gap-2 rounded-md border border-line bg-surface2 px-2.5 py-2 text-[11.5px] leading-relaxed text-muted">
                <Info size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                <span>{item.disclosure}</span>
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[12px]">
          {preset ? (
            <Link href={`/compare?preset=${preset.id}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Compare side by side: {preset.shortTitle} <ArrowUpRight size={12} aria-hidden />
            </Link>
          ) : null}
          {normalImages.length > 0 ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
              <span className="text-faint">Normal reference:</span>
              {normalImages.map((img) => (
                <Link key={img.id} href={`/explore?image=${img.id}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
                  {img.title} · {img.subtitle}
                </Link>
              ))}
            </span>
          ) : null}
          {region ? (
            <Link href={`/explore?region=${region.id}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
              Open {region.name} in Explore <ArrowUpRight size={12} aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function CasesGallery() {
  usePageView("explore");
  const [regionFilter, setRegionFilter] = useState("all");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const regions = useMemo(() => Array.from(new Set(CASES.map((c) => c.region))), []);
  const visible = useMemo(() => CASES.filter((c) => regionFilter === "all" || c.region === regionFilter), [regionFilter]);

  // Deep link from Explore: /cases#acl-tear opens and scrolls to that case.
  useEffect(() => {
    const apply = () => {
      const id = window.location.hash.replace("#", "");
      if (!id) return;
      const item = CASES.find((c) => c.id === id);
      if (!item) return;
      setRegionFilter("all");
      setOpenIds((prev) => ({ ...prev, [id]: true }));
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  return (
    <div className="mx-auto max-w-[1180px]">
      <header className="max-w-3xl">
        <div className="eyebrow">Documented cases</div>
        <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[38px]">Real findings, clearly labelled.</h1>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
          {CASES.length} documented pathology cases with {CASES.reduce((total, c) => total + c.imageIds.length, 0)} images. Each case comes from a public medical image whose source page describes the finding. They are kept separate from the normal-anatomy reference images and from the draft outlines in Explore.
        </p>
        <p className="mt-3 flex items-start gap-2 rounded-md border border-warn/30 bg-warn-soft/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink/85">
          <Info size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden />
          <span>
            Not medically reviewed by OrthoScope. Text is general teaching based on the source descriptions, not a diagnosis. Images are resized or converted to grayscale only; the original labels and arrows drawn by the source authors are kept and noted.
          </span>
        </p>
      </header>

      <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Filter cases by body part">
        <button
          type="button"
          aria-pressed={regionFilter === "all"}
          onClick={() => setRegionFilter("all")}
          className={clsx(
            "min-h-10 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
            regionFilter === "all" ? "border-ink bg-ink text-bg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
          )}
        >
          All {CASES.length}
        </button>
        {regions.map((region) => (
          <button
            key={region}
            type="button"
            aria-pressed={regionFilter === region}
            onClick={() => setRegionFilter(region)}
            className={clsx(
              "min-h-10 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
              regionFilter === region ? "border-ink bg-ink text-bg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            {region}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-4" aria-live="polite">
        {visible.map((item) => (
          <CaseCard key={item.id} item={item} open={Boolean(openIds[item.id])} onToggle={() => setOpenIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))} />
        ))}
      </div>

      <p className="mt-6 text-[11.5px] leading-relaxed text-faint">{CASES_NOTE}</p>
    </div>
  );
}
