"use client";

import Link from "next/link";
import { ArrowUpRight, Mail } from "lucide-react";
import { PrivacyControls } from "@/components/PrivacyControls";
import { usePageView } from "@/lib/hooks";
import { ANNOTATED_IMAGES, ANNOTATION_STRUCTURE_COUNT, annotationMethodLabel } from "@/lib/annotations";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { COUNTS } from "@/lib/contentCounts";
import { CASE_IMAGES } from "@/lib/cases";
import { REFERENCE_IMAGES, REFERENCE_STACKS } from "@/lib/referenceImages";
import { VOLUMES } from "@/lib/volumes";
import { CONTACT_EMAIL } from "@/lib/contact";
import { SITE_CREATOR, SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";

const EMAIL = CONTACT_EMAIL || "orthoscope28@gmail.com";
const INSTAGRAM = "https://www.instagram.com/orthoscopeai/";

const SECTIONS = [
  { id: "why", label: "Why it exists" },
  { id: "real", label: "Real vs draft" },
  { id: "credits", label: "Sources & credits" },
  { id: "review", label: "Review status" },
  { id: "methods", label: "Methods & limits" },
  { id: "privacy", label: "Privacy" },
  { id: "accessibility", label: "Accessibility" },
  { id: "versions", label: "Version history" },
];

export default function AboutPage() {
  usePageView("about");
  const methods = Array.from(new Set(ANNOTATED_IMAGES.map((i) => i.annotationMethod)));

  return (
    <div className="mx-auto max-w-[1080px]">
      <header className="max-w-3xl">
        <div className="eyebrow">About OrthoScope</div>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.06] tracking-tight text-ink sm:text-[42px]">
          Help people understand what they are looking at.
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          OrthoScope is an independent, student-founded education project by {SITE_CREATOR}. It helps students and curious visitors read medical images: choose a body part, open a real image, identify a structure, learn what it does, compare how it looks across imaging methods, and test understanding. It is not a medical device and does not give diagnoses.
        </p>
      </header>

      <nav aria-label="On this page" className="mt-5 flex flex-wrap gap-x-4 gap-y-1 border-y border-line py-2.5 text-[12px]">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-8 items-center text-muted hover:text-accent hover:underline">
            {s.label}
          </a>
        ))}
      </nav>

      {/* Why */}
      <section id="why" className="mt-8 scroll-mt-20">
        <h2 className="font-display text-[24px] font-semibold text-ink">Why OrthoScope exists</h2>
        <div className="mt-2.5 grid gap-5 text-[13.5px] leading-relaxed text-muted md:grid-cols-2">
          <p>
            Most people meet medical images as a flat gray picture with no explanation. Textbooks label drawings; picture archiving systems are built for clinicians. OrthoScope sits in between: it uses real, publicly licensed teaching images and lets a visitor point at a structure to find out what it is.
          </p>
          <p>
            The first public prototype received feedback from professors, radiologists, orthopedic surgeons, medical educators, anatomists and biomedical engineering researchers. Version 2.0 acts on the main themes: make the first interaction immediate, label only what can be labeled honestly, show sources clearly, compare views and methods, and keep advanced research tools out of the way until they are needed.
          </p>
        </div>
        <div className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-3">
          {[
            { title: "For students", body: "High school, undergraduate, premedical and beginning anatomy students, sports medicine students and anyone curious about imaging." },
            { title: "For educators", body: "Anatomy, STEM and radiology teachers who want a simple in-class demonstration with visible provenance." },
            { title: "For reviewers", body: "Clinicians and anatomists who can check a draft outline and report a correction. Corrections are welcome and recorded." },
          ].map((c) => (
            <div key={c.title} className="border-t border-ink/60 pt-2.5">
              <h3 className="text-[13px] font-semibold text-ink">{c.title}</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Real vs draft */}
      <section id="real" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">What is real here, and what is draft</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">
                <th className="py-2 pr-4 font-semibold">Content</th>
                <th className="py-2 pr-4 font-semibold">Origin</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {[
                [`${COUNTS.referenceImages} reference images (${COUNTS.xrayImages} X-rays, ${COUNTS.mriImages} MRI slices, ${COUNTS.ctSliceImages} CT slices); ${COUNTS.ctStacks} CT slice stacks (${COUNTS.stackSlices} slices)`, "Wikimedia Commons; CC0 1.0, public domain, CC BY 4.0, CC BY-SA 4.0 or CC BY-SA 3.0", "Real public normal-anatomy examples. Not DICOM. Not medically reviewed by OrthoScope. Not for diagnosis."],
                [`${COUNTS.volumes} real volumetric series (${COUNTS.ctVolumes} CT, ${COUNTS.mriVolumes} MRI) with ${COUNTS.volumeLabels} dataset labels`, "TotalSegmentator CT-Lite case s0147; TotalSegmentator MRI v3 case s0666 (CC BY 4.0)", "Real volumes shown in three planes with a shared crosshair, windowing and orientation markers. Labels are the dataset's automatic segmentations: unreviewed, not expert annotations."],
                [`${COUNTS.annotationInstances} draft annotations on ${COUNTS.labelledImages} images (${COUNTS.draftOutlines} outlines on ${COUNTS.outlineImages} X-rays, ${COUNTS.landmarkPoints} landmark points on ${COUNTS.landmarkImages} images)`, `${methods.map(annotationMethodLabel).join("; ")}`, "Draft, unreviewed. Every selection is marked as a draft outline or draft landmark point, with a visible warning; overlapping outlines use dashed lines."],
                [`${COUNTS.threeDModels} simplified 3D surfaces`, "Derived from the CT dataset label masks (marching cubes, decimated)", "Teaching aids only. Unreviewed, simplified and not measurements."],
                [`${COUNTS.cases} documented pathology cases (${COUNTS.caseImages} images)`, "Wikimedia Commons files whose source pages describe the finding (CC0 1.0, CC BY 4.0, CC BY-SA 3.0 or 4.0)", "Kept apart from normal references. General teaching based on the source. Not medically reviewed; not a diagnosis."],
                ["Knee MRI workspace and model comparison (Research)", "Project-generated synthetic fixture", "Computer-generated demo. Tests software and teaching only. No clinical evidence."],
                [`${LESSON_CATALOG.length} interactive lessons and the daily challenge`, "Original OrthoScope content using the images above", "Educational. Not medically reviewed."],
              ].map((row) => (
                <tr key={row[0]} className="border-b border-line align-top">
                  <td className="py-2.5 pr-4 font-medium text-ink">{row[0]}</td>
                  <td className="py-2.5 pr-4">{row[1]}</td>
                  <td className="py-2.5">{row[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
          {COUNTS.regions} body regions are browsable. {COUNTS.labelledImages} of {COUNTS.referenceImages} reference images carry {COUNTS.annotationInstances} interactive draft annotations ({COUNTS.draftOutlines} outlines and {COUNTS.landmarkPoints} landmark points), {COUNTS.cases} documented cases add {COUNTS.caseImages} images, and {COUNTS.volumes} real volumes carry {COUNTS.volumeLabels} dataset labels. Across annotations and volumes there are {COUNTS.labelInstances} label instances covering {COUNTS.uniqueLabelledStructures} unique anatomical structures. Images without annotations stay visible without labels. Externally reviewed annotations: {COUNTS.externallyReviewedAnnotations}.
        </p>
      </section>

      {/* Credits */}
      <section id="credits" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Sources and credits</h2>
        <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted">
          Every reference image is a public Wikimedia Commons file. The author, license, source page and changes are listed below and are also shown next to each image in Explore and Compare. License texts are available in the <code className="font-mono text-[11px]">/reference-images/licenses/</code> folder.
        </p>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {[
            ...[...REFERENCE_IMAGES, ...REFERENCE_STACKS].map((item) => ({ id: item.id, title: item.title, subtitle: item.subtitle, changes: item.changes, author: item.author, license: item.license, sourcePage: item.sourcePage })),
            ...VOLUMES.map((v) => ({ id: `vol-${v.id}`, title: v.title, subtitle: `${v.modality} volume`, changes: v.changes, author: v.author, license: v.license, sourcePage: v.sourceUrl })),
            ...CASE_IMAGES.map((c) => ({ id: `case-${c.id}`, title: c.title, subtitle: `Documented case image · ${c.modality}`, changes: c.changes, author: c.author, license: c.license, sourcePage: c.sourcePage })),
          ].map((item) => (
            <li key={item.id} className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">
                  {item.title} <span className="font-normal text-muted">— {item.subtitle}</span>
                </div>
                <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{item.changes}</div>
              </div>
              <div className="min-w-0 text-[11.5px] leading-relaxed text-muted">
                <div>
                  {item.author} · <span className="font-medium text-ink">{item.license}</span>
                </div>
                <a href={item.sourcePage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent underline decoration-line-strong underline-offset-2 hover:decoration-accent">
                  Source page <ArrowUpRight size={10} aria-hidden />
                </a>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
          Wikimedia Commons images are reused under their stated licenses. Changes are limited to resizing, grayscale conversion, cropping, JPEG conversion and metadata removal, as listed. CC BY-SA 4.0, CC BY-SA 3.0 and CC BY 4.0 material remains under the same license. The two volumes are CC BY 4.0 data from TotalSegmentator, cropped, resampled and renumbered as listed. Draft outlines are original OrthoScope work.
        </p>
      </section>

      {/* Review */}
      <section id="review" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Review status and corrections</h2>
        <div className="mt-2.5 grid gap-5 text-[13px] leading-relaxed text-muted md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div>
            <p>
              <span className="font-medium text-ink">No annotation, case, note or lesson has been medically reviewed yet.</span> Every outline is labeled “Draft outline” and every landmark point “Draft landmark”, with a not-medically-reviewed warning. The method is disclosed on every selection: outlines traced with AI help, computer-assisted contours, and manually placed point landmarks.
            </p>
            <p className="mt-2">
              A partial, honest draft is better than a complete, invented atlas. That is why {ANNOTATED_IMAGES.length} of {COUNTS.referenceImages} reference images carry interactive annotations, and why unannotated images are shown plainly. We do not list any professor, clinician or institution as a reviewer, partner or endorser unless they have explicitly agreed to that role.
            </p>
            <p className="mt-2">
              Qualified anatomists, radiologists and educators who want to check an outline or help review future content can write to{" "}
              <a href={`mailto:${EMAIL}`} className="font-medium text-accent hover:underline">{EMAIL}</a>{" "}
              or use the <Link href="/feedback" className="font-medium text-accent hover:underline">feedback form</Link> (choose “Incorrect anatomical label” and name the image and structure). Content metadata already records source, license, method, reviewer status and review date fields so reviewed content can be marked as reviewed when that happens.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <h3 className="font-display text-[17px] font-semibold text-ink">What needs checking first</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed">
              <li>Knee AP and lateral outlines: patella and fibula overlap boundaries.</li>
              <li>Hand contours: bone ends are cut short where the contour follows dense cortex.</li>
              <li>Point landmarks on the pelvis, chest, shoulder, wrist, elbow, ankle, foot, cervical spine, skull and brain MRI: check position, name and laterality (left versus right).</li>
              <li>Anatomy notes, lesson explanations, quiz answers and documented case summaries: terminology, framing and source alignment.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Methods */}
      <section id="methods" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Methods and limitations</h2>
        <ul className="mt-2.5 grid gap-x-8 gap-y-2 text-[13px] leading-relaxed text-muted md:grid-cols-2">
          {[
            "Reference images are normal-anatomy examples, converted to JPEG and resized for the web. They are not DICOM, contain no measurements and are not a substitute for a diagnostic viewer.",
            "Draft outlines are hand-traced or computer-assisted, then checked by eye. Draft landmark points mark one recognizable location, not a boundary. Both can be slightly offset from the true anatomy and are unreviewed; outlines for overlapping bones use dashed lines.",
            "Compare places two separate public images side by side. They may come from different people; positions are never synchronized unless images are registered, and they are not registered here.",
            "Reference images are normal examples. Documented cases are pathology examples described by their public source; OrthoScope does not diagnose them locally or claim specialist review.",
            "The Research section uses a simulated knee MRI fixture. Model metrics and heatmaps describe simulated data only and are not clinical evidence.",
            "No patient images are accepted, stored or shown. No accounts, no advertising and no third-party tracking are used. A simple page counter records anonymous events as described under Privacy.",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2 border-t border-line pt-2">
                <span className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
        </ul>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          Methods, validation notes and limitations are in the <Link href="/docs" className="font-medium text-accent hover:underline">documentation</Link> and the <Link href="/research" className="font-medium text-accent hover:underline">Research hub</Link>.
        </p>
      </section>

      {/* Privacy */}
      <section id="privacy" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Privacy and visitor counting</h2>
        <div className="mt-2.5 grid gap-5 text-[13px] leading-relaxed text-muted md:grid-cols-2">
          <div>
            <p>
              OrthoScope counts visits so the owner can see whether the site is useful. It stores anonymous event records: the page or action, a coarse device type, a referral category and a random session id kept in the browser tab. It does not use cookies, accounts, IP-based profiles, fingerprints or third-party trackers.
            </p>
            <p className="mt-2">
              Usage events are kept for up to 180 days and contain no personal data. Feedback is kept only while it is useful for improving the platform. Automated browsers are not counted, and you can switch counting off for this browser at any time.
            </p>
            <p className="mt-2">
              Feedback is voluntary. Do not include personal medical information or anyone else&apos;s private details. The feedback inbox is visible only to the owner. <Link href="/feedback" className="font-medium text-accent hover:underline">Open feedback</Link>.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <h3 className="font-display text-[17px] font-semibold text-ink">Your choice</h3>
            <div className="mt-2">
              <PrivacyControls showToggle />
            </div>
          </div>
        </div>
      </section>

      {/* Accessibility */}
      <section id="accessibility" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Accessibility</h2>
        <div className="mt-2.5 grid gap-5 text-[13px] leading-relaxed text-muted md:grid-cols-2">
          <ul className="space-y-1.5">
            <li>• The annotated viewer works from the keyboard: Tab to the scan, arrow keys move between structures, Enter selects, Escape clears, + and − zoom, 0 resets.</li>
            <li>• Every structure also has a text button below the scan, so no one needs precise pointing or a mouse.</li>
            <li>• Selection is never shown by color alone: it adds a label, a thicker solid outline, a lock chip and the side panel text. Overlap is shown with dashes.</li>
            <li>• Images have descriptive alternative text; controls have labels and visible focus rings; animations respect reduced-motion settings.</li>
          </ul>
          <ul className="space-y-1.5">
            <li>• Both light and dark themes are checked for text contrast.</li>
            <li>• Touch targets for the viewer controls and navigation are at least 40–44 pixels.</li>
            <li>• Known gaps: a formal WCAG 2.2 AA audit with assistive-technology users has not been completed; draft outlines are not a reviewed alternative to a textbook; some legacy research pages are dense and desktop-oriented.</li>
            <li>• Found a barrier? Please report it on the <Link href="/feedback" className="font-medium text-accent hover:underline">feedback form</Link>.</li>
          </ul>
        </div>
      </section>

      {/* Versions */}
      <section id="versions" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Version history</h2>
        <ol className="mt-3 space-y-4" style={{ listStyle: "none" }}>
          <li className="grid gap-x-6 gap-y-1 sm:grid-cols-[150px_minmax(0,1fr)]">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-teal">v{SITE_VERSION} · {SITE_LAST_UPDATED}</div>
            <div className="text-[13px] leading-relaxed text-muted">
              <span className="font-medium text-ink">Release candidate.</span> {COUNTS.referenceImages} reference images ({COUNTS.xrayImages} X-rays, {COUNTS.mriImages} MRI slices, {COUNTS.ctSliceImages} CT slices), {COUNTS.volumes} real labeled volumes with {COUNTS.volumeLabels} dataset labels, {COUNTS.threeDModels} simplified 3D surfaces, {COUNTS.cases} documented pathology cases ({COUNTS.caseImages} images), {COUNTS.comparisons} comparison activities, {COUNTS.regions} body regions and {COUNTS.lessons} lessons organized into four learning pathways. Explore now shows {COUNTS.annotationInstances} draft annotations on {COUNTS.labelledImages} images: {COUNTS.draftOutlines} outlines and {COUNTS.landmarkPoints} point landmarks, all unreviewed. Adds educator assignment links, QR codes, printable worksheets, classroom mode, contextual feedback (anonymous, local progress by default), a fuller owner analytics funnel, and a medical review workflow with preserved history. No content is claimed to be expert-reviewed.
            </div>
          </li>
          <li className="grid gap-x-6 gap-y-1 sm:grid-cols-[150px_minmax(0,1fr)]">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint">v1.0.0 · 2026-12-24</div>
            <div className="text-[13px] leading-relaxed text-muted">
              First public release: 15 X-ray and 2 MRI reference images, 2 sampled CT stacks, 54-entry anatomy explorer, 12 interactive lessons, synthetic knee MRI workspace and matched model comparison, owner console with analytics and feedback. Hosted since 2026-12-24 (API on Render with persistent disk).
            </div>
          </li>
        </ol>
      </section>

      {/* Contact */}
      <section id="contact" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Contact</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <a href={`mailto:${EMAIL}`} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-accent hover:underline">
            <Mail size={14} aria-hidden /> {EMAIL}
          </a>
          <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
            Instagram: @orthoscopeai <ArrowUpRight size={12} aria-hidden />
          </a>
          <Link href="/feedback" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
            Feedback form <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-faint">
          OrthoScope is for education and research only. It is not a medical device and does not provide diagnosis or treatment advice. If you have a medical question, contact a qualified health professional.
        </p>
      </section>
    </div>
  );
}
