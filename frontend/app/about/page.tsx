"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  Database,
  ExternalLink,
  FileCheck2,
  FlaskConical,
  Github,
  Lock,
  MessageSquarePlus,
  ScanLine,
  Send,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { Field, SelectInput, TextArea, TextInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatCard } from "@/components/ui/StatCard";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi, usePageView } from "@/lib/hooks";
import { ApiError, apiFetch } from "@/lib/api";
import type { AnalyticsSummary, DatasetsResponse, FeedbackResponse, OverviewResponse } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { DISCLAIMER, LABELS, labelName } from "@/lib/labels";

const FEEDBACK_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "feature", label: "Feature suggestion" },
  { id: "scientific", label: "Scientific improvement" },
  { id: "usability", label: "Usability issue" },
  { id: "evaluation", label: "Model evaluation recommendation" },
  { id: "application", label: "Potential research application" },
  { id: "other", label: "Other" },
];

const SAFEGUARDS: Array<{ icon: typeof ShieldCheck; title: string; body: string }> = [
  { icon: Lock, title: "Restricted data stays protected", body: "Real MRNet cases, slices, per-exam summaries, explanations, predictions and the \"create experiment\" action require the authorized local research environment or a valid research token. Raw datasets, checkpoints and per-exam artifacts are excluded from version control." },
  { icon: ShieldAlert, title: "No patient uploads or arbitrary inference", body: "The platform has no image-upload endpoint and no free-text clinical input. Inference only runs offline on stored research cases with registered models during the reproducible pipeline." },
  { icon: ShieldCheck, title: "No diagnoses or treatment advice", body: "Every classification is an experimental research label. The platform does not provide medical diagnoses, injury grades, recovery predictions, surgical necessity or clinical decision support." },
  { icon: FlaskConical, title: "Synthetic data is never passed off as evidence", body: "The synthetic MRNet-format fixture is computer-generated. Wherever its results appear they are marked as synthetic, and pages state explicitly that such results only demonstrate the pipeline." },
  { icon: FileCheck2, title: "No fabricated results", body: "Every metric, figure and table is computed by repository code from stored training and evaluation artifacts. When no dataset, model or experiment exists, the interface shows that state instead of numbers." },
  { icon: Database, title: "Dataset licences are respected", body: "The platform never downloads restricted datasets or accepts data-use agreements on your behalf. MRNet access must be requested from Stanford AIMI, and images, labels and derived weights are not redistributed." },
  { icon: BarChart3, title: "Privacy-conscious usage tracking", body: "Analytics are aggregate counters (page views, documentation views, workspace and demo interactions, downloads, voluntary feedback). No cookies, identifiers, IP addresses or medical information are stored, and counts are never presented as verified researchers or clinical adoption." },
  { icon: BookOpen, title: "Open, auditable methodology", body: "Configurations, resolved run configs, model cards, evaluation metrics with confidence intervals, limitations, error analysis and TRIPOD+AI-informed checklists are exported with each experiment so findings can be checked and reproduced." },
];

