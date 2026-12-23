"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle2, ExternalLink, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatCard } from "@/components/ui/StatCard";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi, usePageView } from "@/lib/hooks";
import type { AnalyticsSummary, DatasetRegistryResponse, DatasetsResponse, OverviewResponse } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { DISCLAIMER } from "@/lib/labels";
import { isAnalyticsOptedOut, setAnalyticsOptOut } from "@/lib/analytics";
import { SITE_LAST_UPDATED, SITE_VERSION } from "@/lib/site";

const WHAT_THIS_IS = [
  "A free public demo of a research imaging workstation. It shows synthetic knee MRI examinations, slice by slice, with raw and preprocessed views and a stored model explanation.",
  "A full-body anatomy explorer: 54 bones, joints and soft-tissue entries, each with the honest status of its imaging, dataset adapters and models.",
  "A dataset library and registry for seven real musculoskeletal datasets, with licence and access notes checked against official pages.",
  "A reproducible research pipeline and a controlled comparison: does attention-based slice aggregation differ from mean pooling when everything else stays fixed?",
];

const WHAT_THIS_IS_NOT = [
  "Not a medical device or a diagnostic tool. It does not give diagnoses, injury grades, treatment advice or patient-specific answers.",
  "Not an upload service. There is no way to send patient scans, and the demo images are computer-generated test phantoms, not real patients.",
  "Not proof that AI can read scans. Every result so far comes from synthetic data and shows that the software works, not clinical performance.",
  "Not a place that redistributes restricted data. MRNet, MURA and the other real datasets stay under their owners' agreements.",
];

