"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, Download, FileText, GitCompareArrows, ListChecks, ShieldAlert, TriangleAlert } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { OutcomeBadge, SplitBadge, StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { FigureFrame } from "@/components/ui/FigureFrame";
import { Markdown } from "@/components/Markdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { StatCard } from "@/components/ui/StatCard";
import { TableEmpty, TableWrap, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { AXIS_LINE, AXIS_TICK, CHART_COLORS, ChartBox, ChartTooltip, GRID_PROPS, LegendChips } from "@/components/charts/ChartKit";
import { mergeCalibrationSeries, mergePrSeries, mergeRocSeries, type ChartRow } from "@/components/charts/merge";
import { useApi, usePageView } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import type {
  ErrorsResponse,
  ExperimentRecord,
  ExplanationsResponse,
  FigureRef,
  MetricsResponse,
  ModelCardResponse,
  SplitMetrics,
} from "@/lib/api";
import { fmtCi, fmtDateTime, fmtDuration, fmtInt, fmtMb, fmtMs, fmtNum, safeJson } from "@/lib/format";
import { LABELS, SERIES_COLORS, labelName, planeName } from "@/lib/labels";

/* ----------------------------- charts ----------------------------- */

function RocChart({ splitMetrics }: { splitMetrics: SplitMetrics }) {
  const labels = splitMetrics.labels ?? LABELS;
  const series = labels.map((label, i) => ({
    key: label,
    label: `${labelName(label)} (AUROC ${fmtNum(splitMetrics.per_label[label]?.auroc)})`,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
    raw: splitMetrics.per_label[label]?.roc ?? { fpr: [], tpr: [] },
  }));
  const data = useMemo(() => mergeRocSeries(series.map((s) => ({ key: s.key, fpr: s.raw.fpr, tpr: s.raw.tpr }))), [splitMetrics]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <ChartBox label={`ROC curves per label on the ${splitMetrics.split ?? ""} split`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <Tooltip content={<ChartTooltip digits={3} labelPrefix="FPR " />} />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <LegendChips className="mt-2" items={series.map((s) => ({ label: s.label, color: s.color }))} />
    </div>
  );
}

function PrChart({ splitMetrics }: { splitMetrics: SplitMetrics }) {
  const labels = splitMetrics.labels ?? LABELS;
  const series = labels.map((label, i) => ({
    key: label,
    label: `${labelName(label)} (AUPRC ${fmtNum(splitMetrics.per_label[label]?.auprc)})`,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
    raw: splitMetrics.per_label[label]?.pr ?? { recall: [], precision: [] },
  }));
  const data = useMemo(() => mergePrSeries(series.map((s) => ({ key: s.key, recall: s.raw.recall, precision: s.raw.precision }))), [splitMetrics]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <ChartBox label={`Precision-recall curves per label on the ${splitMetrics.split ?? ""} split`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <Tooltip content={<ChartTooltip digits={3} labelPrefix="Recall " />} />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <LegendChips className="mt-2" items={series.map((s) => ({ label: s.label, color: s.color }))} />
    </div>
  );
}

function CalibrationChart({ splitMetrics }: { splitMetrics: SplitMetrics }) {
  const labels = splitMetrics.labels ?? LABELS;
  const series = labels.map((label, i) => ({
    key: label,
    label: `${labelName(label)} (ECE ${fmtNum(splitMetrics.per_label[label]?.ece)})`,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
    bins: splitMetrics.per_label[label]?.calibration?.bins ?? [],
  }));
  const data = useMemo(() => mergeCalibrationSeries(series.map((s) => ({ key: s.key, bins: s.bins }))), [splitMetrics]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <ChartBox label={`Calibration (reliability) plot per label on the ${splitMetrics.split ?? ""} split`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <Tooltip content={<ChartTooltip digits={3} labelPrefix="Predicted " />} />
            <Line type="linear" dataKey="ideal" name="Perfect calibration" stroke="var(--chart-axis)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: s.color }} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <LegendChips className="mt-2" items={[{ label: "Perfect calibration", color: "var(--chart-axis)" }, ...series.map((s) => ({ label: s.label, color: s.color }))]} />
    </div>
  );
}

function LossChart({ history }: { history: MetricsResponse["history"] }) {
  const data = history.map((h) => ({ epoch: h.epoch, train: h.train_loss, val: h.val_loss }));
  const best = history.length > 0 ? history.reduce((a, b) => (b.val_loss < a.val_loss ? b : a)) : null;
  return (
    <div>
      <ChartBox label="Training and validation loss per epoch">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis dataKey="epoch" tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} label={{ value: "Epoch", position: "insideBottom", offset: -2, fill: "var(--chart-text)", fontSize: 10 }} />
            <YAxis tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} domain={["auto", "auto"]} />
            <Tooltip content={<ChartTooltip digits={4} labelPrefix="Epoch " />} />
            {best && <ReferenceLine x={best.epoch} stroke="var(--teal)" strokeDasharray="4 3" label={{ value: `best epoch ${best.epoch}`, position: "insideTopRight", fill: "var(--chart-text)", fontSize: 10 }} />}
            <Line type="monotone" dataKey="train" name="Train loss" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="val" name="Validation loss" stroke="#d97706" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <LegendChips className="mt-2" items={[{ label: "Train loss", color: "#2563eb" }, { label: "Validation loss", color: "#d97706" }, { label: "Best epoch (lowest validation loss)", color: "var(--teal)" }]} />
    </div>
  );
}

function ValAurocChart({ history }: { history: MetricsResponse["history"] }) {
  const labels = LABELS;
  const data = history.map((h) => {
    const row: ChartRow = { epoch: h.epoch };
    for (const l of labels) row[l] = h.val_auroc?.[l] ?? null;
    return row;
  });
  return (
    <div>
      <ChartBox label="Validation AUROC per label during training">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis dataKey="epoch" tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
            <Tooltip content={<ChartTooltip digits={3} labelPrefix="Epoch " />} />
            {labels.map((l, i) => (
              <Line key={l} type="monotone" dataKey={l} name={labelName(l)} stroke={SERIES_COLORS[i]} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <LegendChips className="mt-2" items={labels.map((l, i) => ({ label: labelName(l), color: SERIES_COLORS[i] }))} />
    </div>
  );
}

/* ----------------------------- per-split table ----------------------------- */

function SplitTable({ split, metrics }: { split: string; metrics: SplitMetrics }) {
  const labels = metrics.labels ?? LABELS;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <SplitBadge split={split} />
        <span className="text-xs text-muted">
          n = {metrics.n_exams} examinations · thresholds tuned on validation split only (Youden&apos;s J) · 95% CIs from examination-level bootstrap
        </span>
      </div>
      <TableWrap>
        <Thead>
          <tr>
            <Th sticky>Label</Th>
            <Th align="right">n (pos/neg)</Th>
            <Th align="right">AUROC (95% CI)</Th>
            <Th align="right">AUPRC (95% CI)</Th>
            <Th align="right">Sens</Th>
            <Th align="right">Spec</Th>
            <Th align="right">Prec</Th>
            <Th align="right">F1</Th>
            <Th align="right">Acc</Th>
            <Th align="right">Bal. acc</Th>
            <Th align="right">Brier</Th>
            <Th align="right">ECE</Th>
            <Th align="right">Threshold</Th>
          </tr>
        </Thead>
        <tbody>
          {labels.map((label) => {
            const m = metrics.per_label[label];
            if (!m) return null;
            const op = m.operating_points?.tuned;
            return (
              <Tr key={label}>
                <Td sticky>
                  <span className="font-medium text-ink">{labelName(label)}</span>
                  <div className="mt-0.5 text-[11px] text-muted">prevalence {fmtNum(m.prevalence, 2)}</div>
                </Td>
                <Td align="right">
                  {m.n} ({m.positives}/{m.negatives})
                </Td>
                <Td align="right">
                  <span className="font-semibold text-ink">{fmtNum(m.auroc)}</span> <span className="text-[11px] text-muted">{fmtCi(m.auroc_ci)}</span>
                </Td>
                <Td align="right">
                  {fmtNum(m.auprc)} <span className="text-[11px] text-muted">{fmtCi(m.auprc_ci)}</span>
                </Td>
                <Td align="right">{fmtNum(op?.sensitivity)}</Td>
                <Td align="right">{fmtNum(op?.specificity)}</Td>
                <Td align="right">{fmtNum(op?.precision)}</Td>
                <Td align="right">{fmtNum(op?.f1)}</Td>
                <Td align="right">{fmtNum(op?.accuracy)}</Td>
                <Td align="right">{fmtNum(op?.balanced_accuracy)}</Td>
                <Td align="right">
                  {fmtNum(m.brier)} <span className="text-[11px] text-muted">{fmtCi(m.brier_ci)}</span>
                </Td>
                <Td align="right">{fmtNum(m.ece)}</Td>
                <Td align="right">
                  <span className="font-mono text-xs">{fmtNum(m.thresholds?.tuned ?? op?.threshold, 3)}</span>
                  <div className="text-[10.5px] text-muted">0.5 → {fmtNum(m.operating_points?.default?.f1)} F1</div>
                </Td>
              </Tr>
            );
          })}
          <Tr className="bg-surface2/70 font-semibold">
            <Td sticky className="bg-surface2 font-semibold">
              Macro average
            </Td>
            <Td align="right">—</Td>
            <Td align="right">{fmtNum(metrics.macro?.auroc)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.auprc)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.sensitivity)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.specificity)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.precision)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.f1)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.accuracy)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.balanced_accuracy)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.brier)}</Td>
            <Td align="right">{fmtNum(metrics.macro?.ece)}</Td>
            <Td align="right">—</Td>
          </Tr>
        </tbody>
      </TableWrap>
      {(metrics.warnings ?? []).length > 0 && (
        <ul className="mt-2 space-y-1 text-[11px] text-warn">
          {(metrics.warnings ?? []).map((w, i) => (
            <li key={i}>• {w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ----------------------------- page ----------------------------- */

export default function ExperimentDetailPage() {
  usePageView("experiments");
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";

  const recordRes = useApi<ExperimentRecord>(id ? `/api/experiments/${encodeURIComponent(id)}` : null);
  const record = recordRes.data;
  const completed = record?.status === "completed";
  const metricsRes = useApi<MetricsResponse>(id && record ? `/api/experiments/${encodeURIComponent(id)}/metrics` : null);
  const figuresRes = useApi<{ experiment_id: string; figures: FigureRef[] }>(id && record ? `/api/experiments/${encodeURIComponent(id)}/figures` : null);
  const errorsRes = useApi<ErrorsResponse>(completed ? `/api/experiments/${encodeURIComponent(id)}/errors` : null);

  const modelId = record?.model?.id ?? "";
  const version = record?.model?.version ?? "";
  const cardRes = useApi<ModelCardResponse>(completed && modelId && version ? `/api/models/${encodeURIComponent(modelId)}/card?version=${encodeURIComponent(version)}` : null);
  const explainRes = useApi<ExplanationsResponse>(completed && modelId && version && record?.has_explanations ? `/api/models/${encodeURIComponent(modelId)}/explanations?version=${encodeURIComponent(version)}` : null);

  const [chartSplit, setChartSplit] = useState<string | null>(null);
  const [explainLabel, setExplainLabel] = useState("abnormal");
  const [showAllExplanations, setShowAllExplanations] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);

  const metrics = metricsRes.data;
  const splitNames = useMemo(() => Object.keys(metrics?.splits ?? {}), [metrics]);
  const activeChartSplit = chartSplit && splitNames.includes(chartSplit) ? chartSplit : splitNames.includes(metrics?.primary_split ?? "") ? (metrics?.primary_split as string) : splitNames[0] ?? null;
  const figures = figuresRes.data?.figures ?? record?.artifacts?.figures ?? [];
  const explanations = explainRes.data;
  const explainLabels = explanations?.available_labels ?? [];
  const activeExplainLabel = explainLabels.includes(explainLabel) ? explainLabel : explainLabels[0] ?? "abnormal";
  const explanationEntries = useMemo(() => {
    const all = (explanations?.entries ?? []).filter((e) => e.label === activeExplainLabel);
    return showAllExplanations ? all : all.slice(0, 6);
  }, [explanations, activeExplainLabel, showAllExplanations]);

  const exportsList = useMemo(() => {
    if (record?.exports && record.exports.length > 0) return record.exports;
    const links = record?.links ?? {};
    const defs: Array<[string, string, string | undefined]> = [
      ["csv", "Metrics table (CSV)", links.export_csv],
      ["json", "Full results (JSON)", links.export_json],
      ["pdf", "Research summary (PDF)", links.export_pdf],
      ["config", "Resolved configuration (YAML)", links.export_config],
      ["figures", "Figures archive (PNG + SVG, ZIP)", links.export_figures],
      ["predictions", "Per-exam predictions (CSV + NPZ, ZIP)", links.export_predictions],
    ];
    return defs.filter(([, , href]) => Boolean(href)).map(([format, label, href]) => ({ format, label, href: href as string, available: completed }));
  }, [record, completed]);

  if (recordRes.loading) {
    return (
      <div className="space-y-4">
        <LoadingBlock rows={3} label="Loading experiment" />
        <div className="h-48 rounded-md border border-line bg-surface p-5">
          <LoadingBlock rows={6} />
        </div>
      </div>
    );
  }
  if (recordRes.error || !record) {
    return (
      <div>
        <Link href="/experiments" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent">
          <ArrowLeft size={13} aria-hidden /> All experiments
        </Link>
        <ErrorPanel error={recordRes.error ?? new Error("Experiment not found.")} onRetry={recordRes.reload} title="This experiment could not be loaded" />
      </div>
    );
  }

  const primary = record.summary?.primary_split ?? "test";
  const primaryMetrics = metrics?.splits?.[primary];
  const macro = primaryMetrics?.macro ?? record.summary?.macro;
  const training = record.training ?? {};
  const runtime = record.runtime ?? {};
  const dataset = record.dataset;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/experiments" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent">
          <ArrowLeft size={13} aria-hidden /> All experiments
        </Link>
        <PageHeader
          eyebrow={`Experiment ${record.id}`}
          title={record.name}
          subtitle={record.research_question || record.description || "No research question was recorded for this run."}
          actions={
            <>
              <Link href={`/compare?ids=${encodeURIComponent(record.id)}`}>
                <Button variant="primary" size="md">
                  <GitCompareArrows size={15} aria-hidden /> Compare this run
                </Button>
              </Link>
              {completed && (
                <a
                  href={`/api/experiments/${encodeURIComponent(record.id)}/export?format=pdf`}
                  download
                  onClick={() => track("download", "download", { format: "pdf", source: "experiment_header" })}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface2"
                >
                  <FileText size={15} aria-hidden /> Research summary (PDF)
                </a>
              )}
            </>
          }
        />

        <div className="rounded-md border border-line bg-surface px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={record.status} />
            <SyntheticBadge synthetic={Boolean(dataset?.synthetic)} />
            <Badge tone="violet" className="font-mono">
              {modelId} {version}
            </Badge>
            <Badge tone="neutral">{record.model?.architecture}</Badge>
            <Badge tone="neutral">seed {record.seed}</Badge>
            <Badge tone="neutral">{record.model?.aggregation} pooling · {record.model?.fusion} fusion</Badge>
            <Badge tone="neutral">{(record.model?.planes ?? []).map(planeName).join(" + ")}</Badge>
            <SplitBadge split={primary} />
            {(record.tags ?? []).map((t) => (
              <Badge key={t} tone="neutral">
                #{t}
              </Badge>
            ))}
          </div>
          {record.description && <p className="mt-2.5 max-w-4xl text-[13px] leading-relaxed text-muted">{record.description}</p>}
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[11px] text-muted sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-faint">Created</dt>
              <dd className="text-ink">{fmtDateTime(record.created_at)}</dd>
            </div>
            <div>
              <dt className="text-faint">Started</dt>
              <dd className="text-ink">{fmtDateTime(record.started_at)}</dd>
            </div>
            <div>
              <dt className="text-faint">Completed</dt>
              <dd className="text-ink">{fmtDateTime(record.completed_at)}</dd>
            </div>
            <div>
              <dt className="text-faint">Config hash</dt>
              <dd className="truncate font-mono text-ink" title={record.config_hash ?? undefined}>
                {record.config_hash ? `${record.config_hash.slice(0, 20)}…` : "—"}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {record.status === "queued" && (
        <Callout tone="info" title="This experiment is queued">
          <p>
            Training does not run inside the web server. Execute the queued record in the authorized research environment:
          </p>
          <code className="mt-2 block overflow-x-auto rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[12px] text-ink">python -m research.experiments.queue --id {record.id}</code>
        </Callout>
      )}
      {record.status === "running" && (
        <Callout tone="info" title="Training is in progress">
          <p>Metrics, figures, explanations and exports appear here as soon as the run completes. This record was last updated at {fmtDateTime(record.started_at)}.</p>
        </Callout>
      )}
      {record.status === "failed" && (
        <Callout tone="danger" title="This experiment failed" icon={<ShieldAlert size={16} aria-hidden />}>
          <p className="font-mono text-[12px]">{record.error ?? "No error message was stored."}</p>
          <p className="mt-1.5">Review the training log (artifacts.log) in the research environment, fix the cause, then re-run the configuration. No partial metrics are reported as results.</p>
        </Callout>
      )}

      {completed && dataset && (
        <Callout tone={dataset.synthetic ? "warn" : "info"} title={dataset.synthetic ? "Synthetic development fixture — not clinical or real-data evidence" : "Evaluation split and data provenance"} icon={dataset.synthetic ? <TriangleAlert size={16} aria-hidden /> : undefined}>
          <p>
            {dataset.name} ({dataset.id} v{dataset.version}){dataset.synthetic ? " consists of computer-generated phantom volumes with planted signals. The numbers below show that the pipeline trains and evaluates reproducibly; they carry no evidence about real knee MRI or clinical performance." : " is a restricted real research dataset. Labels were derived from clinical reports; results are research estimates, not clinical validation."}
          </p>
          {record.summary?.primary_split_note && <p className="mt-1.5">{record.summary.primary_split_note}</p>}
          {dataset.disjoint === false && <p className="mt-1.5 font-medium text-danger">Warning: the dataset split disjointness check did not pass for this run.</p>}
        </Callout>
      )}

      {completed && (
        <>
          {/* Headline metrics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={`Macro AUROC (${primary})`} value={fmtNum(macro?.auroc)} hint={`Macro AUPRC ${fmtNum(macro?.auprc)} · n = ${primaryMetrics?.n_exams ?? record.summary?.n_eval_exams ?? "—"} exams`} tone="blue" />
            <StatCard label="Macro Brier score" value={fmtNum(macro?.brier)} hint={`Macro ECE ${fmtNum(macro?.ece)} · lower is better`} tone="teal" />
            <StatCard label="Parameters" value={fmtInt(record.model?.params)} hint={`${record.model?.family ?? record.model?.architecture} · input ${record.model?.input_size ?? "—"}×${record.model?.input_size ?? "—"} px`} tone="violet" />
            <StatCard label="Inference latency" value={fmtMs(runtime?.inference_ms_per_exam)} hint={`per examination, batch size 1, ${runtime?.device ?? "cpu"}`} tone="amber" />
            <StatCard label="Training time" value={fmtDuration(runtime?.train_duration_s)} hint={`${training.epochs_run ?? "—"}/${training.epochs_configured ?? "—"} epochs · best epoch ${training.best_epoch ?? "—"} · early stop ${training.early_stopped ? "yes" : "no"}`} tone="blue" />
            <StatCard label="Checkpoint size" value={fmtMb(runtime?.checkpoint_size_mb)} hint={record.artifacts?.checkpoint_sha256 ? `sha256 ${record.artifacts.checkpoint_sha256.slice(0, 12)}…` : "versioned checkpoint"} tone="neutral" />
            <StatCard label="Trained" value={<span className="text-[18px]">{fmtDateTime(record.completed_at)}</span>} hint={`seed ${record.seed} · ${training.optimizer ?? "optimizer"} · lr ${training.lr ?? "—"}`} tone="teal" />
            <StatCard label="Evaluation exams" value={fmtInt(primaryMetrics?.n_exams)} hint={`primary split: ${primary} · splits evaluated: ${splitNames.join(", ") || "—"}`} tone="violet" />
          </div>

          {/* Limitations */}
          {(record.limitations ?? []).length > 0 && (
            <Panel title="Limitations and interpretation notes" subtitle="Stored with this experiment record; also included in the model card and every export.">
              <ul className="grid gap-2 text-[13px] leading-relaxed text-muted lg:grid-cols-2">
                {(record.limitations ?? []).map((lim, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {/* Per-split results */}
          <Panel title="Measured results per split" subtitle="All values are computed from stored predictions. Operating-point metrics use thresholds selected on the validation split (Youden's J); AUROC and AUPRC are threshold-free.">
            {metricsRes.loading && <LoadingBlock rows={4} label="Loading metrics" />}
            {!metricsRes.loading && metricsRes.error && <ErrorPanel error={metricsRes.error} onRetry={metricsRes.reload} title="Metrics could not be loaded" />}
            {!metricsRes.loading && !metricsRes.error && splitNames.length === 0 && <EmptyState title="No metrics stored" description="This experiment has no evaluation metrics yet." />}
            {splitNames.length > 0 && (
              <div className="space-y-6">
                {splitNames.map((split) => (
                  <SplitTable key={split} split={split} metrics={metrics!.splits[split]} />
                ))}
                {(metrics?.warnings ?? []).length > 0 && (
                  <div>
                    <div className="mb-1 text-xs font-semibold text-warn">Evaluation warnings</div>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-warn">
                      {(metrics?.warnings ?? []).map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[11px] leading-relaxed text-muted">
                  Sensitivity, specificity, precision, F1 and accuracy are reported at the validation-tuned threshold; the prespecified 0.5-threshold confusion matrix and operating point are stored in the experiment metrics and exports. Calibration is summarised by the Brier score and expected calibration error (ECE, 10 equal-width bins); calibration slope and intercept are shown in the model card and validation page.
                </p>
              </div>
            )}
          </Panel>

          {/* Interactive charts */}
          {metrics && splitNames.length > 0 && (
            <Panel
              title="Interactive evaluation charts"
              subtitle="Rendered in the browser from the stored metrics (identical numbers to the exported figures)."
              actions={<SegmentedTabs ariaLabel="Chart split" value={activeChartSplit ?? ""} onChange={setChartSplit} tabs={splitNames.map((s) => ({ id: s, label: s }))} size="sm" />}
            >
              {activeChartSplit && metrics.splits[activeChartSplit] && (
                <div className="grid gap-6 xl:grid-cols-2">
                  <div>
                    <h3 className="mb-1 text-[13px] font-semibold text-ink">ROC curves — {activeChartSplit}</h3>
                    <RocChart splitMetrics={metrics.splits[activeChartSplit]} />
                  </div>
                  <div>
                    <h3 className="mb-1 text-[13px] font-semibold text-ink">Precision–recall curves — {activeChartSplit}</h3>
                    <PrChart splitMetrics={metrics.splits[activeChartSplit]} />
                  </div>
                  <div>
                    <h3 className="mb-1 text-[13px] font-semibold text-ink">Calibration (reliability) — {activeChartSplit}</h3>
                    <CalibrationChart splitMetrics={metrics.splits[activeChartSplit]} />
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                    <div>
                      <h3 className="mb-1 text-[13px] font-semibold text-ink">Training and validation loss</h3>
                      {metrics.history.length > 0 ? <LossChart history={metrics.history} /> : <p className="text-xs text-muted">No training history stored.</p>}
                    </div>
                    <div>
                      <h3 className="mb-1 text-[13px] font-semibold text-ink">Validation AUROC per label</h3>
                      {metrics.history.length > 0 ? <ValAurocChart history={metrics.history} /> : <p className="text-xs text-muted">No training history stored.</p>}
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          )}

          {/* Figures */}
          <Panel title="Research figures" subtitle="Publication-style figures generated by the training pipeline (PNG 200 dpi + SVG) from measured results.">
            {figuresRes.loading && <LoadingBlock rows={3} label="Loading figures" />}
            {!figuresRes.loading && figuresRes.error && figures.length === 0 && <ErrorPanel error={figuresRes.error} onRetry={figuresRes.reload} title="Figures could not be loaded" />}
            {figures.length === 0 ? (
              <EmptyState title="No figures stored" description="Figures are generated for completed experiments." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {figures.map((f) => (
                  <FigureFrame key={f.id} figure={f} onOpen={() => track("download", "download", { format: "figure_png", source: "experiment_figures" })} />
                ))}
              </div>
            )}
          </Panel>

          {/* Robustness */}
          <Panel title="Robustness checks" subtitle="Evaluation-time corruptions applied to the held-out split without retraining. They probe sensitivity to distribution shift and are not a substitute for external validation.">
            {metrics?.robustness && metrics.robustness.conditions.length > 0 ? (
              <div>
                <TableWrap>
                  <Thead>
                    <tr>
                      <Th sticky>Condition</Th>
                      {LABELS.map((l) => (
                        <Th key={l} align="right">
                          {labelName(l)} AUROC
                        </Th>
                      ))}
                      <Th align="right">Macro AUROC</Th>
                      <Th align="right">Macro Brier</Th>
                    </tr>
                  </Thead>
                  <tbody>
                    {metrics.robustness.conditions.map((c) => (
                      <Tr key={c.id}>
                        <Td sticky>
                          <span className="font-medium text-ink">{c.label}</span>
                          <div className="font-mono text-[10.5px] text-muted">{c.id}</div>
                        </Td>
                        {LABELS.map((l) => (
                          <Td key={l} align="right">
                            {fmtNum(c.metrics?.per_label?.[l]?.auroc)}
                          </Td>
                        ))}
                        <Td align="right" className="font-semibold">
                          {fmtNum(c.metrics?.macro?.auroc)}
                        </Td>
                        <Td align="right">{fmtNum(c.metrics?.macro?.brier)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  Base split: <span className="font-mono">{metrics.robustness.base_split}</span>. {metrics.robustness.note}
                </p>
              </div>
            ) : (
              <p className="text-[13px] text-muted">No robustness conditions were stored for this experiment.</p>
            )}
          </Panel>

          {/* Error analysis summary */}
          <Panel
            title="Error analysis summary"
            subtitle="Research-classification errors at the validation-tuned threshold. These are experimental prediction errors, not clinical misdiagnoses."
            actions={
              <Link href={`/validation?exp=${encodeURIComponent(record.id)}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                Open error-analysis dashboard <ArrowUpRight size={13} aria-hidden />
              </Link>
            }
          >
            {errorsRes.loading && <LoadingBlock rows={3} label="Loading error analysis" />}
            {!errorsRes.loading && errorsRes.error && <ErrorPanel error={errorsRes.error} onRetry={errorsRes.reload} title="Error analysis could not be loaded" />}
            {!errorsRes.loading && !errorsRes.error && errorsRes.data && (
              <div>
                <TableWrap>
                  <Thead>
                    <tr>
                      <Th sticky>Label ({errorsRes.data.split})</Th>
                      <Th align="right">Threshold</Th>
                      <Th align="right">TP</Th>
                      <Th align="right">TN</Th>
                      <Th align="right">FP</Th>
                      <Th align="right">FN</Th>
                      <Th align="right">Errors / exams</Th>
                    </tr>
                  </Thead>
                  <tbody>
                    {LABELS.map((l) => {
                      const b = errorsRes.data?.per_label?.[l];
                      if (!b) return null;
                      const errors = b.counts.FP + b.counts.FN;
                      return (
                        <Tr key={l}>
                          <Td sticky className="font-medium">
                            {labelName(l)}
                          </Td>
                          <Td align="right">{fmtNum(b.threshold, 3)}</Td>
                          <Td align="right">{b.counts.TP}</Td>
                          <Td align="right">{b.counts.TN}</Td>
                          <Td align="right">{b.counts.FP}</Td>
                          <Td align="right">{b.counts.FN}</Td>
                          <Td align="right">
                            {errors} / {errorsRes.data?.n_exams ?? "—"}
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {errorsRes.data.notes?.[0] ?? "Thresholds were selected on the validation split."} Demographic subgroup fairness cannot be assessed because the dataset stores no demographic attributes. Case-level inspection is available in the error-analysis dashboard and the Imaging Workspace.
                </p>
              </div>
            )}
          </Panel>

          {/* Explanations */}
          <Panel
            title="Explainability gallery"
            subtitle="Grad-CAM maps with slice-influence rankings for selected evaluation examinations. They illustrate model sensitivity for one output; they do not establish anatomical injury location or prove tissue abnormality detection."
            actions={
              explanations && explainLabels.length > 0 ? (
                <SegmentedTabs ariaLabel="Filter explanations by label" value={activeExplainLabel} onChange={(v) => { setExplainLabel(v); setShowAllExplanations(false); }} tabs={explainLabels.map((l) => ({ id: l, label: labelName(l) }))} size="sm" />
              ) : undefined
            }
          >
            {!record.has_explanations && <p className="text-[13px] text-muted">This experiment has no explanation gallery stored.</p>}
            {record.has_explanations && explainRes.loading && <LoadingBlock rows={3} label="Loading explanations" />}
            {record.has_explanations && !explainRes.loading && explainRes.error && <ErrorPanel error={explainRes.error} onRetry={explainRes.reload} title="Explanations could not be loaded" />}
            {record.has_explanations && explanations && (
              <div>
                {explanations.entries.length === 0 ? (
                  <EmptyState title="No explanation entries stored" description="The gallery for this model version is empty." />
                ) : explanationEntries.length === 0 ? (
                  <EmptyState title={`No explanations for ${labelName(activeExplainLabel)}`} description="Choose another label." />
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {explanationEntries.map((entry) => (
                        <article key={entry.explain_id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface2">
                          <a
                            href={entry.overlay_png_url ?? entry.heatmap_url ?? "#"}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => track("demo_interaction", "experiments", { action: "open_explanation_figure" })}
                            className="block bg-white"
                            aria-label={`Open explanation figure for exam ${entry.exam_id}, ${labelName(entry.label)}, ${planeName(entry.plane)} plane`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={entry.overlay_png_url ?? entry.heatmap_url ?? undefined} alt={`Explanation overlay for exam ${entry.exam_id}, ${labelName(entry.label)}, ${planeName(entry.plane)} plane, most influential slice ${entry.target_slice + 1} of ${entry.n_slices}`} loading="lazy" className="h-auto w-full object-contain" />
                          </a>
                          <div className="flex flex-1 flex-col p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <OutcomeBadge outcome={entry.outcome} long />
                              <Badge tone="neutral">{planeName(entry.plane)}</Badge>
                              <Badge tone="neutral">
                                slice {entry.target_slice + 1}/{entry.n_slices}
                              </Badge>
                            </div>
                            <div className="mt-2 text-xs text-ink">
                              Exam {entry.exam_id} · p = <span className="font-mono">{fmtNum(entry.prob, 3)}</span> (threshold {fmtNum(entry.threshold, 3)}) · true label {entry.y_true === 1 ? "positive" : "negative"}
                            </div>
                            <div className="mt-1 text-[11px] leading-snug text-muted">
                              {entry.method} · {entry.influence_source === "attention_weight" ? "attention weights" : "Grad-CAM energy"}
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                              <Link
                                href={`/workspace?case=${encodeURIComponent(entry.case_id)}&model=${encodeURIComponent(modelId)}&label=${encodeURIComponent(entry.label)}&plane=${encodeURIComponent(entry.plane)}`}
                                onClick={() => track("demo_interaction", "experiments", { action: "open_explanation_case" })}
                                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                              >
                                Open case in workspace <ArrowUpRight size={12} aria-hidden />
                              </Link>
                              {entry.overlay_svg_url && (
                                <a href={entry.overlay_svg_url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                                  SVG
                                </a>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                    {explanations.entries.filter((e) => e.label === activeExplainLabel).length > 6 && (
                      <div className="mt-3">
                        <Button size="sm" variant="secondary" onClick={() => setShowAllExplanations((v) => !v)}>
                          {showAllExplanations ? "Show fewer explanations" : `Show all ${explanations.entries.filter((e) => e.label === activeExplainLabel).length} explanations for ${labelName(activeExplainLabel)}`}
                        </Button>
                      </div>
                    )}
                  </>
                )}
                <div className="mt-4 rounded-lg border border-line bg-surface2 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                  <p>{explanations.disclaimer}</p>
                  <p className="mt-1">{explanations.method_notes}</p>
                </div>
              </div>
            )}
          </Panel>

          {/* Exports */}
          <Panel title="Exports" subtitle="Download measured results as CSV, JSON, PDF, YAML configuration, figure archives (PNG + SVG) and per-exam predictions. Every export is a research report, not a patient-facing medical report.">
            {exportsList.length === 0 ? (
              <EmptyState title="No exports available" description="Exports are created when an experiment completes." />
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {exportsList.map((ex) => (
                  <a
                    key={ex.format}
                    href={ex.href}
                    download
                    aria-disabled={!ex.available}
                    onClick={(e) => {
                      if (!ex.available) {
                        e.preventDefault();
                        return;
                      }
                      track("download", "download", { format: ex.format, experiment_id: record.id });
                    }}
                    className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors ${ex.available ? "border-line-strong bg-surface text-ink hover:bg-surface2 hover:text-accent" : "pointer-events-none border-line bg-surface2 text-faint opacity-60"}`}
                  >
                    <Download size={14} aria-hidden /> {ex.label}
                  </a>
                ))}
              </div>
            )}
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
              CSV columns: split, label, n, positives, negatives, prevalence, AUROC (CI), AUPRC (CI), Brier (CI), ECE, MCE, tuned/default thresholds, accuracy, balanced accuracy, sensitivity, specificity, precision, recall, F1, TP, TN, FP, FN. Robustness rows use split values like <code className="font-mono">test|noise_0.12</code>.
            </p>
          </Panel>
        </>
      )}

      {/* Model card */}
      <Panel
        title="Model card"
        subtitle="Transparent documentation for this registered model version: purpose, architecture, training data, measured performance, limitations and prohibited uses."
        actions={
          record.status === "completed" && cardRes.data ? (
            <Button size="sm" variant="secondary" onClick={() => setCardOpen((v) => !v)} aria-expanded={cardOpen}>
              <BookOpen size={13} aria-hidden /> {cardOpen ? "Hide model card" : "Show model card"}
            </Button>
          ) : undefined
        }
      >
        {record.status !== "completed" && <p className="text-[13px] text-muted">A model card is generated when the experiment completes and the model is registered.</p>}
        {record.status === "completed" && cardRes.loading && <LoadingBlock rows={2} label="Loading model card" />}
        {record.status === "completed" && !cardRes.loading && cardRes.error && <ErrorPanel error={cardRes.error} onRetry={cardRes.reload} title="Model card could not be loaded" />}
        {cardOpen && cardRes.data && (
          <div className="rounded-lg border border-line bg-surface2 p-4 sm:p-5">
            <Markdown>{cardRes.data.markdown}</Markdown>
          </div>
        )}
        {!cardOpen && cardRes.data && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone="violet" className="font-mono">
              {cardRes.data.model_id} {cardRes.data.version}
            </Badge>
            <span>External validation: {cardRes.data.external_validation?.performed ? "performed" : "not performed"}</span>
            <span>·</span>
            <span>{cardRes.data.limitations?.length ?? 0} documented limitation(s)</span>
            <span>·</span>
            <span>Prohibited for clinical diagnosis or treatment decisions</span>
          </div>
        )}
      </Panel>

      {/* Configuration */}
      <Panel title="Resolved configuration" subtitle="Exact configuration used for this run. Together with the code version and dataset version it makes the experiment reproducible.">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <Badge tone="neutral" className="font-mono">
            {recordsafe(record.artifacts?.checkpoint) ?? "checkpoint not registered"}
          </Badge>
          {record.artifacts?.config && (
            <span>
              Config artifact: <span className="font-mono">{record.artifacts.config}</span>
            </span>
          )}
          {record.dataset && (
            <span>
              Dataset: <span className="font-mono">{record.dataset.id}</span> v{record.dataset.version} · splits {Object.entries(record.dataset.splits ?? {}).map(([k, v]) => `${k}=${v}`).join(", ")}
            </span>
          )}
        </div>
        <details className="mt-3 rounded-lg border border-line bg-surface2">
          <summary className="flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-ink">
            <ListChecks size={14} aria-hidden /> Show resolved configuration (JSON)
          </summary>
          <pre className="scroll-thin max-h-[440px] overflow-auto border-t border-line p-3.5 font-mono text-[11px] leading-relaxed text-muted">{safeJson(record.config ?? {})}</pre>
        </details>
        {record.status === "completed" && (
          <p className="mt-2.5 flex items-start gap-2 text-[11px] leading-relaxed text-muted">
            <ShieldAlert size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
            <span>Research and educational use only. This experiment is not a medical device and its outputs must not be used for diagnosis, triage or treatment decisions.</span>
          </p>
        )}
      </Panel>

    </div>
  );
}

function recordsafe(value: string | null | undefined): string | null {
  return value ?? null;
}