export default function AboutPage() {
  usePageView("about");
  const overviewRes = useApi<OverviewResponse>("/api/overview");
  const datasetsRes = useApi<DatasetsResponse>("/api/datasets");
  const analyticsRes = useApi<AnalyticsSummary>("/api/analytics/summary");

  /* ----------------------------- feedback form ----------------------------- */
  const [category, setCategory] = useState("feature");
  const [message, setMessage] = useState("");
  const [role, setRole] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<FeedbackResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [touched, setTouched] = useState(false);

  const trimmedMessage = message.trim();
  const messageError = touched && trimmedMessage.length < 10 ? "Please write at least 10 characters." : touched && message.length > 4000 ? "Please keep the message under 4000 characters." : null;

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (trimmedMessage.length < 10 || message.length > 4000) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const body: Record<string, string> = { category, message: trimmedMessage };
    if (role.trim()) body.role = role.trim();
    if (contact.trim()) body.contact = contact.trim();
    try {
      const res = await apiFetch<FeedbackResponse>("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setResult(res);
      setMessage("");
      setRole("");
      setContact("");
      setTouched(false);
      analyticsRes.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "unknown_error", err instanceof Error ? err.message : "Unexpected error"));
    } finally {
      setBusy(false);
    }
  };

  /* ----------------------------- status ----------------------------- */
  const statusItems = useMemo(() => {
    const items: Array<{ label: string; value: string; tone: "blue" | "teal" | "amber" | "red" | "neutral" }> = [];
    if (datasetsRes.data) {
      for (const d of datasetsRes.data.datasets) {
        items.push({
          label: d.name,
          value: d.status === "available" ? (d.synthetic ? "Available — synthetic fixture (not patient data)" : "Available — restricted real research data (local research mode only)") : "Not present in this environment — access must be requested from the data owner and files placed locally",
          tone: d.status === "available" ? (d.synthetic ? "amber" : "teal") : "neutral",
        });
      }
    }
    if (overviewRes.data) {
      const s = overviewRes.data.stats;
      items.push({
        label: "Experiments",
        value: s.experiments_completed > 0 ? `${s.experiments_completed} completed · ${s.experiments_running} running · ${s.experiments_queued} queued · ${s.experiments_failed} failed · ${s.models_available} registered model version(s)` : "No completed experiments yet — metrics and comparisons will appear after the first training run",
        tone: s.experiments_completed > 0 ? "blue" : "neutral",
      });
    }
    return items;
  }, [datasetsRes.data, overviewRes.data]);

  const analytics = analyticsRes.data;

  const surfaceRows = useMemo(() => {
    if (!analytics) return [];
    return Object.entries(analytics.by_surface ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [analytics]);
  const maxSurface = surfaceRows.length > 0 ? Math.max(...surfaceRows.map(([, v]) => v), 1) : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Open-source research platform"
        title="About OrthoScope Research"
        subtitle="An open-source platform for students, biomedical engineers, orthopedic researchers and medical-imaging researchers to explore authorized knee MRI datasets, run reproducible machine-learning experiments, visualise model behaviour and evaluate classification performance."
        actions={
          <>
            <Link href="/docs">
              <Button variant="primary" size="md">
                <BookOpen size={15} aria-hidden /> Research documentation
              </Button>
            </Link>
            <Link href="/workspace">
              <Button variant="secondary" size="md">
                <ScanLine size={15} aria-hidden /> Imaging Workspace
              </Button>
            </Link>
          </>
        }
      />

      <Callout tone="warn" title="Research and educational use only" icon={<ShieldAlert size={16} aria-hidden />}>
        <p>{DISCLAIMER}</p>
        <p className="mt-1">OrthoScope Research is a research prototype and is not a medical device. It has not been reviewed or approved by any regulator (for example FDA, CE or MDR).</p>
      </Callout>

      {/* Scope + current status */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Scope and research question" subtitle="Phase 2 focuses on reproducible knee MRI classification research.">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Primary focus</div>
              <ul className="space-y-1.5 text-[13px] leading-relaxed text-muted">
                <li className="flex gap-2"><span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />Anterior cruciate ligament (ACL) tears</li>
                <li className="flex gap-2"><span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />Meniscal tears</li>
                <li className="flex gap-2"><span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />General knee abnormalities</li>
                <li className="flex gap-2"><span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />Explainable artificial intelligence (Grad-CAM, slice influence)</li>
                <li className="flex gap-2"><span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden />Reproducible imaging research and transparent evaluation</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {LABELS.map((l) => (
                  <Badge key={l} tone="neutral">{labelName(l)}</Badge>
                ))}
                <Badge tone="neutral">Independent binary labels</Badge>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">Unsupported claims are deliberately excluded: no cartilage damage grading, injury severity grades, recovery time or surgical necessity are predicted, because no appropriately annotated dataset or validation study exists for them here.</p>
            </div>
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                <Brain size={13} aria-hidden /> Proposed research question
              </div>
              <blockquote className="rounded-r-lg border-l-[3px] border-teal bg-teal-soft/70 px-4 py-3 text-[13.5px] font-medium leading-relaxed text-ink">
                Does attention-based aggregation of MRI slices improve examination-level classification performance compared with conventional pooling methods under identical experimental conditions?
              </blockquote>
              <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
                The platform compares a baseline slice-CNN, an MRNet-style multi-plane CNN and a residual CNN with mean, max or gated-attention slice aggregation under identical datasets, splits, preprocessing, optimiser settings and evaluation protocol. Paired bootstrap tests, repeated-seed aggregates and pre-registered limitations accompany every comparison.
              </p>
              <Link href="/compare" className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                Open the Model Comparison workspace
              </Link>
            </div>
          </div>
        </Panel>

        <Panel title="What is real right now" subtitle="Reported live by the API — never hard-coded.">
          {datasetsRes.loading && overviewRes.loading && <LoadingBlock rows={3} label="Loading current status" />}
          {!datasetsRes.loading && datasetsRes.error && <ErrorPanel error={datasetsRes.error} onRetry={datasetsRes.reload} title="Dataset status unavailable" />}
          {itemsOrMessages(statusItems, overviewRes.data?.data_status.messages ?? [])}
          <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <p>
              Real MRNet data requires registration and a research use agreement with Stanford. The platform never downloads restricted datasets or accepts agreements on your behalf; the steps are documented in{" "}
              <Link href="/docs?doc=dataset-setup" className="font-medium text-accent hover:underline">
                Dataset setup
              </Link>
              .
            </p>
            <p>Until then, any results shown come from the synthetic development fixture and are labelled as such. They demonstrate that the software works; they are not scientific evidence about real knee MRI.</p>
          </div>
        </Panel>
      </div>

      {/* Safeguards */}
      <Panel title="Research and privacy safeguards" subtitle="Design rules enforced by the codebase, the API access model and the documentation.">
        <div className="grid gap-3.5 md:grid-cols-2">
          {SAFEGUARDS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="flex gap-3 rounded-lg border border-line bg-surface2 p-3.5">
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-soft text-teal">
                  <Icon size={16} aria-hidden />
                </span>
                <div>
                  <div className="text-[13px] font-semibold text-ink">{s.title}</div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{s.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* AI disclosure */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="AI assistance disclosure" subtitle="Transparency about how this project was built.">
          <div className="flex gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-soft text-violet">
              <Sparkles size={16} aria-hidden />
            </span>
            <div className="space-y-2 text-[13px] leading-relaxed text-muted">
              <p>This software was developed with AI coding assistance (Freebuff). AI assistance covered frontend, backend, research-pipeline code and documentation.</p>
              <p>All reported metrics are computed by the code in this repository from real training and evaluation runs. No performance values, predictions or figures are hand-written or invented.</p>
              <p>Humans remain responsible for the research design, dataset access compliance, interpretation of results and any publication or presentation.</p>
            </div>
          </div>
        </Panel>

        <Panel title="Citation and references" subtitle="Sources for the dataset, methods and reporting guidance used by the platform.">
          <ol className="list-decimal space-y-2.5 pl-5 text-[12.5px] leading-relaxed text-muted marker:font-semibold marker:text-ink">
            <li>
              Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging: Development and retrospective validation of MRNet. <em>PLoS Medicine</em>. 2018;15(11):e1002699.{" "}
              <a href="https://doi.org/10.1371/journal.pmed.1002699" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                doi:10.1371/journal.pmed.1002699 <ExternalLink size={11} aria-hidden />
              </a>
            </li>
            <li>
              Stanford MRNet Knee MRI dataset, DOI 10.71718/rcbp-8c35.{" "}
              <a href="https://doi.org/10.71718/rcbp-8c35" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                doi.org/10.71718/rcbp-8c35 <ExternalLink size={11} aria-hidden />
              </a>{" "}
              ·{" "}
              <a href="https://aimi.stanford.edu/datasets/mrnet-knee-mris" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                Stanford AIMI dataset page <ExternalLink size={11} aria-hidden />
              </a>{" "}
              ·{" "}
              <a href="https://stanfordmlgroup.github.io/competitions/mrnet/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                original project page <ExternalLink size={11} aria-hidden />
              </a>
            </li>
            <li>
              Collins GS, Moons KGM, Dhiman P, et al. TRIPOD+AI statement: updated guidance for reporting clinical prediction models that use regression or machine learning methods. <em>BMJ</em>. 2024;385:e078378.{" "}
              <a href="https://doi.org/10.1136/bmj-2023-078378" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                doi:10.1136/bmj-2023-078378 <ExternalLink size={11} aria-hidden />
              </a>
            </li>
            <li>
              Selvaraju RR, Cogswell M, Das A, Vedantam R, Parikh D, Batra D. Grad-CAM: Visual explanations from deep networks via gradient-based localization. <em>ICCV</em> 2017.
            </li>
            <li>
              Ilse M, Tomczak J, Welling M. Attention-based deep multiple instance learning. <em>ICML</em> 2018.
            </li>
          </ol>
        </Panel>
      </div>

      {/* Feedback */}
      <Panel title="Share feedback" subtitle="Voluntary suggestions from researchers and students: features, scientific improvements, usability issues, evaluation recommendations and potential research applications.">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <form onSubmit={submitFeedback} className="space-y-3.5" noValidate>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Category" htmlFor="fb-category">
                <SelectInput id="fb-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {FEEDBACK_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Role (optional)" htmlFor="fb-role" hint="Up to 60 characters. Never required.">
                <TextInput id="fb-role" value={role} maxLength={60} onChange={(e) => setRole(e.target.value)} placeholder="e.g. undergraduate student, radiology researcher" />
              </Field>
            </div>
            <Field label="Message" htmlFor="fb-message" error={messageError} hint={`10 – 4000 characters (${message.length}/4000).`}>
              <TextArea
                id="fb-message"
                value={message}
                maxLength={4000}
                onChange={(e) => setMessage(e.target.value)}
                onBlur={() => setTouched(true)}
                aria-invalid={Boolean(messageError)}
                placeholder="Describe your suggestion, scientific concern or usability problem. Include which experiment or page it relates to if relevant."
                className="min-h-[120px]"
              />
            </Field>
            <Field label="Contact (optional)" htmlFor="fb-contact" hint="Up to 120 characters, stored only as you provide it. Leave empty to stay anonymous.">
              <TextInput id="fb-contact" value={contact} maxLength={120} onChange={(e) => setContact(e.target.value)} placeholder="Optional — only if you want a reply" autoComplete="off" />
            </Field>

            <Callout tone="warn" icon={<ShieldAlert size={15} aria-hidden />}>
              Do not enter patient information, personal medical data, images or any other sensitive data. This form is only for research and usability feedback about the platform.
            </Callout>

            {result && (
              <Callout tone="success" title={`Thank you — feedback #${result.id} stored`}>
                <p>{result.message}</p>
                <p className="mt-1 text-[12px] text-muted">Feedback counts appear in the aggregate statistics below. Submitting another message will create a new entry.</p>
              </Callout>
            )}
            {error && (
              <Callout tone="danger" title="Feedback could not be stored">
                <p>{error.message}</p>
                <p className="mt-1 font-mono text-[11px] text-muted">HTTP {error.status} · {error.code}</p>
              </Callout>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={busy}>
                <Send size={14} aria-hidden /> {busy ? "Sending…" : "Send feedback"}
              </Button>
              <span className="text-[11px] leading-snug text-muted">Stored in the local research database for review. No account, e-mail or personal details are required.</span>
            </div>
          </form>

          <aside className="rounded-lg border border-line bg-surface2 p-3.5 text-xs leading-relaxed text-muted">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <MessageSquarePlus size={15} className="text-teal" aria-hidden /> What helps most
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>Methodological critique of the attention-vs-pooling comparison design.</li>
              <li>Suggestions for additional controls, calibration analyses or robustness tests.</li>
              <li>Ideas for external validation datasets or institutions that permit research use.</li>
              <li>Usability or accessibility problems in the viewer, charts or tables.</li>
              <li>Errors in documentation, formulas or reported methodology.</li>
            </ul>
            <p className="mt-3 border-t border-line pt-2.5 text-[11px]">
              Feedback is voluntary and moderated by the project maintainers. It is never presented as expert endorsement, clinical adoption or verified researcher feedback.
            </p>
          </aside>
        </div>
      </Panel>

      {/* Usage analytics */}
      <Panel
        title="Public usage statistics"
        subtitle="Privacy-conscious aggregate counters for the public research demonstration: no cookies, no identifiers, no IP addresses and no medical information."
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
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Events by surface (top {surfaceRows.length})</div>
                {surfaceRows.length === 0 ? (
                  <p className="text-xs text-muted">No events recorded yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {surfaceRows.map(([surface, count]) => (
                      <li key={surface} className="flex items-center gap-3 text-xs">
                        <span className="w-24 shrink-0 font-mono text-muted">{surface}</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface3">
                          <span className="block h-full rounded-full bg-teal" style={{ width: `${Math.max(2, Math.round((count / maxSurface) * 100))}%` }} />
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
              <div className="space-y-3">
                <div className="rounded-lg border border-line bg-surface2 p-3.5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <Github size={15} aria-hidden /> Source code and contributions
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{analytics.github?.note ?? "GitHub contributions are tracked on GitHub, not here."}</p>
                  <a href={analytics.github?.url ?? "#"} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                    {analytics.github?.url ?? "Repository"} <ExternalLink size={12} aria-hidden />
                  </a>
                </div>
                <div className="rounded-lg border border-line bg-surface2 p-3.5 text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">How to read these numbers.</span> {analytics.note} Visits, clicks and anonymous counts are not verified researchers, expert review, adoption or clinical use.
                </div>
              </div>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}

function itemsOrMessages(items: Array<{ label: string; value: string; tone: "blue" | "teal" | "amber" | "red" | "neutral" }>, messages: string[]) {
  if (items.length === 0 && messages.length === 0) {
    return <p className="text-[13px] text-muted">No dataset or experiment status is available yet.</p>;
  }
  return (
    <div className="space-y-3">
      {items.length > 0 && (
        <ul className="space-y-2.5">
          {items.map((it) => (
            <li key={it.label} className="rounded-lg border border-line bg-surface2 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-ink">{it.label}</span>
                <Badge tone={it.tone}>{it.tone === "amber" ? "Synthetic" : it.tone === "teal" ? "Restricted real" : it.tone === "blue" ? "Recorded" : it.tone === "red" ? "Attention" : "Not present"}</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{it.value}</p>
            </li>
          ))}
        </ul>
      )}
      {messages.length > 0 && (
        <ul className="space-y-1.5">
          {messages.map((m, i) => (
            <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted">
              <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