export default function AboutPage() {
  usePageView("about");
  const overviewRes = useApi<OverviewResponse>("/api/overview");
  const datasetsRes = useApi<DatasetsResponse>("/api/datasets");
  const registryRes = useApi<DatasetRegistryResponse>("/api/dataset-registry");
  const analyticsRes = useApi<AnalyticsSummary>("/api/analytics/summary");

  const [optedOut, setOptedOut] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOptedOut(isAnalyticsOptedOut());
    setOrigin(window.location.origin);
  }, []);

  const toggleCounting = () => {
    const next = !optedOut;
    setOptedOut(next);
    setAnalyticsOptOut(next);
  };

  const statusItems = useMemo(() => {
    const items: Array<{ label: string; value: string; tone: "blue" | "teal" | "amber" | "red" | "neutral" }> = [];
    if (datasetsRes.data) {
      for (const d of datasetsRes.data.datasets) {
        items.push({
          label: d.name,
          value:
            d.status === "available"
              ? d.synthetic
                ? "Available — synthetic fixture (computer-generated, not patient data)"
                : "Available — restricted real research data (local research mode only)"
              : "Not present on this deployment — access must be requested from the data owner and files placed locally",
          tone: d.status === "available" ? (d.synthetic ? "amber" : "teal") : "neutral",
        });
      }
    }
    if (overviewRes.data) {
      const s = overviewRes.data.stats;
      items.push({
        label: "Experiments",
        value:
          s.experiments_completed > 0
            ? `${s.experiments_completed} completed · ${s.experiments_running} running · ${s.experiments_queued} queued · ${s.experiments_failed} failed · ${s.models_available} registered model version(s)`
            : "No completed experiments yet — metrics and comparisons appear after the first training run",
        tone: s.experiments_completed > 0 ? "blue" : "neutral",
      });
    }
    return items;
  }, [datasetsRes.data, overviewRes.data]);

  const statusMessages = overviewRes.data?.data_status.messages ?? [];
  const analytics = analyticsRes.data;
  const surfaceRows = useMemo(() => {
    if (!analytics) return [];
    return Object.entries(analytics.by_surface ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [analytics]);
  const maxSurface = surfaceRows.length > 0 ? Math.max(...surfaceRows.map(([, v]) => v), 1) : 1;
  const citationUrl = origin || "https://your-orthoscope-site";

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="About · Open research and education"
        title="About OrthoScope Research"
        subtitle="An independent, open-source project that makes musculoskeletal imaging and artificial-intelligence research easier to explore, check and learn from. It is built for research and education, not for medical diagnosis."
        actions={
          <>
            <Link href="/workspace?overlay=1">
              <Button variant="primary" size="md">
                Open the demo case <ArrowRight size={14} aria-hidden />
              </Button>
            </Link>
            <Link href="/docs">
              <Button variant="secondary" size="md">
                Research documentation
              </Button>
            </Link>
          </>
        }
      />

      <Callout tone="warn" title="Research and educational use only" icon={<ShieldAlert size={16} aria-hidden />}>
        <p>{DISCLAIMER}</p>
        <p className="mt-1">OrthoScope Research is a research prototype and is not a medical device. It has not been reviewed or approved by any regulator (for example FDA, CE or MDR).</p>
      </Callout>

      {/* What this is / is not */}
      <section className="grid gap-x-10 gap-y-6 border-t border-line pt-7 md:grid-cols-2">
        <div>
          <div className="eyebrow mb-2">What this is</div>
          <ul className="space-y-2.5">
            {WHAT_THIS_IS.map((t) => (
              <li key={t} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="eyebrow mb-2">What this is not</div>
          <ul className="space-y-2.5">
            {WHAT_THIS_IS_NOT.map((t) => (
              <li key={t} className="flex gap-2.5 text-[13.5px] leading-relaxed text-muted">
                <span className="mt-[9px] inline-block h-1 w-1 shrink-0 rounded-full bg-faint" aria-hidden />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* What is real right now */}
      <Panel title="What is real right now" subtitle="Reported live by the API for this deployment — never hard-coded.">
        {datasetsRes.loading && overviewRes.loading && <LoadingBlock rows={3} label="Loading current status" />}
        {!datasetsRes.loading && datasetsRes.error && <ErrorPanel error={datasetsRes.error} onRetry={datasetsRes.reload} title="Dataset status unavailable" />}
        {statusItems.length === 0 && statusMessages.length === 0 && <p className="text-[13px] text-muted">Status is not available yet.</p>}
        {statusItems.length > 0 && (
          <ul className="space-y-2.5">
            {statusItems.map((it) => (
              <li key={it.label} className="rounded border border-line bg-surface2 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-ink">{it.label}</span>
                  <Badge tone={it.tone}>{it.tone === "amber" ? "Synthetic" : it.tone === "teal" ? "Restricted real" : it.tone === "blue" ? "Recorded" : it.tone === "red" ? "Attention" : "Not installed"}</Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{it.value}</p>
              </li>
            ))}
          </ul>
        )}
        {statusMessages.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {statusMessages.map((m, i) => (
              <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
                <span>{m}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          Real MRNet and MURA data require registration and a research use agreement with Stanford. OrthoScope never downloads restricted datasets or accepts agreements for you; the steps are documented in{" "}
          <Link href="/docs?doc=dataset-setup" className="font-medium text-accent hover:underline">
            Dataset setup
          </Link>
          . Until real data is installed locally, every result comes from the synthetic development fixture and is labelled as such.
        </p>
      </Panel>

      {/* Research question */}
      <Panel title="The question this project studies" subtitle="One controlled comparison, documented so that anyone can repeat it.">
        <blockquote className="max-w-3xl font-display text-[21px] leading-snug text-ink sm:text-[24px]">
          “Does attention-based aggregation of MRI slices improve examination-level classification compared with conventional pooling methods under identical experimental conditions?”
        </blockquote>
        <p className="mt-3 max-w-3xl text-[13.5px] leading-relaxed text-muted">
          A knee MRI is a stack of 2D slices. A model must turn that stack into one score. Attention lets the model weight slices differently; mean pooling treats every slice the same. The platform keeps data, preprocessing, optimizer and evaluation fixed and changes only that step. Today the evidence comes from a synthetic fixture; on real data the same commands answer the question for MRNet.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <Link href="/compare" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
            See the comparison <ArrowUpRight size={13} aria-hidden />
          </Link>
          <Link href="/docs?doc=methodology" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
            Read the methodology <ArrowUpRight size={13} aria-hidden />
          </Link>
          <Link href="/validation" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
            Validation and limitations <ArrowUpRight size={13} aria-hidden />
          </Link>
        </div>
      </Panel>

      {/* Data and licences */}
      <Panel title="Data, licences and credit" subtitle="Real datasets belong to their authors. OrthoScope links to them and does not redistribute them.">
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="min-w-0">
            {registryRes.loading && <LoadingBlock rows={4} label="Loading dataset registry" />}
            {!registryRes.loading && registryRes.error && <ErrorPanel error={registryRes.error} onRetry={registryRes.reload} title="Dataset registry unavailable" />}
            {registryRes.data && (
              <ul className="divide-y divide-line border-y border-line">
                {(registryRes.data.datasets ?? []).map((d) => (
                  <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2 text-[13px]">
                    <span className="font-medium text-ink">{d.name}</span>
                    <span className="text-right font-mono text-[10.5px] leading-snug text-muted">{(d.license?.name ?? "see registry").split(/[.;(]/)[0].slice(0, 44)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/datasets" className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
              Open the Dataset Library <ArrowUpRight size={13} aria-hidden />
            </Link>
          </div>
          <div className="min-w-0 space-y-2.5 text-[13px] leading-relaxed text-muted">
            <p>The synthetic fixture is generated by this project&apos;s own code and contains no patient data.</p>
            <p>Licence and access terms for the seven real datasets were checked against official pages on 2026-12-21. Terms can change; confirm with each dataset owner before use.</p>
            <p>
              The code is released under the MIT License. That licence does not change the terms of any dataset. See{" "}
              <Link href="/docs?doc=datasets" className="font-medium text-accent hover:underline">
                Dataset registry and library
              </Link>{" "}
              and{" "}
              <Link href="/docs?doc=citations" className="font-medium text-accent hover:underline">
                Citations
              </Link>
              .
            </p>
          </div>
        </div>
      </Panel>

      {/* Privacy */}
      <Panel title="Privacy in plain words" subtitle="Anonymous counts only. No accounts, no advertising trackers and no patient data.">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0">
            <div className="rule-label mb-2">What is counted</div>
            <ul className="space-y-1.5 text-[13px] leading-relaxed text-muted">
              <li>Page views, by page name and path without query text.</li>
              <li>Page type, such as anatomy or documentation, and simple actions such as opening an overlay or finishing the tour.</li>
              <li>Which anatomical region or dataset was viewed, if any.</li>
              <li>A campaign tag when you arrive through a link with <code className="font-mono text-[11px]">?ref=</code>.</li>
              <li>Feedback you choose to send.</li>
            </ul>
          </div>
          <div className="min-w-0">
            <div className="rule-label mb-2">What is never collected</div>
            <ul className="space-y-1.5 text-[13px] leading-relaxed text-muted">
              <li>No accounts, names or email addresses (unless you type contact details into feedback on purpose).</li>
              <li>No cookies, browser fingerprints or third-party tracking scripts.</li>
              <li>No IP addresses stored in the database.</li>
              <li>No patient information: the platform has no upload function.</li>
              <li>No advertising, profiling or selling of data.</li>
            </ul>
          </div>
          <div className="min-w-0">
            <div className="rule-label mb-2">Who can see it</div>
            <p className="text-[13px] leading-relaxed text-muted">
              Only the project owner, in a private console protected by a server-side token, sees session counts, active sessions, top pages and feedback. Visitors to this site see only the aggregate counters shown below.
            </p>
            <div className="mt-3 rounded border border-line bg-surface2 px-3 py-2.5">
              <div className="text-[12.5px] font-semibold text-ink">This browser</div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                {optedOut ? "Visits from this browser are not counted." : "Visits from this browser are counted anonymously."}
              </p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={toggleCounting} aria-pressed={optedOut}>
                {optedOut ? "Count my visits again" : "Do not count my visits"}
              </Button>
              <p className="mt-1.5 text-[11px] leading-snug text-muted">Stored only in this browser. Automated browsers are never counted.</p>
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
              Details:{" "}
              <Link href="/docs?doc=privacy" className="font-medium text-accent hover:underline">
                Privacy
              </Link>{" "}
              ·{" "}
              <Link href="/docs?doc=analytics" className="font-medium text-accent hover:underline">
                Analytics definitions
              </Link>
            </p>
          </div>
        </div>
      </Panel>

      {/* Public counters */}
      <Panel
        title="Public usage counters"
        subtitle="Aggregate counts for this deployment: no identifiers, no IP addresses, no medical information. Counts are not verified people."
        actions={
          <Button size="sm" variant="secondary" onClick={analyticsRes.reload} disabled={analyticsRes.loading}>
            Refresh counts
          </Button>
        }
      >
        {analyticsRes.loading && !analytics && <LoadingBlock rows={3} label="Loading usage statistics" />}
        {!analyticsRes.loading && analyticsRes.error && <ErrorPanel error={analyticsRes.error} onRetry={analyticsRes.reload} title="Usage statistics could not be loaded" />}
        {analytics && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <StatCard label="Page views" value={fmtInt(analytics.totals.page_views)} tone="blue" hint="Across all platform pages" />
              <StatCard label="Docs views" value={fmtInt(analytics.totals.docs_views)} tone="teal" hint="Research documentation opens" />
              <StatCard label="Workspace interactions" value={fmtInt(analytics.totals.workspace_interactions)} tone="violet" hint="Case, plane, slice, view changes" />
              <StatCard label="Demo interactions" value={fmtInt(analytics.totals.demo_interactions)} tone="amber" hint="Overlay and explanation opens" />
              <StatCard label="Downloads" value={fmtInt(analytics.totals.downloads)} tone="blue" hint="Figures, exports, comparison tables" />
              <StatCard label="Feedback messages" value={fmtInt(analytics.totals.feedback_count)} tone="teal" hint="Voluntary submissions" />
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Events by area (top {surfaceRows.length})</div>
                {surfaceRows.length === 0 ? (
                  <p className="text-xs text-muted">No events recorded yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {surfaceRows.map(([surface, count]) => (
                      <li key={surface} className="flex items-center gap-3 text-xs">
                        <span className="w-24 shrink-0 font-mono text-muted">{surface}</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-sm bg-surface3">
                          <span className="block h-full rounded-sm bg-teal" style={{ width: `${Math.max(2, Math.round((count / maxSurface) * 100))}%` }} />
                        </span>
                        <span className="tnum w-12 text-right font-mono text-ink">{fmtInt(count)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {analytics.feedback_by_category && Object.keys(analytics.feedback_by_category).length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted">Feedback by category:</span>
                    {Object.entries(analytics.feedback_by_category).map(([cat, n]) => (
                      <Badge key={cat} tone="neutral">
                        {cat}: {n}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-3">
                <div className="rounded border border-line bg-surface2 p-3.5 text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">How to read these numbers.</span> {analytics.note} Visits, clicks and anonymous counts are not verified researchers, expert review, adoption or clinical use.
                </div>
                <div className="rounded border border-line bg-surface2 p-3.5">
                  <div className="text-[12.5px] font-semibold text-ink">Open source</div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    Code, documentation and the synthetic data generator are published under the MIT License.
                  </p>
                  <a href={analytics.github?.url ?? "#"} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 break-all text-[11.5px] font-medium text-accent hover:underline">
                    {analytics.github?.url ?? "Repository"} <ExternalLink size={11} aria-hidden />
                  </a>
                </div>
              </div>
            </div>
          </>
        )}
      </Panel>

      {/* How to cite */}
      <Panel title="How to cite OrthoScope Research" subtitle="If you mention the platform in teaching, a report or a publication, cite it as software and cite each dataset separately.">
        <pre className="scroll-thin overflow-x-auto rounded border border-line bg-surface2 px-3.5 py-3 font-mono text-[12px] leading-relaxed text-ink">
{`OrthoScope Research (2026). An open research platform for musculoskeletal
imaging and computational orthopedics (Version ${SITE_VERSION}) [Computer software].
${citationUrl}`}
        </pre>
        <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
          Code licence: MIT. Datasets keep their own terms: cite the original authors listed in{" "}
          <Link href="/docs?doc=citations" className="font-medium text-accent hover:underline">
            Citations and references
          </Link>{" "}
          and the{" "}
          <Link href="/datasets" className="font-medium text-accent hover:underline">
            Dataset Library
          </Link>
          . Content last reviewed {SITE_LAST_UPDATED} · version {SITE_VERSION}.
        </p>
      </Panel>

      {/* How it was built */}
      <section className="grid gap-x-10 gap-y-6 border-t border-line pt-7 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="eyebrow mb-2">How this was built</div>
          <h2 className="font-display text-[21px] font-semibold text-ink">Open code, disclosed AI assistance</h2>
          <div className="mt-2 space-y-2 text-[13px] leading-relaxed text-muted">
            <p>
              The platform was developed by an independent student-led project with AI coding assistance (Freebuff). AI assistance covered frontend, backend, research-pipeline code and documentation.
            </p>
            <p>Every number shown is computed by repository code from stored training and evaluation runs. No metric, prediction or figure is typed in by hand. The person who deploys an instance remains responsible for how it is used.</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/docs?doc=ai-disclosure" className="font-medium text-accent hover:underline">
                AI assistance disclosure
              </Link>
              <Link href="/docs?doc=contributing" className="font-medium text-accent hover:underline">
                Contributing
              </Link>
              <Link href="/docs?doc=security" className="font-medium text-accent hover:underline">
                Security model
              </Link>
            </p>
          </div>
        </div>
        <div className="min-w-0">
          <div className="eyebrow mb-2">Selected references</div>
          <h2 className="font-display text-[21px] font-semibold text-ink">Methods and reporting guidance</h2>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-[12.5px] leading-relaxed text-muted marker:font-semibold marker:text-ink">
            <li>
              Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging: Development and retrospective validation of MRNet. <em>PLoS Medicine</em>. 2018;15(11):e1002699.{" "}
              <a href="https://doi.org/10.1371/journal.pmed.1002699" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                doi:10.1371/journal.pmed.1002699 <ExternalLink size={11} aria-hidden />
              </a>
            </li>
            <li>Collins GS, Moons KGM, Dhiman P, et al. TRIPOD+AI statement. <em>BMJ</em>. 2024;385:e078378.{" "}<a href="https://doi.org/10.1136/bmj-2023-078378" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">doi:10.1136/bmj-2023-078378 <ExternalLink size={11} aria-hidden /></a></li>
            <li>Selvaraju RR, Cogswell M, Das A, et al. Grad-CAM: Visual explanations from deep networks via gradient-based localization. <em>ICCV</em> 2017.</li>
            <li>Ilse M, Tomczak J, Welling M. Attention-based deep multiple instance learning. <em>ICML</em> 2018.</li>
          </ol>
          <Link href="/docs?doc=citations" className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            Full reference list <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
      </section>

      {/* Feedback CTA */}
      <section className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 border-t border-line pt-7">
        <div className="max-w-2xl">
          <div className="eyebrow mb-1">Share feedback</div>
          <h2 className="font-display text-[22px] font-semibold text-ink">Tell us what is unclear, wrong or missing</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Feedback is private, anonymous if you prefer, and never presented as expert endorsement. Please do not include patient information.
          </p>
        </div>
        <Link href="/feedback">
          <Button variant="primary" size="md">
            Open the feedback form <ArrowRight size={14} aria-hidden />
          </Button>
        </Link>
      </section>
    </div>
  );
}
