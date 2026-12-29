"use client";

import Link from "next/link";
import { ArrowUpRight, Mail } from "lucide-react";
import { PrivacyControls } from "@/components/PrivacyControls";
import { usePageView } from "@/lib/hooks";
import { ANNOTATED_IMAGES, ANNOTATION_STRUCTURE_COUNT, annotationMethodLabel } from "@/lib/annotations";
import { EXPLORE_REGIONS, INTERACTIVE_IMAGE_COUNT } from "@/lib/explore";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { REFERENCE_IMAGES, REFERENCE_STACKS } from "@/lib/referenceImages";
import { CONTACT_EMAIL } from "@/lib/contact";
import { SITE_CREATOR, SITE_VERSION } from "@/lib/site";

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
            Most people meet medical images as a flat grey picture with no explanation. Textbooks label drawings; picture archiving systems are built for clinicians. OrthoScope sits in between: it uses real, publicly licensed teaching images and lets a visitor point at a structure to find out what it is.
          </p>
          <p>
            The first public prototype received feedback from professors, radiologists, orthopaedic surgeons, medical educators, anatomists and biomedical engineering researchers. Version 2.0 acts on the main themes: make the first interaction immediate, label only what can be labelled honestly, show sources clearly, compare views and methods, and keep advanced research tools out of the way until they are needed.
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
                [`${REFERENCE_IMAGES.length} X-ray and MRI reference images; ${REFERENCE_STACKS.length} CT slice stacks (${REFERENCE_STACKS.reduce((n, s) => n + s.sliceCount, 0)} slices)`, "Wikimedia Commons; CC0 1.0, public domain or CC BY-SA 4.0", "Real public normal-anatomy examples. Not DICOM. Not medically reviewed by OrthoScope. Not for diagnosis."],
                [`${ANNOTATION_STRUCTURE_COUNT} outline labels on ${ANNOTATED_IMAGES.length} X-rays`, `${methods.map(annotationMethodLabel).join("; ")}`, "Draft, unreviewed. Shown with a visible draft warning and dashed lines where structures overlap."],
                ["3D models, anatomical sections, CT/MRI labelled stacks", "Not integrated in 2.0", "Absent. No placeholder or invented content is shown."],
                ["Pathology / injury cases", "Not integrated in 2.0", "Absent. Normal anatomy is taught first; no diagnosis is claimed."],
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
          {EXPLORE_REGIONS.length} body regions are browsable. {INTERACTIVE_IMAGE_COUNT} of {REFERENCE_IMAGES.length} reference images currently carry interactive draft outlines. Images without reviewed outlines stay visible without labels.
        </p>
      </section>

      {/* Credits */}
      <section id="credits" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Sources and credits</h2>
        <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted">
          Every reference image is a public Wikimedia Commons file. The author, licence, source page and changes are listed below and are also shown next to each image in Explore and Compare. Licence texts are available in the <code className="font-mono text-[11px]">/reference-images/licenses/</code> folder.
        </p>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {[...REFERENCE_IMAGES, ...REFERENCE_STACKS].map((item) => (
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
                <a href={item.sourcePage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                  Source page <ArrowUpRight size={10} aria-hidden />
                </a>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
          Wikimedia Commons images are reused under their stated licences. Changes are limited to resizing, grayscale conversion, cropping, JPEG conversion and metadata removal, as listed. CC BY-SA 4.0 images remain under CC BY-SA 4.0. Draft outlines are original OrthoScope work.
        </p>
      </section>

      {/* Review */}
      <section id="review" className="mt-10 scroll-mt-20 border-t border-line pt-6">
        <h2 className="font-display text-[24px] font-semibold text-ink">Review status and corrections</h2>
        <div className="mt-2.5 grid gap-5 text-[13px] leading-relaxed text-muted md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div>
            <p>
              <span className="font-medium text-ink">No outline, note or lesson has been medically reviewed yet.</span> Every outline displays “Draft outline · not medically reviewed”. The two outline methods are disclosed on every selection: outlines traced over the knee X-rays with AI help, and computer-assisted contours on the hand X-ray.
            </p>
            <p className="mt-2">
              A partial, honest draft is better than a complete, invented atlas. That is why only {ANNOTATED_IMAGES.length} images are interactive. We do not list any professor, clinician or institution as a reviewer, partner or endorser unless they have explicitly agreed to that role.
            </p>
            <p className="mt-2">
              Qualified anatomists, radiologists and educators who want to check an outline or help review future content can write to{" "}
              <a href={`mailto:${EMAIL}`} className="font-medium text-accent hover:underline">{EMAIL}</a>{" "}
              or use the <Link href="/feedback" className="font-medium text-accent hover:underline">feedback form</Link> (choose “Incorrect anatomical labeling” and name the image and structure). Content metadata already records source, licence, method, reviewer status and review date fields so reviewed content can be marked as reviewed when that happens.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <h3 className="font-display text-[17px] font-semibold text-ink">What needs checking first</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed">
              <li>Knee AP and lateral outlines: patella and fibula overlap boundaries.</li>
              <li>Hand contours: bone ends are cut short where the contour follows dense cortex.</li>
              <li>Anatomy notes and lesson explanations: terminology and clinical framing.</li>
              <li>Missing content: elbow, wrist, ankle, foot, shoulder, chest, spine outlines.</li>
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
            "Draft outlines are hand-traced or computer-assisted, then checked by eye. They can be slightly offset from the true bone edge, and outlines for overlapping bones are marked with dashed lines.",
            "Compare places two separate public images side by side. They may come from different people; positions are never synchronized unless images are registered, and they are not registered here.",
            "MRI weighting explanations describe general principles. No pathology is diagnosed and no abnormal image is presented as a case.",
            "The Research section uses a synthetic knee MRI fixture. Model metrics and heatmaps describe synthetic data only and are not clinical evidence.",
            "No patient images are accepted, stored or shown. No accounts, no advertising and no third-party tracking are used.",
              "The owner console at /admin is private and protected by an owner token held on the server.",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2 border-t border-line pt-2">
                <span className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
        </ul>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          Full research methodology, validation notes and limitations from 1.0 are in the <Link href="/docs" className="font-medium text-accent hover:underline">documentation</Link> and the <Link href="/research" className="font-medium text-accent hover:underline">Research hub</Link>.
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
              Visit records are kept so historical totals do not drop over time. They contain no personal data. Automated browsers are not counted, and you can switch counting off for this browser at any time.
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
            <li>• Selection is never shown by colour alone: it adds a label, a thicker solid outline, a lock chip and the side panel text. Overlap is shown with dashes.</li>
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
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-teal">v{SITE_VERSION} · 2026-12-29</div>
            <div className="text-[13px] leading-relaxed text-muted">
              <span className="font-medium text-ink">Preview build.</span> New Explore with hover/tap identification on {ANNOTATED_IMAGES.length} X-rays ({ANNOTATION_STRUCTURE_COUNT} draft outlines), new Compare with 9 side-by-side presets and an MRI weighting question, daily anatomy challenge, simplified top navigation with five destinations, new visual system, new About and sources page, resource review document. Visitor records and the owner console are preserved.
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
