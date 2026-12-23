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
import { AVAILABLE_REGIONS, REFERENCE_ONLY_REGIONS } from "@/lib/imagingAvailability";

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
  const withView = anatomy ? anatomy.structures.filter((s) => (s.example_cases ?? []).length > 0).length : 0;

  const capabilities = [
    `Interactive imaging workspace: ${studies || "several"} simulated knee MRI exams, three planes, Original / Processed preview / Model input views and verified heatmaps.`,
    `${lessons} interactive lessons from "What is an MRI?" to validation and bias, each with a hands-on activity and a knowledge check.`,
    `Anatomy Explorer: ${structures || "54"} bones, joints and soft-tissue entries on an anterior and posterior schematic body map, with an availability filter and related structures.`,
    "One matched model comparison: mean pooling versus attention over the same slices with everything else fixed.",
    "Explore mode and Research mode, switchable without losing the current case, slice or plane.",
    "Honest availability display: one region with viewable images (knee, simulated MRI); no real CT, MRI or X-ray images or public bone models yet.",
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
              real multi-region imaging, the anatomy atlas and medical review all wait for the right permissions and expert checks.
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
      <section aria-labelledby="method-heading" className="border-t border-line pt-7">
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
              a mismatched or stale map.
            </p>
          </Panel>
          <Panel title="Synthetic by design">
            <p className="text-[13px] leading-relaxed text-muted">
              Every public image is a computer-generated phantom, not a patient scan. That avoids privacy and licence problems while the
              software is tested. It also means results say nothing about clinical accuracy, and the phantom must never be used to teach
              anatomical identification.
            </p>
          </Panel>
        </div>
        <p className="mt-4 rounded-md border border-line bg-surface px-4 py-3 text-[12.5px] leading-relaxed text-muted">
          <span className="font-medium text-ink">What the results do not mean:</span> synthetic AUROC, AUPRC and heatmaps check the
          software pipeline and the teaching flow. They are not external validation, not evidence of diagnostic performance, and not a
          substitute for reader review on real, licensed data.
        </p>
      </section>

      {/* ---------------------------------------------------- Availability */}
      <section className="border-t border-line pt-7">
        <ImagingAvailability compact />
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Currently {AVAILABLE_REGIONS.length} region has viewable images (knee, simulated MRI). {REFERENCE_ONLY_REGIONS.length}{" "}
          prioritized regions are reference only. Dataset licence status is tracked separately; see the dataset permissions tracker in
          the project documentation.
        </p>
      </section>

      {/* ------------------------------------------------------- Limitations */}
      <section aria-labelledby="limits-heading" className="border-t border-line pt-7">
        <div className="eyebrow mb-1">Limitations</div>
        <h2 id="limits-heading" className="font-display text-[24px] font-semibold leading-snug text-ink">
          What is not done yet
        </h2>
        <ul className="mt-4 grid gap-x-8 gap-y-2.5 md:grid-cols-2">
          {[
            "No real patient images, CT, MRI or X-ray studies are shown publicly. Public cases are simulated phantoms.",
            "Only one imaging region (knee, simulated MRI) has viewable images. Fourteen other prioritized regions are reference only.",
            "The anatomy atlas preview (reference CT volumes and finger shape models) is private, unreviewed and not published; some image rights are unresolved.",
            "The visible lessons and anatomy text have not been reviewed by a qualified clinician or anatomist. Do not treat them as verified medical teaching.",
            "No human pilot, usability study or independent accessibility review has finished yet.",
            "No clinical validation, external validation or regulatory clearance exists. This is not a medical device.",
            "No working public view-count dashboard exists yet. Analytics on the public static site require a configured collector (see Privacy below).",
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
      <section aria-labelledby="ai-heading" className="border-t border-line pt-7">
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
              <li>Say what is missing before claiming what is present.</li>
              <li>Keep visitor measurement aggregate, optional and free of identifiers.</li>
              <li>Ask a qualified person to review medical and anatomical text before calling it verified.</li>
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
          the creator on request. Dataset sources and licence notes are being tracked before any real imaging is displayed. See the project
          documentation for methodology, provenance and the AI-assistance disclosure. This page is informational and is not a peer-reviewed
          publication.
        </p>
        <p className="mt-4 font-mono text-[10.5px] text-faint">
          Content last reviewed {SITE_LAST_UPDATED} · version {SITE_VERSION}
        </p>
      </section>
    </div>
  );
}
