"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ImagingAvailability } from "@/components/ImagingAvailability";
import { PrivacyControls } from "@/components/PrivacyControls";
import { useApi, usePageView } from "@/lib/hooks";
import type { AnatomyResponse } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { DISCLAIMER } from "@/lib/labels";
import { CONTACT_EMAIL, feedbackEmailConfigured } from "@/lib/contact";
import { SITE_CREATOR, SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";
import { ANATOMY_EDUCATION } from "@/lib/anatomyEducation";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { AVAILABLE_REGIONS, IMAGING_REGIONS, REFERENCE_ONLY_REGIONS } from "@/lib/imagingAvailability";
import {
  REFERENCE_CC0_IMAGES,
  REFERENCE_CT_SLICE_COUNT,
  REFERENCE_IMAGES,
  REFERENCE_SELECTION_COUNT,
  REFERENCE_STACKS,
  REFERENCE_STRUCTURE_IDS,
} from "@/lib/referenceImages";

const AUDIENCES = [
  { title: "Students", body: "High-school and undergraduate learners who meet anatomy and medical imaging for the first time. Explore mode uses plain words and guided steps." },
  { title: "Educators", body: "Teachers and lecturers who want a free, no-account demonstration of slices, planes, preprocessing and model heatmaps that stays honest about limits." },
  { title: "Researchers", body: "Researchers who want to check how the model comparison is set up. Research mode shows dataset, preprocessing and verification details." },
  { title: "Healthcare professionals", body: "Clinicians and imaging staff who want a quick look at how models consume scans and why a heatmap is not an injury map." },
  { title: "General visitors", body: "Anyone curious about medical imaging. No background is assumed and no personal data is required." },
];

export default function AboutPage() {
  usePageView("about");
  const capsRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const anatomyRes = useApi<AnatomyResponse>("/api/anatomy");
  const cap = capsRes.data;
  const anatomy = anatomyRes.data;
  const studies = cap?.viewable_studies ?? cap?.datasets?.public?.[0]?.total_exams ?? 0;
  const lessons = cap?.lessons?.count ?? 12;
  const structures = anatomy?.stats?.structures ?? anatomy?.structures?.length ?? 0;
  const withView = anatomy
    ? anatomy.structures.filter((s) => (s.example_cases ?? []).length > 0 || REFERENCE_STRUCTURE_IDS.has(s.id)).length
    : REFERENCE_STRUCTURE_IDS.size;
  const xrayCount = REFERENCE_IMAGES.filter((image) => image.modality === "X-ray").length;
  const mriCount = REFERENCE_IMAGES.filter((image) => image.modality === "MRI").length;

  const capabilities = [
    `Interactive imaging workspace: ${studies || 3} simulated knee MRI exams, three planes, Original / Processed preview / Model input views and verified heatmaps.`,
    `${lessons} interactive lessons from "What is an MRI?" to validation and bias, each with a hands-on activity and a knowledge check.`,
    `Anatomy Explorer: ${structures || 54} bones, joints and soft-tissue entries on an anterior and posterior schematic body map, with an availability filter, site search and related structures. ${withView} entries have a viewable example.`,
    "One matched model comparison: mean pooling versus attention over the same slices with everything else fixed.",
    "Explore mode and Research mode, switchable without losing the current case, slice or plane.",
    `Reference gallery: ${REFERENCE_SELECTION_COUNT} viewable public selections — ${REFERENCE_IMAGES.length} single images (${xrayCount} X-rays and ${mriCount} knee MRI slices) and ${REFERENCE_STACKS.length} sampled CT stacks (${REFERENCE_CT_SLICE_COUNT} axial slices) from Wikimedia Commons. ${AVAILABLE_REGIONS.length} of ${IMAGING_REGIONS.length} prioritized regions have viewable images; ${REFERENCE_ONLY_REGIONS.length} remains reference only. No public bone models yet.`,
    "Site-wide local search across anatomy, reference images, lessons and research notes. Searches run in the browser and are not sent to a server.",
    `Teaching tools: ready-to-use collections, classroom activities, shareable links, citations, printable worksheets and an editable medical review register with ${REFERENCE_SELECTION_COUNT + Object.keys(ANATOMY_EDUCATION).length + LESSON_CATALOG.length} items. No content is marked medically reviewed yet.`,
  ];

  return (
    <div className="mx-auto max-w-[1120px] space-y-10">
      <PageHeader
        eyebrow="Independent education and research initiative"
        title="About OrthoScope"
        subtitle={`OrthoScope is an independent educational and research initiative created by ${SITE_CREATOR}. It helps students, educators and researchers explore musculoskeletal anatomy and medical imaging step by step, and understand what imaging models can and cannot tell us.`}
        actions={
          <>
            <Link href="/workspace">
              <Button variant="primary" size="md">
                Open the workspace <ArrowRight size={14} aria-hidden />
              </Button>
            </Link>
            <Link href="/feedback">
              <Button variant="secondary" size="md">
                Send feedback
              </Button>
            </Link>
          </>
        }
      />

      <Callout tone="warn" title="Education and research only" icon={<ShieldAlert size={16} aria-hidden />}>
        <p>{DISCLAIMER}</p>
        <p className="mt-1">
          OrthoScope is not a medical device and has not been reviewed or approved by any regulator (for example FDA, CE or MDR). It
          does not give diagnoses, injury grades or treatment advice. Do not use it for medical decisions.
        </p>
      </Callout>

      {/* ------------------------------------------------------------ Why */}
      <section aria-labelledby="why-heading" className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <div className="eyebrow mb-1">Why OrthoScope exists</div>
          <h2 id="why-heading" className="font-display text-[26px] font-semibold leading-snug text-ink">
            Medical imaging is hard to learn when it is shown all at once
          </h2>
          <div className="mt-3 space-y-3 text-[13.5px] leading-relaxed text-muted">
            <p>
              Musculoskeletal imaging sits at the meeting point of anatomy, physics and computer science. A learner usually meets it as a
              finished report or a fast slideshow: hundreds of images, dense terms, and no safe place to experiment. At the same time,
              artificial-intelligence tools are entering radiology with confident-looking heatmaps that are easy to misread.
            </p>
            <p>
              OrthoScope was created to fix that gap. It breaks the subject into small, interactive steps: move through one slice, change
              one plane, compare a raw image with a preprocessed model input, then ask what a highlighted region really means. Each lesson
              states its limits in plain words.
            </p>
            <p>
              The project is free, needs no account and accepts no patient images. It is intentionally honest about what is not ready:
              real diagnostic multi-region image series, the private atlas and qualified medical review still wait for the right permissions and expert checks. The public reference gallery adds normal-anatomy X-rays, sampled CT stacks and two MRI slices now.
            </p>
          </div>
        </div>
        <Panel title="Who it is for" subtitle="No medical background is required. Explore mode is the default.">
          <ul className="space-y-3">
            {AUDIENCES.map((a) => (
              <li key={a.title} className="border-l-2 border-line-strong pl-3">
                <div className="text-[13px] font-semibold text-ink">{a.title}</div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{a.body}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </section>

      {/* ------------------------------------------------------ What it does */}
      <section aria-labelledby="now-heading" className="border-t border-line pt-7">
        <div className="eyebrow mb-1">Current capabilities</div>
        <h2 id="now-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          What OrthoScope does today
        </h2>
        <ul className="mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2">
          {capabilities.map((line) => (
            <li key={line} className="flex items-start gap-2.5 border-t border-ink/60 pt-2.5 text-[13px] leading-relaxed text-muted">
              <span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px]">
          <Link href="/#regions" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
            See imaging availability by category <ArrowUpRight size={12} aria-hidden />
          </Link>
          <Link href="/#methods" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
            Read methods and limitations <ArrowUpRight size={12} aria-hidden />
          </Link>
          <Link href="/anatomy?has_view=1" className="inline-flex min-h-10 items-center gap-1 font-medium text-accent hover:underline">
            Browse anatomy with available imaging <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
      </section>

      {/* -------------------------------------------------------- Methodology */}
      <section id="methods" aria-labelledby="method-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Research methodology</div>
        <h2 id="method-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Small, controlled questions — with the limits stated
        </h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-3">
          <Panel title="Controlled model comparison">
            <p className="text-[13px] leading-relaxed text-muted">
              Two small models are trained on a synthetic knee fixture: one averages slice features (mean pooling), the other learns a
              weight for each slice (attention). Encoder, data, splits and seed stay fixed. Reported differences are paired comparisons
              with bootstrap intervals, not rankings of clinical skill.
            </p>
          </Panel>
          <Panel title="Verified before display">
            <p className="text-[13px] leading-relaxed text-muted">
              A heatmap appears only when the image stack, preprocessing transform, slice indices and stored explanation map pass
              alignment checks together. The workspace shows exactly which slices and transform the model received, and refuses to draw
              a mismatched or stale map. The same separation applies to reference images: they are never shown with model predictions or
              heatmaps.
            </p>
          </Panel>
          <Panel title="Synthetic model exams, public reference images">
            <p className="text-[13px] leading-relaxed text-muted">
              The 3 model exams are computer-generated knee MRI phantoms, not patient scans. Results say nothing about clinical accuracy,
              and the phantom must never be used to teach anatomical identification. Public reference images are separate normal-anatomy
              examples from Wikimedia Commons, with source, changes and licence shown for every item.
            </p>
          </Panel>
        </div>
        <p className="mt-4 rounded-md border border-line bg-surface px-4 py-3 text-[12.5px] leading-relaxed text-muted">
          <span className="font-medium text-ink">What the results do not mean:</span> synthetic AUROC, AUPRC and heatmaps check the
          software pipeline and the teaching flow. They are not external validation, not evidence of diagnostic performance, and not a
          substitute for reader review on real, licensed data. Reporting follows CLAIM 2024 and TRIPOD+AI as reporting aids (see
          docs/reporting-checklist.md in the source archive); model cards, resolved configurations, patient-level split checks,
          confidence intervals, failure-case analysis and disagreement views stay in the full research application. No real-data model
          performance is claimed.
        </p>
      </section>

      {/* ---------------------------------------------------- Availability */}
      <section className="border-t border-line pt-7">
        <ImagingAvailability compact />
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Currently {AVAILABLE_REGIONS.length} of {IMAGING_REGIONS.length} prioritized regions have viewable images: simulated knee MRI,
          {xrayCount} public reference X-rays including the cervical spine, chest and abdomen/pelvis CT slice stacks, and {mriCount} public
          knee MRI slices.{" "}
          {REFERENCE_ONLY_REGIONS.length} prioritized region{REFERENCE_ONLY_REGIONS.length === 1 ? " is" : "s are"} reference only
          ({REFERENCE_ONLY_REGIONS.map((region) => region.name).join(", ")}). Public reference images are normal-anatomy examples from
          Wikimedia Commons and are not medically reviewed here.{" "}
          <Link href="/reference" className="font-medium text-accent hover:underline">
            Open Reference images
          </Link>
          .
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          Public reference image credits are listed in full in the{" "}
          <Link href="#credits" className="font-medium text-accent hover:underline">
            Image credits
          </Link>{" "}
          section below and on every image in Reference images.
        </p>
      </section>

      {/* ------------------------------------------------------- Limitations */}
      <section id="limitations" aria-labelledby="limits-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Limitations</div>
        <h2 id="limits-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          What is not done yet
        </h2>
        <ul className="mt-4 grid gap-x-8 gap-y-2.5 md:grid-cols-2">
          {[
            "The imaging workspace has only 3 simulated knee MRI exams. Other body regions have public normal-anatomy reference X-rays, CT slices or MRI slices only — no model exams or heatmaps.",
            "Public reference images come from Wikimedia Commons (CC0 1.0, verified public domain for two cervical spine X-rays, and CC BY-SA 4.0). They are not DICOM, not a diagnostic case library, not labelled for disease and not medically reviewed by OrthoScope. The CT stacks show 40 evenly spaced slices, not full volumes.",
            "One prioritized region (skull and jaw) remains reference only. Individual small bones, such as the carpal bones, are not labelled in this edition; structure links are broad navigation labels, not annotations.",
            "The separate private owner-preview atlas (CT volumes from other sources and finger shape models) remains private, unreviewed and not published; some image rights are unresolved.",
            "The visible lessons and anatomy text have not been reviewed by a qualified clinician or anatomist. Do not treat them as verified medical teaching.",
            "No human pilot, usability study or independent accessibility review has finished yet.",
            "No clinical validation, external validation or regulatory clearance exists. This is not a medical device.",
            "No public view-count dashboard is active on the static site yet. Analytics and stored feedback require a configured external collector (see Privacy below); without one, the site sends no analytics and offers an honest copy fallback for feedback.",
          ].map((line) => (
            <li key={line} className="flex items-start gap-2.5 border-t border-line pt-2.5 text-[13px] leading-relaxed text-muted">
              <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* --------------------------------------------------------- Future */}
      <section aria-labelledby="future-heading" className="border-t border-line pt-7">
        <div className="eyebrow mb-1">Future development</div>
        <h2 id="future-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Where the project goes next
        </h2>
        <ol className="mt-4 space-y-3">
          {[
            { n: "01", title: "Rights-cleared multi-region imaging", body: "Clear licences for open CT, MRI, X-ray and anatomical models, verify orientation and spacing, then have a qualified reader review each example before it is shown." },
            { n: "02", title: "Human pilot testing", body: "Run the prepared pilot kit with real students and educators, record findings honestly and fix what confuses them. Usability testing stays separate from clinical validation." },
            { n: "03", title: "Owner analytics and feedback", body: "Enable privacy-conscious aggregate counting and feedback storage on the public edition through a server-side collector, with an owner-only dashboard and data retention limits." },
            { n: "04", title: "More reviewed lessons and atlas content", body: "Expand region coverage and add reviewed diagrams only when provenance, licences and expert checks are complete." },
          ].map((s) => (
            <li key={s.n} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 border-t border-line pt-3">
              <span className="font-mono text-[11px] font-semibold tracking-widest text-teal">{s.n}</span>
              <div>
                <h3 className="font-display text-[17px] font-semibold leading-snug text-ink">{s.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ----------------------------------------------------- Responsible AI */}
      <section id="ai-disclosure" aria-labelledby="ai-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Responsible AI</div>
        <h2 id="ai-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          AI-assisted development, disclosed plainly
        </h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-3 text-[13.5px] leading-relaxed text-muted">
            <p>
              <span className="font-medium text-ink">AI was used as a coding and writing assistant.</span> Software code, interface text,
              documentation and some lesson drafts were prepared with AI coding assistants (including Freebuff) under the creator&apos;s
              direction, review and testing. AI assistance does not transfer responsibility: {SITE_CREATOR} remains responsible for
              everything published here.
            </p>
            <p>
              <span className="font-medium text-ink">AI did not create the data or the results.</span> The synthetic fixture is produced
              by deterministic procedural code, not by a generative model. Heatmaps and metrics are computed by the research pipeline from
              stored artifacts. No AI tool writes research results, and the code fails closed when data is missing.
            </p>
            <p>
              <span className="font-medium text-ink">AI is not used to give medical advice.</span> No diagnosis, treatment suggestion or
              patient-specific output is generated. Lessons that discuss AI models explain their limits and never present a heatmap as an
              injury map.
            </p>
          </div>
          <Panel title="Guiding principles">
            <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
              <li>Show only content whose source and licence allow it.</li>
              <li>Label synthetic images every time; never present them as real anatomy.</li>
              <li>Keep reference images separate from model cases, model inputs and heatmaps.</li>
              <li>Say what is missing before claiming what is present.</li>
              <li>Keep visitor measurement aggregate, optional and free of identifiers.</li>
              <li>Ask a qualified person to review medical and anatomical text before calling it verified.</li>
            </ul>
          </Panel>
        </div>
      </section>

      {/* ------------------------------------------------------ Accessibility */}
      <section id="accessibility" aria-labelledby="accessibility-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Accessibility</div>
        <h2 id="accessibility-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Accessibility statement
        </h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-2.5 text-[13px] leading-relaxed text-muted">
            <p>
              OrthoScope aims to meet <span className="font-medium text-ink">WCAG 2.2 level AA</span> for its public education pages. This is a
              target, not a certification. The site is usable without an account and without paying.
            </p>
            <p>
              The public pages include a skip link, visible keyboard focus rings, labelled controls, keyboard slice and zoom controls in the
              reference viewer, accessible dialogs, text alternatives for images, reduced-motion support, responsive layouts and information
              that does not rely on color alone. The anatomy body map has paired list and search controls.
            </p>
            <p>
              Automated checks and Chromium browser checks cover desktop and phone widths, navigation, keyboard operation of the reference
              viewer, mobile overflow and basic accessible names. A human screen-reader review, dedicated contrast measurement and 200% text
              resize pass are still outstanding. If you find a barrier, send it through the feedback page and include the page path.
            </p>
          </div>
          <Panel title="Known limits">
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-muted">
              <li>Reference images are JPEGs with view-only zoom. They do not provide diagnostic tools or DICOM controls.</li>
              <li>Complex 3D anatomy is shown as a schematic body map plus text lists, not as a rotatable 3D model.</li>
              <li>Color is used in charts and heatmaps, but numeric labels and text summaries accompany them.</li>
              <li>Human accessibility testing with assistive technology has not been completed yet.</li>
              <li>No accessibility certification or audit by an external organization has been performed.</li>
            </ul>
          </Panel>
        </div>
      </section>

      {/* ----------------------------------------------------------- Privacy */}
      <section id="privacy" aria-labelledby="privacy-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Privacy</div>
        <h2 id="privacy-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Your data and your choices
        </h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_0.9fr]">
          <Panel title="What stays in this browser">
            <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-learn-progress</span> — lesson answers, completions, bookmarks, practice review.</li>
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-reference-bookmarks-v1</span> — reference images you saved on this device.</li>
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-tour-v2</span> — guided walkthrough progress.</li>
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-theme</span>, <span className="font-mono text-[11.5px] text-ink">orthoscope-ui-mode</span>, <span className="font-mono text-[11.5px] text-ink">orthoscope-nav-collapsed</span> — display preferences.</li>
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-analytics-session</span> — random per-tab id, cleared when the tab closes; never linked to a person.</li>
              <li><span className="font-mono text-[11.5px] text-ink">orthoscope-analytics-optout</span> — your local opt-out choice.</li>
            </ul>
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              Clearing site data in your browser removes all of these. No cookie is set and no medical information is requested.
            </p>
          </Panel>
          <Panel title="Analytics and consent">
            <PrivacyControls showToggle />
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              When an owner collector is configured, aggregate events are stored for up to 180 days so the owner can see which lessons
              and pages are useful. Visitors can opt out with the checkbox above; automated browsers and the owner&apos;s own visits are
              excluded. If no collector is configured, the public site sends nothing.
            </p>
          </Panel>
        </div>
      </section>

      {/* ---------------------------------------------------------- Credits */}
      <section id="credits" aria-labelledby="credits-heading" className="scroll-mt-20 border-t border-line pt-7">
        <div className="eyebrow mb-1">Image credits and licences</div>
        <h2 id="credits-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Where the reference images come from
        </h2>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">
          Every image in the public gallery shows its author, source page, changes and licence. Exact source file names, per-slice sampling
          and licence links are on each image in{" "}
          <Link href="/reference" className="font-medium text-accent hover:underline">
            Reference images
          </Link>
          . The source-table is also recorded in {" "}
          <code className="font-mono text-[11.5px]">docs/reference-images.md</code> in the source archive.
        </p>
        <div className="mt-4 grid gap-5 lg:grid-cols-3">
          <Panel title="X-rays and CT stacks">
            <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              <li><span className="font-medium text-ink">{REFERENCE_CC0_IMAGES.filter((image) => image.modality === "X-ray").length} X-rays</span> and both CT stacks by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0).</li>
              <li>CC0 means the author waived copyright and attribution is not required; OrthoScope still credits the author and links the source.</li>
              <li>CT stacks: 40 evenly spaced axial slices each ({REFERENCE_CT_SLICE_COUNT} slices total), resized; localizer/overlay areas cropped as noted per stack.</li>
            </ul>
          </Panel>
          <Panel title="Cervical spine X-rays">
            <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              <li>Two images from Staff at the Department of Radiology, UC San Diego Health, via Bonepit (14 March 2018).</li>
              <li>Public domain in the United States as medical imaging with no additional copyrightable graphics; Wikimedia VRT ticket 2018030210000886 confirms permission. Attribution is not required; OrthoScope credits the source.</li>
              <li>Displayed under the Public Domain Mark; resized and converted to grayscale JPEG.</li>
            </ul>
          </Panel>
          <Panel title="Knee MRI slices">
            <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              <li>Two single slices by Ptrump16 (Wikimedia Commons, CC BY-SA 4.0).</li>
              <li>CC BY-SA 4.0 requires credit, a link to the licence and sharing adaptations under the same licence. The files are unmodified copies; the viewer scales them with CSS only.</li>
              <li>Licence texts: <a href="/reference-images/licenses/CC0-1.0.txt" className="font-medium text-accent hover:underline">CC0 1.0</a> and <a href="/reference-images/licenses/CC-BY-SA-4.0.txt" className="font-medium text-accent hover:underline">CC BY-SA 4.0</a>.</li>
            </ul>
          </Panel>
        </div>
        <p className="mt-3 max-w-3xl text-[11.5px] leading-relaxed text-muted">
          Public reference images total {REFERENCE_IMAGES.length} single images and {REFERENCE_STACKS.length} CT stacks. They are
          normal-anatomy examples, not a diagnostic library. No restricted dataset, private atlas pack or patient image is published. The
          synthetic knee MRI exams are generated by project code and are not patient scans.
        </p>
      </section>

      {/* ----------------------------------------------------------- Contact */}
      <section aria-labelledby="contact-heading" className="border-t border-line pt-7">
        <div className="eyebrow mb-1">Contact &amp; feedback</div>
        <h2 id="contact-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Tell us what is unclear, wrong or missing
        </h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <Panel title="Feedback form">
            <p className="text-[13px] leading-relaxed text-muted">
              The feedback page is open to students, educators, researchers, healthcare professionals and general visitors. It asks short,
              optional questions about your goal, how easy the site was to navigate, what helped and what confused you, and lets you
              report a technical problem. Anonymous responses are welcome.
            </p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Do not send patient information, medical records, patient images or identifiable medical details. The form is not a
              medical channel and feedback is never clinical validation or endorsement.
            </p>
            <Link href="/feedback" className="mt-3 inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-accent hover:underline">
              Open the feedback form <ArrowRight size={13} aria-hidden />
            </Link>
          </Panel>
          <Panel title="Project contact">
            {feedbackEmailConfigured() ? (
              <>
                <p className="text-[13px] leading-relaxed text-muted">
                  For research questions, data permissions or collaboration, write to the project contact address:
                </p>
                <p className="mt-2">
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="inline-flex min-h-10 items-center break-all font-mono text-[13px] font-medium text-accent hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </p>
              </>
            ) : (
              <>
                <p className="text-[13px] leading-relaxed text-muted">
                  <span className="font-medium text-ink">No public contact address is configured in this build yet.</span> The project
                  owner can set one before release (<code className="font-mono text-[11.5px]">NEXT_PUBLIC_CONTACT_EMAIL</code>).
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  Until then, use the feedback form or the channel where you received this link. No personal phone number, home address,
                  school schedule or private contact details are published.
                </p>
              </>
            )}
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              There are no invented affiliations, credentials, partnerships, publications or endorsements on this site.
            </p>
          </Panel>
        </div>
      </section>

      {/* ----------------------------------------------------------- Citation */}
      <section aria-labelledby="cite-heading" className="border-t border-line pt-7">
        <div className="eyebrow mb-1">Source &amp; citation</div>
        <h2 id="cite-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          Cite this work
        </h2>
        <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-muted">
          Suggested citation for this educational edition:
        </p>
        <blockquote className="mt-2 rounded-md border-l-2 border-teal bg-surface px-4 py-3 text-[13px] leading-relaxed text-ink">
          {SITE_CREATOR}. (2026). <em>OrthoScope: Interactive Musculoskeletal Imaging</em> (Version {SITE_VERSION}) [Computer software
          and educational resource]. Independent education and research initiative.
        </blockquote>
        <p className="mt-3 max-w-3xl text-[12.5px] leading-relaxed text-muted">
          Source code is kept in a local repository and is not yet published to an external code host. A source archive is available from
          the creator on request. Dataset sources and licence notes are tracked in the source documentation. See this page for methodology,
          limitations, accessibility, credits and the AI-assistance disclosure. This page is informational and is not a peer-reviewed
          publication. Content version {SITE_VERSION}, last updated {SITE_LAST_UPDATED}.
        </p>
        <p className="mt-4 font-mono text-[10.5px] text-faint">
          Content last reviewed {SITE_LAST_UPDATED} · version {SITE_VERSION}
        </p>
      </section>
    </div>
  );
}
