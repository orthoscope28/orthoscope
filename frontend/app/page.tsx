"use client";

import Link from "next/link";
import { Activity, ArrowUpRight, Database, FlaskConical, GitCompareArrows, Megaphone, ScanLine, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Callout } from "@/components/ui/Callout";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SplitBadge, StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { ChartTooltip, LegendChips } from "@/components/charts/ChartKit";
import { useApi, usePageView } from "@/lib/hooks";
import type { OverviewResponse } from "@/lib/api";
import { fmtCi, fmtDateTime, fmtInt, fmtNum, fmtPct } from "@/lib/format";
import { LABELS, LABEL_COLORS, labelName } from "@/lib/labels";

function DatasetDistributionChart({ dataset }: { dataset: OverviewResponse["dataset_distribution"][number] }) {
  const splits = Object.entries(dataset.splits ?? {});
  const data = splits.map(([split, info]) => {
    const row: Record<string, string | number> = { split: `${split} (n=${info.n_labeled})` };
    for (const label of LABELS) {
      const c = info.label_counts?.[label];
      row[`${label}_pos`] = c?.positive ?? 0;
      row[`${label}_neg`] = c?.negative ?? 0;
    }
    return row;
  });
  if (data.length === 0) return null;
  const legend = LABELS.flatMap((label) => [
    { label: `${labelName(label)} positive`, color: LABEL_COLORS[label] },
    { label: `${labelName(label)} negative`, color: LABEL_COLORS[label], muted: true },
  ]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-ink">
          {dataset.name} {dataset.synthetic && <span className="ml-1 font-normal text-warn">(synthetic fixture)</span>}
        </div>
      </div>
      <div style={{ height: 250 }} role="img" aria-label={`Examination label distribution for ${dataset.name}: positive and negative exam counts per label and split`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="split" tick={{ fill: "var(--chart-text)", fontSize: 11 }} stroke="var(--chart-axis)" tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--chart-text)", fontSize: 11 }} stroke="var(--chart-axis)" tickLine={false} />
            <Tooltip cursor={{ fill: "var(--surface-3)", opacity: 0.5 }} content={<ChartTooltip digits={0} />} />
            {LABELS.map((label, i) => (
              <Bar key={`${label}-pos`} dataKey={`${label}_pos`} name={`${labelName(label)} positive`} stackId={`l${i}`} fill={LABEL_COLORS[label]} radius={[0, 0, 0, 0]} maxBarSize={18} />
            ))}
            {LABELS.map((label, i) => (
              <Bar key={`${label}-neg`} dataKey={`${label}_neg`} name={`${labelName(label)} negative`} stackId={`l${i}`} fill={LABEL_COLORS[label]} fillOpacity={0.22} radius={[4, 4, 0, 0]} maxBarSize={18} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <LegendChips className="mt-2" items={legend} />
      <p className="mt-1.5 text-[11px] text-muted">Solid segment = label positive; faded segment = label negative. Labels are independent and can coexist in one examination.</p>
    </div>
  );
}

export default function OverviewPage() {
  usePageView("overview");
  const { data, error, loading, reload } = useApi<OverviewResponse>("/api/overview");

  return (
    <div>
      <PageHeader
        eyebrow="Research dashboard"
        title="Overview"
        subtitle="Live status of authorized datasets, reproducible experiments and registered models. Every number below is computed from stored research artifacts, never entered by hand."
        actions={
          <>
            <Link href="/workspace"><Button variant="primary" size="md"><ScanLine size={15} aria-hidden /> Imaging Workspace</Button></Link>
            <Link href="/compare"><Button variant="secondary" size="md"><GitCompareArrows size={15} aria-hidden /> Compare models</Button></Link>
          </>
        }
      />

      {loading && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[104px] rounded-xl border border-line bg-surface p-4 card-shadow"><LoadingBlock rows={3} /></div>)}</div>
          <div className="h-64 rounded-xl border border-line bg-surface p-5 card-shadow"><LoadingBlock rows={6} /></div>
        </div>
      )}
      {!loading && error && <ErrorPanel error={error} onRetry={reload} title="Dashboard data could not be loaded" />}

      {!loading && !error && data && (
        <div className="space-y-5">
          {data.data_status.messages.length > 0 && (
            <Callout tone={data.data_status.has_real_dataset ? "info" : "warn"} title="Data status" icon={<ShieldCheck size={16} aria-hidden />}>
              <ul className="space-y-1">
                {data.data_status.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </Callout>
          )}
          {!data.data_status.has_completed_experiments && (
            <Callout tone="info" title="No completed experiments yet">
              No trained model or evaluation result exists so far. Once an experiment finishes (<code className="rounded bg-surface3 px-1 font-mono text-[12px]">python -m research.train --config configs/runs/baseline.yaml</code>), its measured metrics appear here automatically.
            </Callout>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Authorized research examinations" value={fmtInt(data.stats.authorized_research_examinations)} icon={<Database size={17} aria-hidden />} tone="blue" hint={`${data.stats.datasets_available} available of ${data.stats.datasets_configured} configured datasets · ${data.stats.synthetic_datasets} synthetic`} />
            <StatCard label="Available datasets" value={fmtInt(data.stats.datasets_available)} icon={<Database size={17} aria-hidden />} tone="teal" hint={data.data_status.has_real_dataset ? "Real research data present locally" : "Synthetic fixture only — real MRNet data not present"} />
            <StatCard label="Completed experiments" value={fmtInt(data.stats.experiments_completed)} icon={<FlaskConical size={17} aria-hidden />} tone="violet" hint={`${data.stats.experiments_running} running · ${data.stats.experiments_queued} queued · ${data.stats.experiments_failed} failed`} />
            <StatCard label="Available models" value={fmtInt(data.stats.models_available)} icon={<Activity size={17} aria-hidden />} tone="amber" hint="Registered checkpoints with versioned model cards" />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              title="Latest evaluation"
              subtitle={data.latest_evaluation_note ?? "Most recently completed experiment. Not a ranking of models."}
              actions={data.latest_evaluation ? <Link href={`/experiments/${data.latest_evaluation.experiment_id}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Open experiment <ArrowUpRight size={13} aria-hidden /></Link> : undefined}
            >
              {!data.latest_evaluation ? (
                <EmptyState title="No evaluation results yet" description="Completed experiments will show their per-label AUROC, AUPRC, Brier score and calibration error here." />
              ) : (
                <div>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">{data.latest_evaluation.experiment_id}</span>
                    <span className="text-sm font-medium text-ink">{data.latest_evaluation.name}</span>
                    <Badge tone="violet" className="font-mono">{data.latest_evaluation.model_id} {data.latest_evaluation.version ?? ""}</Badge>
                    <SplitBadge split={data.latest_evaluation.split} />
                    <SyntheticBadge synthetic={data.latest_evaluation.synthetic} />
                    <span className="ml-auto text-[11px] text-muted">{fmtDateTime(data.latest_evaluation.completed_at)} · n = {data.latest_evaluation.n_eval_exams} exams</span>
                  </div>
                  {data.latest_evaluation.split_note && <p className="mb-3 rounded-lg border border-line bg-surface2 px-3 py-2 text-xs leading-relaxed text-muted">{data.latest_evaluation.split_note}</p>}
                  <div className="scroll-thin overflow-x-auto rounded-lg border border-line">
                    <table className="w-full min-w-max border-collapse text-left text-[13px]">
                      <thead className="bg-surface2 text-[11px] uppercase tracking-wide text-faint">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-semibold">Label</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">AUROC (95% CI)</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">AUPRC</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">Brier</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">ECE</th>
                        </tr>
                      </thead>
                      <tbody>
                        {LABELS.map((label) => {
                          const m = data.latest_evaluation?.per_label?.[label];
                          if (!m) return null;
                          return (
                            <tr key={label} className="border-b border-line/70">
                              <td className="px-3 py-2"><span className="inline-flex items-center gap-2 font-medium text-ink"><span className="inline-block h-2 w-2 rounded-full" style={{ background: LABEL_COLORS[label] }} aria-hidden />{labelName(label)}</span></td>
                              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.auroc)} <span className="text-muted">{fmtCi(m.auroc_ci)}</span></td>
                              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.auprc)}</td>
                              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.brier)}</td>
                              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(m.ece)}</td>
                            </tr>
                          );
                        })}
                        <tr className="bg-surface2/60 font-semibold">
                          <td className="px-3 py-2 text-ink">Macro average</td>
                          <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.auroc)}</td>
                          <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.auprc)}</td>
                          <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.brier)}</td>
                          <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtNum(data.latest_evaluation.macro.ece)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">AUROC/AUPRC are threshold-free. Brier score and expected calibration error (ECE) summarise probability calibration. Confidence intervals come from examination-level percentile bootstrap resampling; operating-point metrics are shown on the experiment page.</p>
                </div>
              )}
            </Panel>

            <Panel title="Model training status" subtitle="Newest experiments and how far they progressed.">
              {data.training_status.length === 0 ? (
                <EmptyState title="No experiments recorded" description="Queued, running, failed and completed experiments appear here." />
              ) : (
                <ul className="divide-y divide-line">
                  {data.training_status.map((t) => (
                    <li key={t.experiment_id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/experiments/${t.experiment_id}`} className="min-w-0 text-[13px] font-medium leading-snug text-ink hover:text-accent">
                          <span className="mr-1.5 font-mono text-[11px] text-faint">{t.experiment_id}</span>
                          {t.name}
                        </Link>
                        <StatusBadge status={t.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="font-mono">{t.model_id}</span>
                        <span>{t.primary_split ? `split: ${t.primary_split}` : "not evaluated"}</span>
                        {t.macro_auroc !== null && <span className="tnum font-mono text-ink">macro AUROC {fmtNum(t.macro_auroc)}</span>}
                        <span className="ml-auto">{fmtDateTime(t.completed_at ?? t.started_at)}</span>
                      </div>
                      {t.error && <div className="mt-1 text-[11px] text-danger">{t.error}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title="Dataset distribution" subtitle="Label counts per split for available datasets. Synthetic fixtures are marked explicitly.">
              {data.dataset_distribution.length === 0 ? (
                <EmptyState icon={<Database size={22} aria-hidden />} title="No dataset is available yet" description="Place an authorized dataset at the configured path (or generate the synthetic development fixture) and run python -m research.prepare_data." />
              ) : (
                <div className="space-y-6">
                  {data.dataset_distribution.map((ds) => (
                    <DatasetDistributionChart key={ds.dataset_id} dataset={ds} />
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Announcements" subtitle="Research project updates.">
              {data.announcements.length === 0 ? (
                <EmptyState icon={<Megaphone size={22} aria-hidden />} title="No announcements" description="Project announcements are published in configs/announcements.json." />
              ) : (
                <ul className="space-y-3">
                  {data.announcements.map((a) => (
                    <li key={a.id} className="rounded-lg border border-line bg-surface2 px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={a.tag === "data-access" ? "amber" : a.tag === "milestone" ? "teal" : "blue"}>{a.tag}</Badge>
                        <span className="text-[11px] text-muted">{a.date}</span>
                      </div>
                      <div className="mt-1.5 text-[13px] font-semibold leading-snug text-ink">{a.title}</div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">{a.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Recent experiment activity" subtitle="Derived from experiment records (queued, started, completed, failed).">
            {data.recent_activity.length === 0 ? (
              <EmptyState title="No experiment activity yet" description="Activity appears when an experiment is queued, started, completed or fails." />
            ) : (
              <ol className="relative space-y-3 border-l border-line pl-4">
                {data.recent_activity.map((ev, i) => (
                  <li key={`${ev.experiment_id}-${ev.type}-${i}`} className="relative">
                    <span className="absolute -left-[21px] top-1.5 inline-block h-2 w-2 rounded-full border-2 border-surface bg-accent" aria-hidden />
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                      <span className="font-mono text-[11px] text-faint">{fmtDateTime(ev.at)}</span>
                      <Link href={`/experiments/${ev.experiment_id}`} className="font-medium text-ink hover:text-accent">
                        {ev.experiment_id} · {ev.name}
                      </Link>
                      <span className="text-muted">{ev.message}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
