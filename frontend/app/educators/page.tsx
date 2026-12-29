"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Copy, Download, ExternalLink, FileCheck2, Printer, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { usePageView } from "@/lib/hooks";
import { REFERENCE_IMAGES, REFERENCE_STACKS } from "@/lib/referenceImages";
import { ANATOMY_EDUCATION } from "@/lib/anatomyEducation";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { COUNTS } from "@/lib/contentCounts";
import { SITE_CREATOR, SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";

const COLLECTIONS = [
  {
    id: "first-look",
    title: "First look at medical imaging",
    time: "30 minutes",
    audience: "High school and undergraduate learners",
    summary: "Introduce MRI, CT and X-ray with one real chest X-ray, one chest CT stack and two short lessons.",
    items: [
      { href: "/learn#mri_basics", label: "Lesson: What is an MRI?" },
      { href: "/learn#planes", label: "Lesson: Anatomical planes" },
      { href: "/reference?image=chest-pa", label: "Reference: Chest X-ray (PA)" },
      { href: "/reference?stack=chest-ct", label: "Reference: Chest CT stack (40 sampled slices)" },
    ],
    prompt: "Ask learners to name one thing that stays the same and one thing that changes when they move the CT slider.",
  },
  {
    id: "xray-views",
    title: "X-ray views and joints",
    time: "30–45 minutes",
    audience: "Anatomy and pre-health students",
    summary: "Compare two views of the same region and discuss why one view cannot show every structure.",
    items: [
      { href: "/reference?image=shoulder-grashey", label: "Shoulder: Grashey view" },
      { href: "/reference?image=shoulder-y", label: "Shoulder: Y view" },
      { href: "/reference?image=elbow-ap", label: "Elbow: AP view" },
      { href: "/reference?image=elbow-lateral", label: "Elbow: lateral view" },
      { href: "/reference?image=cervical-spine-ap", label: "Cervical spine: AP view" },
      { href: "/reference?image=cervical-spine-lateral", label: "Cervical spine: lateral view" },
    ],
    prompt: "Use the Anatomy Explorer to open a structure, then compare what each projection shows and what overlaps.",
  },
  {
    id: "ct-cross-sections",
    title: "CT and cross-sectional orientation",
    time: "30 minutes",
    audience: "Students meeting axial images for the first time",
    summary: "Scroll through sampled chest and abdomen/pelvis CT stacks and connect axial slices to anatomy.",
    items: [
      { href: "/reference?stack=chest-ct&slice=12", label: "Chest CT: slice 12 of 40" },
      { href: "/reference?stack=abdomen-pelvis-ct", label: "Abdomen and pelvis CT stack" },
      { href: "/learn#modalities", label: "Lesson: CT, MRI and X-ray compared" },
      { href: "/anatomy?has_view=1", label: "Anatomy Explorer: structures with viewable examples" },
    ],
    prompt: "Remind learners that each stack shows 40 evenly spaced slices, not a full DICOM volume, and that images are not medically reviewed.",
  },
  {
    id: "mri-model",
    title: "MRI and how a model reads slices",
    time: "45 minutes",
    audience: "Students and researchers new to imaging AI",
    summary: "Use the synthetic knee MRI workspace to separate anatomy from model inputs and heatmaps.",
    items: [
      { href: "/reference?image=knee-mri-pd-fs", label: "Reference: knee MRI PD TSE FS" },
      { href: "/reference?image=knee-mri-t1", label: "Reference: knee MRI T1 TSE" },
      { href: "/workspace?tour=1", label: "Workspace: hands-on guided walkthrough" },
      { href: "/learn#slices", label: "Lesson: Slices and planes" },
      { href: "/learn#preprocessing", label: "Lesson: Preprocessing" },
    ],
    prompt: "Ask learners to explain why a heatmap does not locate an injury and why the synthetic exam cannot establish clinical accuracy.",
  },
  {
    id: "evidence-bias",
    title: "Evidence, limitations and bias",
    time: "30 minutes",
    audience: "Advanced students, educators and researchers",
    summary: "Discuss what a controlled synthetic comparison can and cannot show, and how to report it.",
    items: [
      { href: "/learn#aggregation", label: "Lesson: Aggregation and attention" },
      { href: "/learn#overlay", label: "Lesson: Heatmaps" },
      { href: "/learn#validation", label: "Lesson: Validation and bias" },
      { href: "/research/model-comparison", label: "Matched model comparison" },
      { href: "/about#methods", label: "Methods and limitations" },
    ],
    prompt: "Ask learners to list three reasons synthetic AUROC does not prove clinical performance.",
  },
];

const ACTIVITIES = [
  {
    duration: "30 min",
    title: "Orientation: one image, three questions",
    steps: [
      "Open the chest X-ray in Reference images and identify the view label (PA).",
      "Open the chest CT stack and move to slice 12. Name one structure visible in cross-section.",
      "Use the Anatomy Explorer to find one structure that appears on the chest images and one that does not have a viewable example.",
    ],
    links: [
      { href: "/reference?image=chest-pa", label: "Chest X-ray" },
      { href: "/reference?stack=chest-ct&slice=12", label: "Chest CT slice 12" },
      { href: "/anatomy?has_view=1", label: "Anatomy Explorer" },
    ],
  },
  {
    duration: "60 min",
    title: "Classroom image review: views, limits and language",
    steps: [
      "In pairs, compare AP and lateral views of the knee or cervical spine using the two tabs or browser list.",
      "Write one accurate caption and one statement the image cannot support. Check the source and licence panel.",
      "Present the pair of images to the class and explain why neither image is a diagnosis.",
    ],
    links: [
      { href: "/reference?image=knee-ap", label: "Knee AP" },
      { href: "/reference?image=knee-lateral", label: "Knee lateral" },
      { href: "/reference?image=cervical-spine-ap", label: "Cervical spine AP" },
      { href: "/reference?image=cervical-spine-lateral", label: "Cervical spine lateral" },
    ],
  },
  {
    duration: "45 min",
    title: "AI explainability: what a heatmap can and cannot prove",
    steps: [
      "Complete the guided workspace walkthrough on one simulated knee MRI exam.",
      "Open the matched comparison and note the direction and size of the reported difference, including intervals.",
      "Debate: what extra evidence would be needed before a heatmap could guide clinical decisions?",
    ],
    links: [
      { href: "/workspace?tour=1", label: "Guided workspace walkthrough" },
      { href: "/research/model-comparison", label: "Matched comparison" },
      { href: "/about#methods", label: "Methods and limitations" },
    ],
  },
];

const REVIEW_COUNTS = [
  { label: "Reference images", value: REFERENCE_IMAGES.length, note: `${COUNTS.xrayImages} X-rays + ${COUNTS.mriImages} MRI + ${COUNTS.ctSliceImages} CT slices` },
  { label: "CT stacks", value: REFERENCE_STACKS.length, note: "40 sampled slices each" },
  { label: "Labelled volumes", value: COUNTS.volumes, note: `${COUNTS.volumeLabels} dataset labels · ${COUNTS.threeDModels} 3D surfaces` },
  { label: "Documented cases", value: COUNTS.cases, note: `${COUNTS.caseImages} images, kept apart from normal anatomy` },
  { label: "Anatomy entries", value: Object.keys(ANATOMY_EDUCATION).length, note: "41 have a viewable example" },
  { label: "Lessons", value: LESSON_CATALOG.length, note: "Each with activity and knowledge check" },
];
const REVIEW_TOTAL = REVIEW_COUNTS.reduce((sum, item) => sum + item.value, 0);

export default function EducatorsPage() {
  usePageView("educators");
  const [copied, setCopied] = useState<"cite" | "lesson" | "image" | null>(null);

  const copy = async (text: string, key: "cite" | "lesson" | "image") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 2200);
    } catch {
      setCopied(null);
    }
  };

  const citation = `${SITE_CREATOR}. (2026). OrthoScope: Interactive Musculoskeletal Imaging (Version ${SITE_VERSION}) [Computer software and educational resource]. Independent education and research initiative.`;
  const lessonExample = "https://orthoscope-education-y65uyy.freebuff.site/learn#planes";
  const imageExample = "https://orthoscope-education-y65uyy.freebuff.site/reference?stack=chest-ct&slice=12";

  return (
    <div className="mx-auto max-w-[1120px] space-y-10">
      <PageHeader
        eyebrow="Educators · physicians · reviewers"
        title="Use OrthoScope for teaching and review"
        subtitle="Ready-to-use teaching collections, classroom activities, shareable links and a structured medical-review packet. Free, no account, no patient uploads and no invented reviewers."
        actions={
          <>
            <Link href="/reference">
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-3.5 text-[13px] font-semibold text-bg hover:opacity-90">
                Open reference images <ArrowRight size={13} aria-hidden />
              </span>
            </Link>
            <Link href="/#regions">
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-semibold text-ink hover:border-ink">
                Coverage matrix
              </span>
            </Link>
          </>
        }
      />

      <Callout tone="warn" title="Education only — not a diagnostic tool" icon={<ShieldAlert size={16} aria-hidden />}>
        <p>
          OrthoScope is not a medical device and gives no diagnosis, injury grade or treatment advice. Public reference images are
          normal-anatomy examples from Wikimedia Commons and are not medically reviewed here. The model exercise uses synthetic knee MRI
          phantoms only. Do not ask students to send patient images or medical records.
        </p>
      </Callout>

      {/* ---------------------------------------------------- Teaching collections */}
      <section id="teaching-collections" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Ready-to-use teaching collections</div>
        <h2 className="font-display text-[26px] font-semibold leading-snug text-ink">Five short pathways through the platform</h2>
        <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted">
          Each collection links directly to an image, a CT slice or a lesson. Links open exactly that item, so you can share one link in a
          slide deck or class page. No sign-in is needed.
        </p>
        <div className="mt-4 divide-y divide-line border-y border-line">
          {COLLECTIONS.map((collection, index) => (
            <article key={collection.id} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[190px_minmax(0,1fr)]">
              <div>
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-teal">Collection {index + 1} · {collection.time}</span>
                <h3 className="mt-1 font-display text-[19px] font-semibold leading-snug text-ink">{collection.title}</h3>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{collection.audience}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] leading-relaxed text-muted">{collection.summary}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {collection.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:border-ink hover:bg-surface2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      {item.label} <ArrowUpRight size={11} aria-hidden />
                    </Link>
                  ))}
                </div>
                <p className="mt-2 rounded border-l-2 border-teal bg-surface px-3 py-2 text-[12px] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Discussion prompt.</span> {collection.prompt}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------- Classroom activities */}
      <section id="classroom" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Suggested classroom activities</div>
        <h2 className="font-display text-[26px] font-semibold leading-snug text-ink">Three lesson plans you can run today</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-3">
          {ACTIVITIES.map((activity) => (
            <Panel key={activity.title} title={activity.title} subtitle={`${activity.duration} · no account required`}>
              <ol className="space-y-2 text-[12.5px] leading-relaxed text-muted">
                {activity.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2">
                    <span className="mt-0.5 font-mono text-[10.5px] font-semibold text-teal">{index + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {activity.links.map((link) => (
                  <Link key={link.href} href={link.href} className="inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                    {link.label} <ArrowUpRight size={11} aria-hidden />
                  </Link>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------- Sharing and citation */}
      <section id="tools" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Shareable links, handouts and citation</div>
        <h2 className="font-display text-[26px] font-semibold leading-snug text-ink">Materials for slides, handouts and assignments</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <Panel title="Shareable links">
            <p className="text-[13px] leading-relaxed text-muted">
              Reference images, CT slices, lessons and anatomy entries have direct links that survive a refresh. Use the copy button in the
              gallery viewer for an exact image and slice. These examples show the link formats:
            </p>
            <ul className="mt-3 space-y-2.5 text-[12px] leading-relaxed">
              <li className="rounded border border-line bg-surface2/50 px-3 py-2">
                <div className="font-medium text-ink">CT stack at slice 12</div>
                <code className="mt-0.5 block break-all font-mono text-[11px] text-muted">{imageExample}</code>
                <button type="button" onClick={() => void copy(imageExample, "image")} className="mt-1.5 inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                  {copied === "image" ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {copied === "image" ? "Copied" : "Copy example link"}
                </button>
              </li>
              <li className="rounded border border-line bg-surface2/50 px-3 py-2">
                <div className="font-medium text-ink">Lesson deep link</div>
                <code className="mt-0.5 block break-all font-mono text-[11px] text-muted">{lessonExample}</code>
                <button type="button" onClick={() => void copy(lessonExample, "lesson")} className="mt-1.5 inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                  {copied === "lesson" ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {copied === "lesson" ? "Copied" : "Copy example link"}
                </button>
              </li>
            </ul>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Anatomy links use <code className="font-mono text-[11px]">/anatomy?structure=&lt;id&gt;</code>. Individual reference images include
              their full citation and licence in the detail panel.
            </p>
          </Panel>

          <div className="space-y-5">
            <Panel title="Citation">
              <blockquote className="rounded border-l-2 border-teal bg-surface2/50 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink">
                {citation}
              </blockquote>
              <button
                type="button"
                onClick={() => void copy(citation, "cite")}
                className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded border border-line-strong bg-surface px-3 text-[12px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                {copied === "cite" ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied === "cite" ? "Citation copied" : "Copy citation"}
              </button>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                Cite individual images with the author, title, Wikimedia Commons, licence and source link shown on each Reference images entry.
                This site is not a peer-reviewed publication. See{" "}
                <Link href="/about#cite" className="font-medium text-accent hover:underline">
                  About → Cite this work
                </Link>
                .
              </p>
            </Panel>
            <Panel title="Printable and presentation use">
              <ul className="space-y-2 text-[12.5px] leading-relaxed text-muted">
                <li className="flex items-start gap-2">
                  <Printer size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>
                    Use the <span className="font-medium text-ink">Print worksheet</span> button on any Learn lesson for a clean printable sheet
                    with writing space.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <FileCheck2 size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>
                    Use <span className="font-medium text-ink">Full screen</span> in the Reference viewer or the workspace display controls for
                    projection. Press <kbd className="rounded border border-line px-1 font-mono text-[10px]">Esc</kbd> to leave full screen.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ExternalLink size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                  <span>
                    Use the <Link href="/search" className="font-medium text-accent hover:underline">site search</Link> to find an exact anatomy entry,
                    image or lesson before sharing it.
                  </span>
                </li>
              </ul>
            </Panel>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- Review packet */}
      <section id="review-packet" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Medical and anatomy review packet</div>
        <h2 className="font-display text-[26px] font-semibold leading-snug text-ink">A structured review workflow for clinicians and educators</h2>
        <div className="mt-2 max-w-3xl space-y-2 text-[13px] leading-relaxed text-muted">
          <p>
            Every public reference image, anatomy entry and lesson is listed in one register with a stable ID, content version, route, source
            and licence. The register is ready for a qualified reviewer to check one item at a time.
          </p>
          <p className="rounded border border-warn/40 bg-warn-soft px-3 py-2 text-[12.5px] text-ink">
            <span className="font-semibold">Current status: no content has qualified medical review.</span> All {REVIEW_TOTAL} items are recorded as{" "}
            <code className="font-mono text-[11px]">not_reviewed</code>. No reviewer names, qualifications or endorsements are invented or displayed.
          </p>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {REVIEW_COUNTS.map((count) => (
            <div key={count.label} className="border-t border-ink/60 pt-2.5">
              <dt className="text-[11.5px] font-semibold text-ink">{count.label}</dt>
              <dd className="tnum mt-0.5 font-display text-[26px] font-semibold leading-none text-ink">{count.value}</dd>
              <dd className="mt-1 text-[11px] leading-snug text-muted">{count.note}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="/review/orthoscope-medical-review-packet.md"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink px-4 text-[13px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <Download size={14} aria-hidden /> Medical review packet (Markdown)
          </a>
          <a
            href="/review/orthoscope-review-register.csv"
            download
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13px] font-semibold text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <Download size={14} aria-hidden /> Review register (CSV, {REVIEW_TOTAL} items)
          </a>
          <Link
            href="/feedback"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13px] font-semibold text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            Send feedback <ArrowUpRight size={13} aria-hidden />
          </Link>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Panel title="How the review works">
            <ol className="space-y-2 text-[12.5px] leading-relaxed text-muted">
              <li><span className="font-medium text-ink">1. Open.</span> Use the route in the register or the items linked above.</li>
              <li><span className="font-medium text-ink">2. Check.</span> Compare the caption, view label, licence, description, caveat and broad structure links with the source page and standard references.</li>
              <li><span className="font-medium text-ink">3. Record.</span> Enter your name, qualifications, review date and one decision: <code className="font-mono text-[11px]">approved</code>, <code className="font-mono text-[11px]">corrections_required</code> or <code className="font-mono text-[11px]">reject</code>.</li>
              <li><span className="font-medium text-ink">4. Return.</span> Send the completed CSV through the channel where you received the packet. Do not edit the public build directly.</li>
            </ol>
          </Panel>
          <Panel title="What reviewers should know">
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-muted">
              <li>Structure links are broad navigation labels, not radiological annotations, measurements or findings.</li>
              <li>Public reference images are not DICOM, show no model output and are not disease-labelled.</li>
              <li>The 3 model exams are synthetic knee MRI phantoms; their metrics and heatmaps are not clinical evidence.</li>
              <li>Do not send patient information, records or images. Feedback is private to the project owner and is not clinical validation.</li>
              <li>A reviewer&apos;s name is never published without written permission and is never used to imply endorsement.</li>
            </ul>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
              Content version {SITE_VERSION} · last updated {SITE_LAST_UPDATED}. See{" "}
              <Link href="/about#limitations" className="font-medium text-accent hover:underline">
                limitations
              </Link>{" "}
              and{" "}
              <Link href="/about#methods" className="font-medium text-accent hover:underline">
                methods
              </Link>
              .
            </p>
          </Panel>
        </div>
      </section>

      <section id="physicians" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">For physicians and researchers</div>
        <h2 className="font-display text-[24px] font-semibold leading-snug text-ink">A quick look at how models consume images</h2>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">
          The Imaging Workspace separates raw slices, preprocessing previews, the exact model input stack and verified heatmaps for three
          computer-generated knee MRI exams. Use it to show why a heatmap is not an injury map, or to inspect how slice selection and
          aggregation affect a synthetic experiment. See the{" "}
          <Link href="/about#methods" className="font-medium text-accent hover:underline">methods</Link>,{" "}
          <Link href="/about#limitations" className="font-medium text-accent hover:underline">limitations</Link> and{" "}
          <Link href="/research/model-comparison" className="font-medium text-accent hover:underline">matched comparison</Link>.
        </p>
        <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">
          OrthoScope {SITE_VERSION} · content updated {SITE_LAST_UPDATED} · no diagnosis · no patient uploads
        </p>
      </section>
    </div>
  );
}
