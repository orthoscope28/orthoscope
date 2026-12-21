"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { StatCard } from "@/components/ui/StatCard";
import { SplitBadge, StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { useApi, usePageView } from "@/lib/hooks";
import type { OverviewResponse } from "@/lib/api";
import { fmtCi, fmtDateTime, fmtInt, fmtNum } from "@/lib/format";
import { LABELS, LABEL_COLORS, labelName } from "@/lib/labels";

interface AnatomySummary {
  stats?: { structures: number; regions: number; with_research_imaging: number; with_models: number; with_adapter: number };
  regions?: Array<{ id: string; name: string; description?: string }>;
}

interface RegistrySummary {
  datasets?: Array<{
    id: string;
    name: string;
    modality: string;
    anatomy_labels?: string[];
    integration_status?: string;
    installed?: boolean;
  }>;
}

const STATUS_TEXT: Record<string, string> = {
  installed: "Installed locally",
  installed_synthetic_fixture: "Synthetic fixture installed",
  adapter_implemented_data_not_installed: "Adapter ready · data not installed",
  identified_integration_pending: "Identified · integration pending",
};

function statusLabel(s?: string): string {
  return STATUS_TEXT[s ?? ""] ?? "Registry entry";
}

/** Dark schematic plate for the hero. Clearly a diagram, not a medical image. */
function ScopePlate() {
  const ticks = Array.from({ length: 9 });
  return (
    <div className="relative overflow-hidden rounded-md border border-line-strong bg-canvas text-canvas-ink">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-canvas-ink/60">
        <span>Plate 01 · schematic</span>
        <span>Not a medical image</span>
      </div>
      <div className="relative h-[232px] sm:h-[268px]">
        <svg viewBox="0 0 420 260" className="absolute inset-0 h-full w-full" role="img" aria-label="Schematic diagram of a slice stack inside a scope ring">
          <g stroke="#ffffff" strokeOpacity="0.07">
            {ticks.map((_, i) => (
              <line key={`v${i}`} x1={30 + i * 45} y1="0" x2={30 + i * 45} y2="260" />
            ))}
            {ticks.map((_, i) => (
              <line key={`h${i}`} x1="0" y1={20 + i * 28} x2="420" y2={20 + i * 28} />
            ))}
          </g>
          {/* Slice stack, drawn in perspective */}
          <g fill="none" stroke="#6cc4b6" strokeOpacity="0.55" strokeWidth="1.1">
            {Array.from({ length: 7 }).map((_, i) => (
              <ellipse key={i} cx={210 - i * 7} cy={130 - i * 3} rx={104 - i * 2} ry={62 - i * 1.5} strokeOpacity={0.18 + i * 0.05} />
            ))}
          </g>
          <ellipse cx="252" cy="148" rx="112" ry="68" fill="none" stroke="#e7ece9" strokeOpacity="0.7" strokeWidth="1.4" />
          <ellipse cx="252" cy="148" rx="112" ry="68" fill="none" stroke="#6cc4b6" strokeWidth="1.4" strokeDasharray="2 6" />
          <line x1="252" y1="66" x2="252" y2="230" stroke="#e7ece9" strokeOpacity="0.3" strokeWidth="1" />
          <line x1="126" y1="148" x2="378" y2="148" stroke="#e7ece9" strokeOpacity="0.3" strokeWidth="1" />
          <circle cx="252" cy="148" r="5" fill="none" stroke="#6cc4b6" strokeWidth="1.5" />
          <text x="140" y="34" fill="#d9e3df" fillOpacity="0.75" fontFamily="ui-monospace, monospace" fontSize="10.5" letterSpacing="1.2">
            SLICE STACK · n = 12
          </text>
          <text x="300" y="236" fill="#d9e3df" fillOpacity="0.6" fontFamily="ui-monospace, monospace" fontSize="10">
            aggregation → exam score
          </text>
        </svg>
        <span className="absolute left-3 top-3 h-3 w-3 border-l border-t border-canvas-ink/40" aria-hidden />
        <span className="absolute right-3 top-3 h-3 w-3 border-r border-t border-canvas-ink/40" aria-hidden />
        <span className="absolute bottom-3 left-3 h-3 w-3 border-b border-l border-canvas-ink/40" aria-hidden />
        <span className="absolute bottom-3 right-3 h-3 w-3 border-b border-r border-canvas-ink/40" aria-hidden />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2.5 text-[11.5px] text-canvas-ink/75">
        <span>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6cc4b6]">Demonstration</span> · synthetic MRNet-format fixture, 128×128
        </span>
        <Link href="/workspace" className="inline-flex items-center gap-1 font-medium text-canvas-ink hover:text-white">
          Open workspace <ArrowRight size={12} aria-hidden />
        </Link>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  usePageView("overview");
  const { data, error, loading, reload } = useApi<OverviewResponse>("/api/overview");
  const anatomy = useApi<AnatomySummary>("/api/anatomy");
  const registry = useApi<RegistrySummary>("/api/dataset-registry");

  return (
    <div className="space-y-12">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="grid items-start gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
        <div className="min-w-0">
          <div className="eyebrow mb-3">Open research platform · Musculoskeletal imaging</div>
          <h1 className="font-display text-[38px] font-semibold leading-[1.05] tracking-tight text-ink sm:text-[50px]">
            Musculoskeletal imaging,
            <br />
            studied in the open.
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
            OrthoScope Research is an open platform for musculoskeletal imaging and computational orthopedics. Map the
            skeleton, inspect research image series slice by slice, and test one clear question: does attention-based
            slice aggregation beat simple mean pooling? It is a scientific instrument for research and education — not
            an AI doctor.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link href="/workspace">
              <Button variant="primary" size="md">
                Open the imaging workspace <ArrowRight size={14} aria-hidden />
              </Button>
            </Link>
            <Link href="/anatomy">
              <Button variant="secondary" size="md">
                Explore the anatomy map
              </Button>
            </Link>
          </div>
          <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
            Research and education only · No patient uploads · No diagnoses
          </p>
        </div>
        <ScopePlate />
      </section>

      {/* --------------------------------------------------------- Status ledger */}
      {loading && <LoadingBlock rows={3} label="Loading platform status" />}
      {!loading && error && <ErrorPanel error={error} onRetry={reload} title="Platform status could not be loaded" />}
      {!loading && !error && data && (
        <section aria-label="Platform status">
          <div className="rule-label mb-3">Platform ledger · computed from stored artifacts</div>
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Research exams"
              value={fmtInt(data.stats.authorized_research_examinations)}
              tone="teal"
              hint={`${data.stats.datasets_available} dataset${data.stats.datasets_available === 1 ? "" : "s"} installed · ${data.stats.synthetic_datasets} synthetic`}
            />
            <StatCard
              label="Completed experiments"
              value={fmtInt(data.stats.experiments_completed)}
              tone="blue"
              hint={`${data.stats.experiments_running} running · ${data.stats.experiments_queued} queued · ${data.stats.experiments_failed} failed`}
            />
            <StatCard label="Registered models" value={fmtInt(data.stats.models_available)} tone="violet" hint="Versioned checkpoints with model cards" />
            <StatCard
              label="Anatomy entries"
              value={anatomy.data?.stats ? fmtInt(anatomy.data.stats.structures) : "—"}
              tone="teal"
              hint={anatomy.data?.stats ? `${anatomy.data.stats.with_research_imaging} with research imaging · ${anatomy.data.stats.with_models} with models · ${anatomy.data.stats.with_adapter} with an adapter` : "Loading anatomy registry"}
            />
            <StatCard
              label="Evidence status"
              value={data.data_status.has_real_dataset ? "Real data" : "Synthetic only"}
              tone={data.data_status.has_real_dataset ? "teal" : "amber"}
              hint={data.data_status.has_real_dataset ? "Restricted research data present locally" : "Real MRNet data is not installed here"}
            />
          </div>
          {data.data_status.messages.length > 0 && (
            <Callout tone={data.data_status.has_real_dataset ? "info" : "warn"} title="What these numbers mean" className="mt-5">
              <ul className="space-y-1">
                {data.data_status.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </Callout>
          )}
        </section>
      )}

      {/* ------------------------------------------------------- Research question */}
      <section className="grid gap-8 border-t border-line pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div>
          <div className="eyebrow mb-3">The question</div>
          <blockquote className="font-display text-[24px] leading-snug text-ink sm:text-[28px]">
            “Does attention-based aggregation of MRI slices improve examination-level classification compared with
            conventional pooling methods under identical experimental conditions?”
          </blockquote>
          <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-muted">
            A knee MRI is a stack of 2D slices. A model must turn that stack into one score per examination. Attention
            lets the model weight slices differently; mean pooling treats every slice the same. This platform holds
            data, preprocessing, optimizer and evaluation fixed and changes only that aggregation step.
          </p>
          <Link href="/docs/methodology" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
            Read the methodology <ArrowUpRight size={13} aria-hidden />
          </Link>
        </div>
        <div className="rounded-md border border-line bg-surface p-5">
          <div className="rule-label mb-3">Controlled conditions</div>
          <ul className="divide-y divide-line text-[13px]">
            {[
              ["Data & splits", "Same examinations, same train / tuning / test split"],
              ["Model backbone", "Encoder-matched ResNet; only the aggregation head differs"],
              ["Seeds", "Three paired random seeds per arm (42, 123, 2026)"],
              ["Uncertainty", "Exam-level bootstrap 95% confidence intervals"],
              ["Evidence class", "Synthetic MRNet-format fixture — tests the software, not clinical performance"],
            ].map(([k, v]) => (
              <li key={k} className="grid grid-cols-[128px_1fr] gap-3 py-2 first:pt-0 last:pb-0">
                <span className="font-mono text-[11px] uppercase tracking-wide text-faint">{k}</span>
                <span className="text-ink">{v}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------ Latest evaluation */}
      <section className="grid gap-8 border-t border-line pt-8 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="eyebrow mb-1">Latest stored evaluation</div>
              <h2 className="font-display text-[22px] font-semibold text-ink">What the last run measured</h2>
            </div>
            {data?.latest_evaluation && (
              <Link href={`/experiments/${data.latest_evaluation.experiment_id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                Open {data.latest_evaluation.experiment_id} <ArrowUpRight size={13} aria-hidden />
              </Link>
            )}
          </div>
          {!data?.latest_evaluation ? (
            <EmptyState
              title="No completed experiment yet"
              description="Run python -m research.train --config configs/runs/baseline.yaml. Measured metrics then appear here automatically."
            />
          ) : (
            <div className="rounded-md border border-line bg-surface">
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
                <span className="font-mono text-xs font-semibold text-ink">{data.latest_evaluation.experiment_id}</span>
                <span className="text-[13px] font-medium text-ink">{data.latest_evaluation.name}</span>
                <SyntheticBadge synthetic={data.latest_evaluation.synthetic} />
                <SplitBadge split={data.latest_evaluation.split} />
                <span className="ml-auto font-mono text-[11px] text-muted">n = {data.latest_evaluation.n_eval_exams} · {fmtDateTime(data.latest_evaluation.completed_at)}</span>
              </div>
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-max border-collapse text-left text-[13px]">
                  <thead className="bg-surface2 font-mono text-[10.5px] uppercase tracking-wider text-faint">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold">Label</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">AUROC (95% CI)</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">AUPRC</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">Brier</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">ECE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LABELS.map((label) => {
                      const m = data.latest_evaluation?.per_label?.[label];
                      if (!m) return null;
                      return (
                        <tr key={label} className="border-t border-line">
                          <td className="px-4 py-2">
                            <span className="inline-flex items-center gap-2 font-medium text-ink">
                              <span className="inline-block h-2 w-2" style={{ background: LABEL_COLORS[label] }} aria-hidden />
                              {labelName(label)}
                            </span>
                          </td>
                          <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">
                            {fmtNum(m.auroc)} <span className="text-muted">{fmtCi(m.auroc_ci)}</span>
                          </td>
                          <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.auprc)}</td>
                          <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.brier)}</td>
                          <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.ece)}</td>
                        </tr>
                      );
                    })}
                    <tr className="border-t border-ink/30 bg-surface2/70 font-semibold">
                      <td className="px-4 py-2 text-ink">Macro average</td>
                      <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.auroc)}</td>
                      <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.auprc)}</td>
                      <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.brier)}</td>
                      <td className="tnum px-4 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.ece)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {data.latest_evaluation.split_note && (
                <p className="border-t border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-muted">{data.latest_evaluation.split_note}</p>
              )}
            </div>
          )}
          <p className="mt-2.5 max-w-2xl text-[11.5px] leading-relaxed text-muted">
            AUROC and AUPRC are threshold-free. Brier score and expected calibration error (ECE) summarise probability
            calibration. Intervals come from examination-level bootstrap resampling. Every value is computed from stored
            run artifacts, never typed by hand.
          </p>
        </div>

        <div className="min-w-0">
          <div className="eyebrow mb-1">Recent runs</div>
          <h2 className="mb-3 font-display text-[22px] font-semibold text-ink">Experiment activity</h2>
          {!data || data.training_status.length === 0 ? (
            <EmptyState title="No experiments recorded" description="Queued, running, failed and completed runs appear here." />
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {data.training_status.slice(0, 7).map((t) => (
                <li key={t.experiment_id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/experiments/${t.experiment_id}`} className="min-w-0 text-[13px] font-medium leading-snug text-ink hover:text-accent">
                      <span className="mr-1.5 font-mono text-[11px] text-faint">{t.experiment_id}</span>
                      {t.name}
                    </Link>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-muted">
                    <span>{t.model_id}</span>
                    {t.macro_auroc !== null && <span className="tnum text-ink">macro AUROC {fmtNum(t.macro_auroc)}</span>}
                    <span className="ml-auto">{fmtDateTime(t.completed_at ?? t.started_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* -------------------------------------------------- Coverage & anatomy */}
      <section className="grid gap-8 border-t border-line pt-8 lg:grid-cols-[1.3fr_0.7fr] lg:gap-12">
        <div className="min-w-0">
          <div className="eyebrow mb-1">Coverage, stated plainly</div>
          <h2 className="font-display text-[22px] font-semibold text-ink">Datasets and what is actually installed</h2>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">
            The platform supports every major skeletal region in its anatomy explorer. Actual imaging and trained models
            exist for the knee only, on the synthetic fixture. Other datasets are registered with their real access terms;
            an adapter is ready for MURA, and the rest are identified for future work.
          </p>
          <div className="mt-4 rounded-md border border-line bg-surface">
            {registry.loading && <div className="p-4"><LoadingBlock rows={4} /></div>}
            {!registry.loading && registry.error && <ErrorPanel error={registry.error} onRetry={registry.reload} className="m-3" />}
            {!registry.loading && !registry.error && (
              <ul className="divide-y divide-line">
                {(registry.data?.datasets ?? []).map((d) => (
                  <li key={d.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[1.4fr_0.7fr_1.2fr]">
                    <span className="text-[13px] font-medium text-ink">{d.name}</span>
                    <span className="font-mono text-[11px] text-muted">{d.modality}</span>
                    <span className={`text-[11.5px] sm:text-right ${d.installed ? "text-teal" : "text-muted"}`}>{statusLabel(d.integration_status)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link href="/datasets" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
            Open the Dataset Library <ArrowUpRight size={13} aria-hidden />
          </Link>
        </div>

        <div className="min-w-0">
          <div className="eyebrow mb-1">Anatomy explorer</div>
          <h2 className="font-display text-[22px] font-semibold text-ink">A map of the skeleton</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Select a region or a bone and see what exists for it: imaging, adapters, models, and the honest gaps.
          </p>
          <div className="mt-4 rounded-md border border-line bg-surface p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="tnum font-display text-[26px] font-semibold leading-none text-ink">{anatomy.data?.stats ? fmtInt(anatomy.data.stats.structures) : "—"}</div>
                <div className="rule-label mt-1">Registry entries</div>
              </div>
              <div>
                <div className="tnum font-display text-[26px] font-semibold leading-none text-teal">{anatomy.data?.stats ? fmtInt(anatomy.data.stats.with_models) : "—"}</div>
                <div className="rule-label mt-1">With research models</div>
              </div>
            </div>
            <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
              {(anatomy.data?.regions ?? []).map((r) => (
                <li key={r.id}>
                  <Link href={`/anatomy?region=${encodeURIComponent(r.id)}`} className="group flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="text-ink group-hover:text-accent">{r.name}</span>
                    <span className="font-mono text-[10.5px] text-faint">{r.id}</span>
                  </Link>
                </li>
              ))}
              {!anatomy.data && !anatomy.loading && <li className="text-xs text-muted">Anatomy registry unavailable.</li>}
            </ul>
          </div>
          <Link href="/anatomy" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
            Open the Anatomy Explorer <ArrowUpRight size={13} aria-hidden />
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------------------- Layers */}
      <section className="border-t border-line pt-8">
        <div className="eyebrow mb-1">How it is built</div>
        <h2 className="font-display text-[22px] font-semibold text-ink">Three layers, one evidence chain</h2>
        <div className="mt-5 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {[
            {
              n: "01",
              title: "Reproducible pipeline",
              body: "PyTorch code for data checks, training, evaluation, robustness, Grad-CAM and slice influence. Every run writes metrics, figures, a log and a model card.",
              href: "/docs/training",
              link: "Training and reproduction",
            },
            {
              n: "02",
              title: "Read-only research API",
              body: "FastAPI serves datasets, cases, slices, models, explanations, comparisons and exports from stored artifacts. Public demo is read-only and synthetic-only.",
              href: "/docs/architecture",
              link: "Architecture",
            },
            {
              n: "03",
              title: "Workstation interface",
              body: "Next.js interface: anatomy explorer, slice viewer with window/level and Grad-CAM overlays, experiment records, model comparison and a validation summary.",
              href: "/docs/design",
              link: "Design notes",
            },
          ].map((c) => (
            <div key={c.n} className="border-t border-ink/70 pt-3">
              <div className="font-mono text-[11px] font-semibold tracking-widest text-teal">{c.n}</div>
              <h3 className="mt-1.5 font-display text-[19px] font-semibold text-ink">{c.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.body}</p>
              <Link href={c.href} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                {c.link} <ArrowUpRight size={12} aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------ Announcements */}
      {data && data.announcements.length > 0 && (
        <section className="border-t border-line pt-8">
          <div className="eyebrow mb-3">Notices</div>
          <ul className="grid gap-5 md:grid-cols-2">
            {data.announcements.slice(0, 4).map((a) => (
              <li key={a.id} className="border-l-2 border-line-strong pl-3.5">
                <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-faint">
                  <FlaskConical size={11} aria-hidden />
                  <span>{a.tag}</span>
                  <span>·</span>
                  <span>{a.date}</span>
                </div>
                <div className="mt-1 text-[13px] font-semibold leading-snug text-ink">{a.title}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{a.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
