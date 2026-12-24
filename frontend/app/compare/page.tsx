"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2, Columns3, Download, GitCompareArrows, Info, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { OutcomeBadge, SplitBadge, StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TableEmpty, TableWrap, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { AXIS_LINE, AXIS_TICK, CHART_COLORS, ChartBox, ChartTooltip, GRID_PROPS, LegendChips } from "@/components/charts/ChartKit";
import { mergeCalibrationSeries, mergePrSeries, mergeRocSeries, type ChartRow } from "@/components/charts/merge";
import { useApi, useApiList, usePageView } from "@/lib/hooks";
import { useUiMode } from "@/lib/uiMode";
import { track, trackOnce } from "@/lib/analytics";
import { isStaticEducation } from "@/lib/api";
import type {
  ComparisonResponse,
  ComparisonRow,
  ExperimentSummary,
  ExplanationsResponse,
  ExplanationEntry,
  PairwiseResult,
} from "@/lib/api";
import type { CapabilitiesResponse, ComparisonPlanResponse, DisagreementResponse } from "@/lib/releaseTypes";
import { fmtCi, fmtDuration, fmtInt, fmtMb, fmtMs, fmtNum, fmtSigned, truncate } from "@/lib/format";
import { LABELS, SERIES_COLORS, labelName, planeName } from "@/lib/labels";

const MAX_SELECTION = 8;

function condLabel(id: string): string {
  if (id.startsWith("noise_")) return `Gaussian noise (σ ${id.replace("noise_", "")})`;
  if (id.startsWith("slice_dropout_")) return `Slice dropout (${Math.round(Number(id.replace("slice_dropout_", "")) * 100)}%)`;
  if (id.startsWith("drop_plane_")) return `Missing ${planeName(id.replace("drop_plane_", ""))} plane`;
  return id;
}

function meanOf(values: Array<number | null | undefined>): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

function shortName(row: ComparisonRow): string {
  return truncate(row.name || row.run_id, 46);
}

/** Compact, safe text for a plan factor value (never renders objects directly in React). */
function fmtFactor(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.map((v) => String(v)).join(", ") || "—";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "object") {
    try {
      return truncate(JSON.stringify(value), 48);
    } catch {
      return "—";
    }
  }
  return truncate(String(value), 48);
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="p-2"><LoadingBlock rows={6} label="Loading comparison workspace" /></div>}>
      <CompareInner />
    </Suspense>
  );
}

function CompareInner() {
  usePageView("compare");
  const [uiMode] = useUiMode();
  const technical = uiMode === "research";
  const staticMode = isStaticEducation();
  const searchParams = useSearchParams();
  const queryIds = searchParams.get("ids");
  const experimentsRes = useApi<{ experiments: ExperimentSummary[] }>("/api/experiments?status=completed&limit=200");
  const completed = useMemo(() => experimentsRes.data?.experiments ?? [], [experimentsRes.data]);
  const capabilitiesRes = useApi<CapabilitiesResponse>("/api/capabilities");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [split, setSplit] = useState<"auto" | "test" | "val">("auto");
  const [curveLabel, setCurveLabel] = useState<string>("abnormal");
  const [pairLabel, setPairLabel] = useState<string>("abnormal");
  const [exLabel, setExLabel] = useState<string>("abnormal");
  const [exPlane, setExPlane] = useState<string>("sagittal");
  const initialised = useRef(false);

  /* ----------------------------- reproduce this comparison (Step 5) ----------------------------- */
  const reproduceParam = searchParams.get("reproduce") === "1";
  const twoIds = selectedIds.length === 2 ? selectedIds : null;
  const planPath = twoIds
    ? `/api/comparison/plan?ids=${twoIds.map(encodeURIComponent).join(",")}${split !== "auto" ? `&split=${encodeURIComponent(split)}` : ""}`
    : null;
  const planRes = useApi<ComparisonPlanResponse>(planPath);
  const [disagreeLabel, setDisagreeLabel] = useState<string>("acl");
  const disagreementPath = twoIds
    ? `/api/comparison/disagreement?ids=${twoIds.map(encodeURIComponent).join(",")}&label=${encodeURIComponent(disagreeLabel)}${split !== "auto" ? `&split=${encodeURIComponent(split)}` : ""}`
    : null;
  const disagreeRes = useApi<DisagreementResponse>(disagreementPath);
  const disagreementKey = twoIds ? `${twoIds.join(",")}|${disagreeLabel}|${split}` : "";
  const [revealKey, setRevealKey] = useState<string | null>(null);
  const revealed = revealKey !== null && revealKey === disagreementKey;

  // Initial selection from ?ids= or a sensible default (first 4 completed runs)
  useEffect(() => {
    if (initialised.current || completed.length === 0) return;
    initialised.current = true;
    const byId = new Map(completed.map((e) => [e.id, e]));
    if (queryIds) {
      const wanted = queryIds.split(",").map((s) => s.trim()).filter((s) => byId.has(s));
      if (wanted.length > 0) {
        setSelectedIds(Array.from(new Set(wanted)).slice(0, staticMode ? 2 : MAX_SELECTION));
        return;
      }
    }
    if (staticMode) {
      const matched = (capabilitiesRes.data?.matched_comparison?.experiment_ids ?? []).filter((id) => byId.has(id));
      setSelectedIds((matched.length === 2 ? matched : completed.slice(0, 2).map((e) => e.id)).slice(0, 2));
      return;
    }
    setSelectedIds(completed.slice(0, 4).map((e) => e.id));
  }, [completed, queryIds, staticMode, capabilitiesRes.data]);

  // Follow later ?ids= changes on the same route (for example the "pair that disagrees" link) without remounting.
  const lastQueryIds = useRef<string | null>(null);
  useEffect(() => {
    if (!queryIds || completed.length === 0) return;
    if (lastQueryIds.current === queryIds) return;
    lastQueryIds.current = queryIds;
    const byId = new Map(completed.map((e) => [e.id, e]));
    const wanted = queryIds.split(",").map((s) => s.trim()).filter((s) => byId.has(s));
    if (wanted.length > 0) setSelectedIds(Array.from(new Set(wanted)).slice(0, MAX_SELECTION));
  }, [queryIds, completed]);

  const toggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECTION) return prev;
      return [...prev, id];
    });
  }, []);

  const comparisonPath = selectedIds.length > 0 ? `/api/comparison?ids=${selectedIds.map(encodeURIComponent).join(",")}${split !== "auto" ? `&split=${split}` : ""}` : null;
  const comparisonRes = useApi<ComparisonResponse>(comparisonPath);
  const comparison = comparisonRes.data;
  const rows = useMemo(() => comparison?.rows ?? [], [comparison]);

  // Auto-scroll to the reproduction panel once when opened with ?reproduce=1.
  const scrolledReproduce = useRef(false);
  useEffect(() => {
    if (!reproduceParam || scrolledReproduce.current || !planRes.data) return;
    scrolledReproduce.current = true;
    document.getElementById("reproduce")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [reproduceParam, planRes.data]);

  // Count a comparison view once per distinct selected set and split.
  const viewedKeys = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!comparison || selectedIds.length === 0) return;
    const key = `${[...selectedIds].sort().join(",")}|${comparison.split}`;
    if (viewedKeys.current.has(key)) return;
    viewedKeys.current.add(key);
    track("comparison_viewed", "compare", { n_experiments: selectedIds.length, has_reproduce: Boolean(planRes.data) });
    trackOnce("comparison_opened", "comparison_opened", "compare", { n_experiments: selectedIds.length });
  }, [comparison, selectedIds, planRes.data]);

  const colorFor = useCallback(
    (runId: string) => {
      const idx = rows.findIndex((r) => r.run_id === runId);
      return CHART_COLORS[(idx < 0 ? 0 : idx) % CHART_COLORS.length];
    },
    [rows],
  );
  const nameFor = useCallback(
    (runId: string) => {
      const r = rows.find((x) => x.run_id === runId);
      return r ? `${r.run_id} · ${shortName(r)}` : runId;
    },
    [rows],
  );

  const exportBase = comparison ? `/api/comparison/export?ids=${rows.map((r) => encodeURIComponent(r.run_id)).join(",")}&split=${encodeURIComponent(comparison.split)}` : null;

  /* ----------------------------- chart data ----------------------------- */
  const aurocBarData = useMemo(() => {
    return LABELS.map((label) => {
      const row: ChartRow = { label: labelName(label) };
      for (const r of rows) row[r.run_id] = r.per_label?.[label]?.auroc ?? null;
      return row;
    });
  }, [rows]);

  const rocSeries = useMemo(() => {
    return rows.map((r) => {
      const lab = comparison?.curves?.[r.run_id]?.labels?.[curveLabel];
      return { key: r.run_id, runId: r.run_id, color: colorFor(r.run_id), label: `${nameFor(r.run_id)} (AUROC ${fmtNum(lab?.auroc)})`, fpr: lab?.roc?.fpr ?? [], tpr: lab?.roc?.tpr ?? [] };
    });
  }, [rows, comparison, curveLabel, colorFor, nameFor]);
  const rocData = useMemo(() => mergeRocSeries(rocSeries.map((s) => ({ key: s.key, fpr: s.fpr, tpr: s.tpr }))), [rocSeries]);

  const prData = useMemo(() => {
    const series = rows.map((r) => {
      const lab = comparison?.curves?.[r.run_id]?.labels?.[curveLabel];
      return { key: r.run_id, recall: lab?.pr?.recall ?? [], precision: lab?.pr?.precision ?? [] };
    });
    return mergePrSeries(series);
  }, [rows, comparison, curveLabel]);

  const calibData = useMemo(() => {
    const series = rows.map((r) => {
      const lab = comparison?.curves?.[r.run_id]?.labels?.[curveLabel];
      return { key: r.run_id, bins: lab?.calibration ?? [] };
    });
    return mergeCalibrationSeries(series);
  }, [rows, comparison, curveLabel]);

  const robustnessConds = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) for (const k of Object.keys(r.robustness ?? {})) set.add(k);
    return Array.from(set);
  }, [rows]);

  const robustnessData = useMemo(() => {
    return robustnessConds.map((cond) => {
      const row: ChartRow = { condition: condLabel(cond) };
      for (const r of rows) row[r.run_id] = meanOf(LABELS.map((l) => r.robustness?.[cond]?.[l] ?? null));
      return row;
    });
  }, [robustnessConds, rows]);

  const pairwiseByLabel = useMemo(() => {
    const map: Record<string, PairwiseResult[]> = {};
    for (const p of comparison?.pairwise ?? []) {
      (map[p.label] ??= []).push(p);
    }
    return map;
  }, [comparison]);

  /* ----------------------------- explainability comparison ----------------------------- */
  const explainModels = useMemo(
    () =>
      staticMode
        ? []
        : rows
            .filter((r) => r.has_explanations)
            .map((r) => ({ run_id: r.run_id, name: r.name, model_id: r.model_id, version: r.version, color: colorFor(r.run_id) })),
    [rows, colorFor, staticMode],
  );
  const explainPaths = useMemo(() => {
    if (!comparison || staticMode) return [];
    return explainModels.map(
      (m) =>
        `/api/models/${encodeURIComponent(m.model_id)}/explanations?version=${encodeURIComponent(m.version ?? "")}&label=${encodeURIComponent(exLabel)}&plane=${encodeURIComponent(exPlane)}&split=${encodeURIComponent(comparison.split)}`,
    );
  }, [comparison, explainModels, exLabel, exPlane]);
  const explainGalleries = useApiList<ExplanationsResponse>(explainPaths);

  const explainComparison = useMemo(() => {
    const galleries = explainGalleries.data;
    const filtered = galleries.map((g) => (g?.entries ?? []).filter((e) => e.label === exLabel && e.plane === exPlane));
    if (filtered.length === 0) return { examId: null as string | null, entries: [] as Array<ExplanationEntry | null>, note: "" };
    let inter: Set<string> | null = null;
    for (const es of filtered) {
      const s = new Set<string>(es.map((e) => e.exam_id));
      if (inter === null) {
        inter = s;
      } else {
        const prev: Set<string> = inter;
        inter = new Set<string>(Array.from(prev).filter((x) => s.has(x)));
      }
    }
    const sharedIds: string[] = inter ? Array.from(inter as Set<string>) : [];
    let sharedExam: string | null = null;
    if (sharedIds.length > 0) {
      sharedExam = sharedIds.find((id) => filtered[0].some((e) => e.exam_id === id && e.outcome === "TP")) ?? sharedIds[0];
    }
    const entries = filtered.map((es) => {
      if (sharedExam) return es.find((e) => e.exam_id === sharedExam && e.outcome === "TP") ?? es.find((e) => e.exam_id === sharedExam) ?? null;
      return es.find((e) => e.outcome === "TP") ?? es[0] ?? null;
    });
    const note = sharedExam
      ? `Shared examination ${sharedExam}: every selected explainable model has a stored ${labelName(exLabel)} map in the ${planeName(exPlane)} plane${entries.some((e) => e?.outcome === "TP") ? " (true positives preferred)" : ""}.`
      : "No single examination has stored explanations for every selected model. Each card shows that model's highest-confidence true-positive map instead, so cases may differ between models.";
    return { examId: sharedExam, entries, note };
  }, [explainGalleries.data, exLabel, exPlane]);

  const explainShown = useRef("");
  useEffect(() => {
    if (!comparison || explainModels.length < 2 || explainGalleries.loading) return;
    const key = `${comparison.split}-${exLabel}-${exPlane}-${explainComparison.entries.filter(Boolean).length}`;
    if (explainShown.current === key) return;
    explainShown.current = key;
    if (explainComparison.entries.some(Boolean)) track("demo_interaction", "compare", { action: "explainability_comparison", label: exLabel, plane: exPlane });
  }, [comparison, explainModels.length, explainGalleries.loading, explainComparison, exLabel, exPlane]);

  /* ----------------------------- render ----------------------------- */
  const selectionCount = selectedIds.length;

  if (!technical) {
    const rows = comparison?.rows ?? [];
    const labels = rows[0]?.per_label ? Object.keys(rows[0].per_label) : [];
    const first = rows[0];
    const second = rows[1];
    const aurocFor = (row: ComparisonRow | undefined, label: string): string => {
      const m = row?.per_label?.[label];
      return typeof m?.auroc === "number" ? m.auroc.toFixed(3) : "—";
    };
    return (
      <div className="mx-auto max-w-[1040px] space-y-4">
        <PageHeader
          eyebrow="Compare · synthetic data only"
          title="How do two models compare?"
          subtitle="Compare two ways of combining slice predictions into one exam score on 12 synthetic knee exams. The scores come from a real software run on computer-generated data. They are not clinical evidence."
        />
        {selectionCount === 0 && completed.length > 0 && <EmptyState title="No experiments selected" description="Switch to Research mode to choose experiments to compare." />}
        {selectionCount > 0 && comparisonRes.loading && !comparison && (
          <Panel title="Loading comparison">
            <LoadingBlock rows={4} label="Loading the stored comparison" />
          </Panel>
        )}
        {selectionCount > 0 && comparisonRes.error && <ErrorPanel error={comparisonRes.error} onRetry={comparisonRes.reload} title="The comparison could not be loaded" />}
        {first && second && (
          <Panel title="Stored results on the synthetic fixture" subtitle={`${first.n_eval_exams ?? 12} synthetic exams · same data, split, encoder and seed`}>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison results table, scroll horizontally if needed">
              <table className="w-full min-w-[460px] border-collapse text-left text-[13px]">
                <caption className="sr-only">AUROC by label for mean pooling and gated attention</caption>
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                    <th scope="col" className="py-2 pr-2 font-semibold">How slices are combined</th>
                    {labels.map((l) => (
                      <th key={l} scope="col" className="py-2 pr-2 font-semibold">{labelName(l)} AUROC</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[first, second].map((r) => (
                    <tr key={r.run_id} className="border-b border-line/70">
                      <td className="py-2.5 pr-2">
                        <span className="font-medium text-ink">{r.aggregation === "attention" || r.fusion === "gated" ? "Gated attention" : "Mean pooling"}</span>
                        <span className="block font-mono text-[10.5px] text-muted">{r.name}</span>
                      </td>
                      {labels.map((l) => (
                        <td key={l} className="py-2.5 pr-2 font-mono text-ink">{aurocFor(r, l)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink/90">
              <p>
                <span className="font-semibold text-ink">How to read AUROC:</span> 0.5 means the model ranks a positive exam no better than chance. 1.0
                means every positive exam is ranked above every negative exam. Values below 0.5 mean the ranking works in the wrong direction.
              </p>
              <p>
                On this very small synthetic set, the two methods score differently on each label. With one seed and {first.n_eval_exams ?? 12} exams,
                those differences are unstable. They show that the software runs end to end, not that one method is better or that either is ready for
                real patients.
              </p>
            </div>
          </Panel>
        )}
        <Callout tone="info" title="Want the full analysis?">
          <p>
            Switch to <span className="font-medium text-ink">Research mode</span> in the top bar to see experiment configuration, calibration, the
            reproduction plan, paired bootstrap tests and provenance. Switch back at any time; your selected experiments stay as they are.
          </p>
        </Callout>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
          <Link href="/learn#aggregation" className="font-medium text-accent hover:underline">
            Lesson: Understanding attention and aggregation
          </Link>
          <Link href="/workspace" className="font-medium text-accent hover:underline">
            Open the imaging workspace
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Benchmark workspace"
        title="Model Comparison"
        subtitle="Compare completed experiments side by side: design, efficiency, discrimination, calibration, robustness, paired bootstrap tests and explanation maps. Comparisons are only valid on equivalent data splits; the alignment check is shown for every comparison."
        actions={
          staticMode ? undefined : (
          <>
            <a
              href={exportBase ? `${exportBase}&format=csv` : "#"}
              download
              aria-disabled={!exportBase}
              onClick={(e) => {
                if (!exportBase) {
                  e.preventDefault();
                  return;
                }
                track("download", "download", { format: "comparison_csv", source: "compare" });
              }}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium ${exportBase ? "border-line-strong bg-surface text-ink hover:bg-surface2" : "pointer-events-none border-line bg-surface2 text-faint opacity-60"}`}
            >
              <Download size={14} aria-hidden /> Comparison CSV
            </a>
            <a
              href={exportBase ? `${exportBase}&format=json` : "#"}
              download
              aria-disabled={!exportBase}
              onClick={(e) => {
                if (!exportBase) {
                  e.preventDefault();
                  return;
                }
                track("download", "download", { format: "comparison_json", source: "compare" });
              }}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium ${exportBase ? "border-line-strong bg-surface text-ink hover:bg-surface2" : "pointer-events-none border-line bg-surface2 text-faint opacity-60"}`}
            >
              <Download size={14} aria-hidden /> Comparison JSON
            </a>
          </>
          )
        }
      />

      {staticMode && (
        <p className="rounded border border-line bg-surface2/60 px-3 py-2 text-[12px] leading-relaxed text-muted">
          Educational edition: one precomputed matched comparison is included. Downloads, the experiment registry and other run pairs are not part of the static bundle.
        </p>
      )}

      {/* Selection */}
      {!staticMode && (
      <Panel
        title="Select experiments"
        subtitle={`Choose up to ${MAX_SELECTION} completed experiments. Comparisons are most meaningful between runs from the same suite (identical dataset version, splits, preprocessing and protocol).`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedTabs
              ariaLabel="Evaluation split"
              size="sm"
              value={split}
              onChange={(v) => setSplit(v as "auto" | "test" | "val")}
              tabs={[
                { id: "auto", label: "Auto split" },
                { id: "test", label: "test" },
                { id: "val", label: "val" },
              ]}
            />
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])} disabled={selectionCount === 0}>
              Clear selection
            </Button>
          </div>
        }
      >
        {experimentsRes.loading && <LoadingBlock rows={3} label="Loading completed experiments" />}
        {!experimentsRes.loading && experimentsRes.error && <ErrorPanel error={experimentsRes.error} onRetry={experimentsRes.reload} title="Experiments could not be loaded" />}
        {!experimentsRes.loading && !experimentsRes.error && completed.length === 0 && (
          <EmptyState icon={<GitCompareArrows size={22} aria-hidden />} title="No completed experiments to compare" description="Train at least one experiment first (python -m research.train --config configs/runs/baseline.yaml). Completed runs appear here for selection." />
        )}
        {completed.length > 0 && (
          <>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {completed.map((e) => {
                const checked = selectedIds.includes(e.id);
                const disabled = !checked && selectionCount >= MAX_SELECTION;
                return (
                  <label
                    key={e.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${checked ? "border-accent bg-accent-soft" : "border-line bg-surface2 hover:border-line-strong"} ${disabled ? "cursor-not-allowed opacity-55" : ""}`}
                  >
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={checked} disabled={disabled} onChange={() => toggle(e.id)} aria-label={`Select ${e.id} ${e.name} for comparison`} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-accent">{e.id}</span>
                        <span className="text-[12.5px] font-semibold leading-snug text-ink">{truncate(e.name, 60)}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge tone="violet" className="font-mono">
                          {e.model?.id} {e.model?.version ?? ""}
                        </Badge>
                        <Badge tone="neutral">{e.model?.aggregation}</Badge>
                        <Badge tone="neutral">{e.model?.fusion}</Badge>
                        <Badge tone="neutral">seed {e.seed}</Badge>
                        {e.dataset?.synthetic ? <SyntheticBadge synthetic /> : <Badge tone="teal">Real data</Badge>}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted">
                        {(e.model?.planes ?? []).map(planeName).join(" + ")} · macro AUROC <span className="tnum font-mono text-ink">{fmtNum(e.summary?.macro?.auroc)}</span> on {e.summary?.primary_split ?? "—"} · {(e.tags ?? []).slice(0, 3).map((t) => `#${t}`).join(" ")}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-muted">
              {selectionCount} of {MAX_SELECTION} selected. Tip: open a run from the Experiments page and choose “Compare this run”, or select several runs from the same experiment suite.
            </p>
          </>
        )}
      </Panel>
      )}

      {selectionCount === 0 && completed.length > 0 && <EmptyState title="Select at least one experiment" description="Pick completed experiments above to build the comparison table and charts." />}

      {selectionCount > 0 && comparisonRes.loading && !comparison && (
        <Panel title="Building comparison">
          <LoadingBlock rows={6} label="Computing comparison, curves and paired bootstrap tests" />
          <p className="mt-2 text-xs text-muted">Paired bootstrap tests are computed on the server for the selected experiments; this can take a few seconds.</p>
        </Panel>
      )}
      {selectionCount > 0 && comparisonRes.error && <ErrorPanel error={comparisonRes.error} onRetry={comparisonRes.reload} title="The comparison could not be built" />}

      {selectionCount > 0 && selectionCount !== 2 && (
        <Panel id="reproduce" title="Reproduce this comparison" subtitle="A controlled reproducibility view needs exactly two completed runs (for example the matched mean-pooling and gated-attention pair).">
          <p className="text-[13px] leading-relaxed text-muted">Select exactly two runs to reproduce a controlled comparison. Currently selected: {selectionCount}.</p>
        </Panel>
      )}

      {selectionCount === 2 && (
        <Panel
          id="reproduce"
          title="Reproduce this comparison"
          subtitle="What changed, what stayed fixed, what the stored runs show and what they cannot establish. Built from stored run artifacts."
          actions={
            planRes.data ? (
              planRes.data.matched ? (
                <Badge tone="teal">Matched pair</Badge>
              ) : (
                <Badge tone="amber">Not a matched pair</Badge>
              )
            ) : undefined
          }
        >
          {planRes.loading && !planRes.data && <LoadingBlock rows={3} label="Loading the comparison plan" />}
          {planRes.error && <ErrorPanel error={planRes.error} onRetry={planRes.reload} title="The reproduction plan could not be loaded" />}
          {planRes.data &&
            (() => {
              const plan = planRes.data;
              const po = plan.primary_outcome;
              return (
                <div className="space-y-4">
                  <Callout tone="info" icon={<Info size={15} aria-hidden />}>
                    <p>
                      <span className="font-medium">Retrospective analysis plan.</span> {plan.plan_note}{" "}
                      {plan.prospective_registration ? "" : "No preregistration is claimed."}
                    </p>
                  </Callout>

                  {!plan.matched && plan.matched_reasons.length > 0 && (
                    <div className="rounded-lg border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-[12px] leading-relaxed">
                      <div className="font-semibold text-ink">Why this is not a matched pair</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink/90">
                        {plan.matched_reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-lg border border-line bg-surface2 p-3.5">
                    <div className="rule-label mb-2">Primary outcome (prespecified for this view)</div>
                    {po ? (
                      <>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div>
                            <div className="text-[11px] text-muted">Mean pooling · {labelName(po.label)} AUROC</div>
                            <div className="tnum font-mono text-xl font-semibold text-ink">{fmtNum(po.auroc_mean)}</div>
                          </div>
                          <div>
                            <div className="text-[11px] text-muted">Gated attention · {labelName(po.label)} AUROC</div>
                            <div className="tnum font-mono text-xl font-semibold text-ink">{fmtNum(po.auroc_attention)}</div>
                          </div>
                          <div>
                            <div className="text-[11px] text-muted">Difference (attention − mean)</div>
                            <div className="tnum font-mono text-xl font-semibold text-ink">
                              {fmtSigned(po.observed_difference)}
                              {po.ci && <span className="ml-1 text-[11px] font-normal text-muted">95% CI {fmtCi(po.ci)}</span>}
                            </div>
                          </div>
                        </div>
                        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                          Paired examination-level bootstrap on {po.n_common_exams ?? "—"} common exams · {po.n_boot_valid ?? "—"} of {po.n_boot ?? "—"} resamples valid · seed{" "}
                          {po.bootstrap_seed ?? "—"} · approximate two-sided p = {po.p_value === null || po.p_value === undefined ? "—" : po.p_value.toFixed(3)}. {po.p_value_note} A confidence interval that includes 0 is compatible with no difference.
                        </p>
                      </>
                    ) : (
                      <p className="text-[12.5px] leading-relaxed text-muted">
                        No primary outcome is available for this selection. The primary contrast needs the encoder-matched pair: one mean-pooling run and one gated-attention run of the same residual encoder.
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="min-w-0">
                      <div className="rule-label mb-2">What changed</div>
                      <ul className="space-y-1.5 text-[12.5px]">
                        {plan.changed_factors.map((c, i) => (
                          <li key={i} className="rounded border border-line bg-surface px-2.5 py-2">
                            <span className="font-medium text-ink">{c.factor}:</span> <span className="text-muted">{c.control}</span> → <span className="text-ink">{c.experiment}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="rule-label mb-1.5 mt-3">Secondary outcomes</div>
                      <p className="text-[12px] leading-relaxed text-muted">
                        {plan.secondary_outcomes.map((s, i) => `${s.label ? `${labelName(s.label)} · ` : ""}${s.metric}`).join("; ")}. These are secondary and are not the prespecified contrast.
                      </p>
                    </div>
                    <div className="min-w-0">
                      <div className="rule-label mb-2">What stayed fixed</div>
                      {plan.fixed_factors.length === 0 ? (
                        <p className="text-[12.5px] text-muted">Fixed factors cannot be listed for this selection.</p>
                      ) : (
                        <div className="scroll-thin max-h-[320px] overflow-auto rounded border border-line">
                          <table className="w-full border-collapse text-left text-[11.5px]">
                            <thead className="bg-surface2 font-mono text-[10px] uppercase tracking-wide text-faint">
                              <tr>
                                <th scope="col" className="px-2.5 py-1.5 font-semibold">Factor</th>
                                <th scope="col" className="px-2.5 py-1.5 font-semibold">Control</th>
                                <th scope="col" className="px-2.5 py-1.5 font-semibold">Attention</th>
                                <th scope="col" className="px-2.5 py-1.5 font-semibold">Check</th>
                              </tr>
                            </thead>
                            <tbody>
                              {plan.fixed_factors.map((f) => (
                                <tr key={f.factor} className="border-t border-line">
                                  <td className="px-2.5 py-1.5 font-mono text-[10.5px] text-muted">{f.factor}</td>
                                  <td className="px-2.5 py-1.5 text-ink">{fmtFactor(f.control)}</td>
                                  <td className="px-2.5 py-1.5 text-ink">{fmtFactor(f.experiment)}</td>
                                  <td className={`whitespace-nowrap px-2.5 py-1.5 font-medium ${f.same ? "text-teal" : "text-warn"}`}>
                                    <span aria-hidden>{f.same ? "✓" : "✗"}</span> {f.same ? "same" : "differs"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div>
                      <div className="rule-label mb-2">What this cannot establish</div>
                      <ul className="list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-ink/90">
                        {plan.cannot_establish.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 text-[12px] leading-relaxed text-muted">
                      <p>
                        <span className="font-medium text-ink">Tuned hyperparameters.</span> {plan.tuned_hyperparameters}
                      </p>
                      <p>
                        <span className="font-medium text-ink">Seeds.</span> {plan.seed_note}
                      </p>
                      {plan.evaluation.warnings.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-5">
                          {plan.evaluation.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                      {plan.limitations.length > 0 && (
                        <details>
                          <summary className="cursor-pointer font-medium text-ink">Run limitations</summary>
                          <ul className="mt-1 list-disc space-y-0.5 pl-5">
                            {plan.limitations.map((l, i) => (
                              <li key={i}>{l}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  </div>

                  {!staticMode && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
                    <span className="rule-label">Reproducibility package</span>
                    {plan.experiment_ids.map((id) => (
                      <a
                        key={id}
                        href={`/api/experiments/${encodeURIComponent(id)}/repro-package`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => track("download", "compare", { what: "repro_package", experiment_id: id })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-[12.5px] font-medium text-ink hover:bg-surface2"
                      >
                        <Download size={13} aria-hidden /> {id} package (JSON)
                      </a>
                    ))}
                    <span className="text-[11px] text-muted">Sanitised config, environment, metrics, model card, limitations and rerun commands. No weights or private paths.</span>
                  </div>
                  )}
                  <p className="text-[11px] leading-relaxed text-muted">{plan.data_disclaimer}</p>
                </div>
              );
            })()}
        </Panel>
      )}

      {comparison && (
        <>
          {/* Alignment */}
          {comparison.aligned ? (
            <Callout tone="success" title="Equivalent evaluation conditions" icon={<CheckCircle2 size={16} aria-hidden />}>
              <p>
                {comparison.alignment_note} <span className="font-medium">Split:</span> <span className="font-mono">{comparison.split}</span> · <span className="font-medium">Experiments:</span> {comparison.n_experiments} ·{" "}
                <span className="font-medium">Bootstrap:</span> {comparison.bootstrap?.n_boot ?? "—"} resamples ({comparison.bootstrap?.method ?? "percentile"})
              </p>
            </Callout>
          ) : (
            <Callout tone="warn" title="Not on equivalent splits — interpret with caution" icon={<TriangleAlert size={16} aria-hidden />}>
              <p>{comparison.alignment_note}</p>
              {comparison.warnings.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {comparison.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </Callout>
          )}
          {comparison.aligned && comparison.warnings.length > 0 && (
            <Callout tone="info" title="Comparison notes">
              <ul className="list-disc space-y-0.5 pl-5">
                {comparison.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Callout>
          )}
          {rows.some((r) => r.synthetic) && (
            <Callout tone="warn" title="Synthetic development fixture" icon={<TriangleAlert size={16} aria-hidden />}>
              {rows.every((r) => r.synthetic)
                ? "All selected experiments were trained and evaluated on the synthetic MRNet-format fixture (computer phantoms, planted signals). Differences between runs demonstrate the experimental pipeline only; they are not evidence about real knee MRI or clinical performance."
                : "Some selected experiments use synthetic data. Check the data badge on each row before drawing conclusions."}
            </Callout>
          )}

          {/* Design & efficiency table */}
          <Panel title="Design, efficiency and headline metrics" subtitle={`Rows ordered by experiment ID. Split: ${comparison.split}. Macro values are means over available labels.`} padded={false}>
            <TableWrap className="rounded-none border-0">
              <Thead>
                <tr>
                  <Th sticky>Run</Th>
                  <Th>Architecture</Th>
                  <Th align="right">Params</Th>
                  <Th>Pooling</Th>
                  <Th>Fusion</Th>
                  <Th>Planes</Th>
                  <Th align="right">Seed</Th>
                  <Th align="right">Epochs</Th>
                  <Th align="right">Train time</Th>
                  <Th align="right">Inference</Th>
                  <Th align="right">Checkpoint</Th>
                  <Th align="right">Macro AUROC</Th>
                  <Th align="right">Macro AUPRC</Th>
                  <Th align="right">Macro Brier</Th>
                  <Th align="right">Macro ECE</Th>
                  <Th align="right">Macro F1</Th>
                </tr>
              </Thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.run_id}>
                    <Td sticky className="min-w-[220px] bg-surface">
                      <div className="flex items-center gap-2">
                        <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorFor(r.run_id) }} aria-hidden />
                        {staticMode ? (
                          <span className="font-mono text-[11px] font-semibold text-ink">{r.run_id}</span>
                        ) : (
                          <Link href={`/experiments/${r.run_id}`} className="font-mono text-[11px] font-semibold text-accent hover:underline">
                            {r.run_id}
                          </Link>
                        )}
                        <span className="rounded-full border border-line bg-surface2 px-1.5 text-[10px] font-mono text-muted">{r.version ?? "—"}</span>
                      </div>
                      <div className="mt-0.5 text-[12px] font-medium leading-snug text-ink">{truncate(r.name, 64)}</div>
                      <div className="mt-0.5 font-mono text-[10.5px] text-muted">{r.model_id}</div>
                    </Td>
                    <Td>
                      <span className="text-xs">{r.architecture}</span>
                      <div className="text-[10.5px] text-muted">{r.family}</div>
                    </Td>
                    <Td align="right">{fmtInt(r.params)}</Td>
                    <Td>
                      <Badge tone="neutral">{r.aggregation ?? "—"}</Badge>
                    </Td>
                    <Td>
                      <Badge tone="neutral">{r.fusion ?? "—"}</Badge>
                    </Td>
                    <Td>
                      <span className="text-xs">{(r.planes ?? []).map(planeName).join(" + ")}</span>
                    </Td>
                    <Td align="right">{r.seed}</Td>
                    <Td align="right">{r.epochs_run ?? "—"}</Td>
                    <Td align="right">{fmtDuration(r.train_duration_s)}</Td>
                    <Td align="right">{fmtMs(r.inference_ms_per_exam)}</Td>
                    <Td align="right">{fmtMb(r.checkpoint_size_mb)}</Td>
                    <Td align="right" className="font-semibold text-ink">
                      {fmtNum(r.macro_auroc)}
                    </Td>
                    <Td align="right">{fmtNum(r.macro_auprc)}</Td>
                    <Td align="right">{fmtNum(r.macro_brier)}</Td>
                    <Td align="right">{fmtNum(r.macro_ece)}</Td>
                    <Td align="right">{fmtNum(r.macro_f1)}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
            <p className="px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">
              Inference latency is the median single-examination time on the training device (batch size 1) and is hardware dependent; training time covers the full pipeline including evaluation, explanation and export. Checkpoint size is the versioned weights file only.
            </p>
          </Panel>

          {/* Per-label table */}
          <Panel title="Per-label performance" subtitle={`Operating points use thresholds selected on each run's validation split (Youden's J). AUROC/AUPRC are threshold-free; 95% CIs come from examination-level bootstrap resampling.`} padded={false}>
            <TableWrap className="rounded-none border-0">
              <Thead>
                <tr>
                  <Th sticky rowSpan={2}>
                    Run
                  </Th>
                  {LABELS.map((l) => (
                    <Th key={l} align="center" className="border-l border-line">
                      {labelName(l)}
                    </Th>
                  ))}
                </tr>
                <tr>
                  {LABELS.map((l) => (
                    <Th key={`${l}-sub`} className="border-l border-line">
                      <span className="flex items-center gap-3">
                        <span>AUROC (CI)</span>
                        <span>AUPRC</span>
                        <span>Sens</span>
                        <span>Spec</span>
                        <span>F1</span>
                        <span>Brier</span>
                        <span>ECE</span>
                        <span>Thr</span>
                      </span>
                    </Th>
                  ))}
                </tr>
              </Thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.run_id}>
                    <Td sticky className="bg-surface">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colorFor(r.run_id) }} aria-hidden />
                        <span className="font-mono text-[11px] font-semibold text-ink">{r.run_id}</span>
                      </span>
                      <div className="text-[11px] text-muted">{truncate(r.name, 42)}</div>
                    </Td>
                    {LABELS.map((l) => {
                      const m = r.per_label?.[l];
                      return (
                        <Td key={l} align="right" className="border-l border-line/60">
                          <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                            <span>
                              <span className="font-semibold text-ink">{fmtNum(m?.auroc)}</span> <span className="text-[10.5px] text-muted">{fmtCi(m?.auroc_ci)}</span>
                            </span>
                            <span>{fmtNum(m?.auprc)}</span>
                            <span>{fmtNum(m?.sensitivity)}</span>
                            <span>{fmtNum(m?.specificity)}</span>
                            <span>{fmtNum(m?.f1)}</span>
                            <span>{fmtNum(m?.brier)}</span>
                            <span>{fmtNum(m?.ece)}</span>
                            <span className="font-mono text-xs">{fmtNum(m?.threshold, 3)}</span>
                          </div>
                        </Td>
                      );
                    })}
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
            <p className="px-4 py-2.5 text-[11px] text-muted sm:px-5">Per-label values are on the <span className="font-mono">{comparison.split}</span> split; n = {rows[0]?.n_eval_exams ?? "—"} examinations per run{comparison.aligned ? " (identical exam set for every row)" : " (exam sets may differ — see alignment warning)"}.</p>
          </Panel>

          {/* Charts */}
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Discrimination by label" subtitle={`Per-label AUROC on the ${comparison.split} split. Higher is better; 0.5 is chance level.`}>
              <ChartBox label="Grouped bar chart of per-label AUROC for each selected experiment">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aurocBarData} margin={{ top: 6, right: 8, left: -14, bottom: 0 }} barGap={2}>
                    <CartesianGrid {...GRID_PROPS} />
                    <XAxis dataKey="label" tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                    <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                    <Tooltip cursor={{ fill: "var(--surface-3)", opacity: 0.5 }} content={<ChartTooltip digits={3} />} />
                    {rows.map((r) => (
                      <Bar key={r.run_id} dataKey={r.run_id} name={`${r.run_id} · ${shortName(r)}`} fill={colorFor(r.run_id)} radius={[3, 3, 0, 0]} maxBarSize={26} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </ChartBox>
              <LegendChips className="mt-2" items={rows.map((r) => ({ label: `${r.run_id} · ${shortName(r)}`, color: colorFor(r.run_id) }))} />
            </Panel>

            <Panel
              title="Robustness checks"
              subtitle={`Mean per-label AUROC under evaluation-time corruptions (no retraining) on the ${comparison.split} split.`}
              actions={<Badge tone="neutral">{robustnessConds.length} condition{robustnessConds.length === 1 ? "" : "s"}</Badge>}
            >
              {robustnessConds.length === 0 ? (
                <EmptyState title="No robustness conditions stored" description="Robustness checks are stored for runs trained with the standard pipeline." />
              ) : (
                <>
                  <ChartBox label="Grouped bar chart of robustness AUROC per condition and experiment">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={robustnessData} margin={{ top: 6, right: 8, left: -14, bottom: 0 }} barGap={2}>
                        <CartesianGrid {...GRID_PROPS} />
                        <XAxis dataKey="condition" tick={{ fill: "var(--chart-text)", fontSize: 10 }} stroke={AXIS_LINE.stroke} tickLine={false} interval={0} />
                        <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                        <Tooltip cursor={{ fill: "var(--surface-3)", opacity: 0.5 }} content={<ChartTooltip digits={3} />} />
                        {rows.map((r) => (
                          <Bar key={r.run_id} dataKey={r.run_id} name={`${r.run_id} · ${shortName(r)}`} fill={colorFor(r.run_id)} radius={[3, 3, 0, 0]} maxBarSize={22} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartBox>
                  <LegendChips className="mt-2" items={rows.map((r) => ({ label: `${r.run_id} · ${shortName(r)}`, color: colorFor(r.run_id) }))} />
                </>
              )}
            </Panel>
          </div>

          <Panel
            title="ROC, precision–recall and calibration overlays"
            subtitle="Curves are drawn from the stored per-exam predictions of each run on the same split. Calibration uses 10 equal-width probability bins; the dashed diagonal is perfect calibration."
            actions={<SegmentedTabs ariaLabel="Curve label" size="sm" value={curveLabel} onChange={setCurveLabel} tabs={LABELS.map((l) => ({ id: l, label: labelName(l) }))} />}
          >
            <div className="grid gap-6 lg:grid-cols-3">
              <div>
                <h3 className="mb-1 text-[13px] font-semibold text-ink">ROC — {labelName(curveLabel)}</h3>
                <ChartBox height={240} label={`ROC overlay for ${labelName(curveLabel)}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={rocData} margin={{ top: 8, right: 10, left: -16, bottom: 4 }}>
                      <CartesianGrid {...GRID_PROPS} />
                      <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <Tooltip content={<ChartTooltip digits={3} labelPrefix="FPR " />} />
                      {rocSeries.map((s) => (
                        <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartBox>
              </div>
              <div>
                <h3 className="mb-1 text-[13px] font-semibold text-ink">Precision–recall — {labelName(curveLabel)}</h3>
                <ChartBox height={240} label={`Precision-recall overlay for ${labelName(curveLabel)}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={prData} margin={{ top: 8, right: 10, left: -16, bottom: 4 }}>
                      <CartesianGrid {...GRID_PROPS} />
                      <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <Tooltip content={<ChartTooltip digits={3} labelPrefix="Recall " />} />
                      {rows.map((r) => (
                        <Line key={r.run_id} type="monotone" dataKey={r.run_id} name={`${r.run_id} · ${shortName(r)}`} stroke={colorFor(r.run_id)} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartBox>
              </div>
              <div>
                <h3 className="mb-1 text-[13px] font-semibold text-ink">Calibration — {labelName(curveLabel)}</h3>
                <ChartBox height={240} label={`Calibration overlay for ${labelName(curveLabel)}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={calibData} margin={{ top: 8, right: 10, left: -16, bottom: 4 }}>
                      <CartesianGrid {...GRID_PROPS} />
                      <XAxis type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <YAxis type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                      <Tooltip content={<ChartTooltip digits={3} labelPrefix="Predicted " />} />
                      <Line type="linear" dataKey="ideal" name="Perfect calibration" stroke="var(--chart-axis)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                      {rows.map((r) => (
                        <Line key={r.run_id} type="monotone" dataKey={r.run_id} name={`${r.run_id} · ${shortName(r)}`} stroke={colorFor(r.run_id)} strokeWidth={2} dot={{ r: 2.5, strokeWidth: 0, fill: colorFor(r.run_id) }} connectNulls isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartBox>
              </div>
            </div>
            <LegendChips className="mt-3" items={[{ label: "Perfect calibration (diagonal)", color: "var(--chart-axis)" }, ...rows.map((r) => ({ label: `${r.run_id} · ${shortName(r)}`, color: colorFor(r.run_id) }))]} />
            {rocSeries.every((s) => s.fpr.length === 0) && <p className="mt-2 text-xs text-warn">No ROC data is available for {labelName(curveLabel)} on the {comparison.split} split.</p>}
          </Panel>

          {/* Seed aggregates & paired tests */}
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Repeated-seed aggregates" subtitle="Runs with the same model configuration (model ID, pooling, fusion, planes) are grouped; mean ± sample standard deviation across seeds." padded={false}>
              {comparison.seed_aggregates.length === 0 ? (
                <div className="p-4"><EmptyState title="No seed aggregates" description="No completed runs are available for grouping." /></div>
              ) : (
                <TableWrap className="rounded-none border-0">
                  <Thead>
                    <tr>
                      <Th sticky>Model configuration</Th>
                      <Th align="right">Runs</Th>
                      <Th align="right">Seeds</Th>
                      <Th align="right">Macro AUROC</Th>
                      {LABELS.map((l) => (
                        <Th key={l} align="right">
                          {labelName(l)}
                        </Th>
                      ))}
                    </tr>
                  </Thead>
                  <tbody>
                    {comparison.seed_aggregates.map((g) => (
                      <Tr key={g.group}>
                        <Td sticky className="bg-surface">
                          <div className="font-mono text-[11.5px] font-semibold text-ink">{g.model_id}</div>
                          <div className="mt-0.5 text-[11px] text-muted">
                            {g.aggregation} pooling · {g.fusion} fusion · {(g.planes ?? []).map(planeName).join(" + ")}
                          </div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-faint">{g.runs.join(", ")}</div>
                        </Td>
                        <Td align="right">{g.n_runs}</Td>
                        <Td align="right" className="font-mono text-xs">
                          {g.seeds.join(", ")}
                        </Td>
                        <Td align="right">
                          <span className="font-semibold text-ink">{fmtNum(g.macro_auroc_mean)}</span>
                          {g.macro_auroc_std !== null ? <span className="text-[11px] text-muted"> ± {fmtNum(g.macro_auroc_std)}</span> : <div className="text-[10.5px] text-muted">single run</div>}
                          {g.macro_auroc_min !== null && g.macro_auroc_max !== null && g.n_runs > 1 && (
                            <div className="text-[10.5px] text-muted">range {fmtNum(g.macro_auroc_min, 2)}–{fmtNum(g.macro_auroc_max, 2)}</div>
                          )}
                        </Td>
                        {LABELS.map((l) => (
                          <Td key={l} align="right">
                            {fmtNum(g.per_label_auroc_mean?.[l])}
                            {g.per_label_auroc_std?.[l] !== null && g.per_label_auroc_std?.[l] !== undefined && <span className="text-[11px] text-muted"> ± {fmtNum(g.per_label_auroc_std[l])}</span>}
                          </Td>
                        ))}
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
              <p className="px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">Standard deviation uses the sample formula (n − 1) and is only shown for groups with more than one run. With two or three seeds these values are rough indicators of run-to-run variation, not precise variance estimates.</p>
            </Panel>

            <Panel
              title="Paired bootstrap comparisons"
              subtitle="For each pair on identical exams: AUROC difference (A − B), percentile confidence interval and an approximate two-sided paired bootstrap p-value. Exploratory only; no multiplicity correction."
              actions={<SegmentedTabs ariaLabel="Paired test label" size="sm" value={pairLabel} onChange={setPairLabel} tabs={LABELS.map((l) => ({ id: l, label: labelName(l) }))} />}
              padded={false}
            >
              {(pairwiseByLabel[pairLabel] ?? []).length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<Info size={22} aria-hidden />}
                    title={`No paired tests for ${labelName(pairLabel)}`}
                    description={
                      comparison.aligned
                        ? "Paired tests are computed when at most 8 experiments are selected and all runs share identical evaluation exams. Fewer than two runs are selected, or the server returned no test for this label."
                        : "Paired tests are only computed for aligned experiments (identical exam set and dataset version). Resolve the alignment warnings above or compare runs from the same suite."
                    }
                  />
                </div>
              ) : (
                <TableWrap className="rounded-none border-0">
                  <Thead>
                    <tr>
                      <Th sticky>Comparison (A − B)</Th>
                      <Th align="right">AUROC A</Th>
                      <Th align="right">AUROC B</Th>
                      <Th align="right">Difference</Th>
                      <Th align="right">{Math.round((comparison.bootstrap?.level ?? 0.95) * 100)}% CI</Th>
                      <Th align="right">p (approx.)</Th>
                      <Th align="right">n exams</Th>
                    </tr>
                  </Thead>
                  <tbody>
                    {(pairwiseByLabel[pairLabel] ?? []).map((p, i) => {
                      const ci = p.ci;
                      const excludesZero = ci ? ci[0] > 0 || ci[1] < 0 : false;
                      return (
                        <Tr key={`${p.a}-${p.b}-${i}`}>
                          <Td sticky className="bg-surface">
                            <div className="text-[11.5px] font-medium text-ink">
                              <span className="font-mono text-accent">{p.a}</span> − <span className="font-mono text-accent">{p.b}</span>
                            </div>
                            <div className="text-[10.5px] text-muted">
                              {truncate(nameFor(p.a), 34)} vs {truncate(nameFor(p.b), 34)}
                            </div>
                          </Td>
                          <Td align="right">{fmtNum(p.auroc_a)}</Td>
                          <Td align="right">{fmtNum(p.auroc_b)}</Td>
                          <Td align="right" className="font-semibold">
                            {fmtSigned(p.diff)}
                          </Td>
                          <Td align="right">{fmtCi(ci)}</Td>
                          <Td align="right">
                            {p.p_value === null || p.p_value === undefined ? "—" : <span className={excludesZero ? "font-semibold text-ink" : ""}>{p.p_value.toFixed(3)}</span>}
                          </Td>
                          <Td align="right">{p.n_common_exams ?? "—"}</Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
              )}
              <p className="px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">
                {comparison.pairwise_note ?? "Paired exam-level bootstrap differences are exploratory."} p-values are approximate (2 × the smaller bootstrap tail probability) and are not adjusted for multiple comparisons; a CI that includes 0 means the data are compatible with no difference.
              </p>
            </Panel>
          </div>

          {/* Explainability comparison (hidden in the static educational edition) */}
          {!staticMode && (
          <Panel
            title="Explainability comparison"
            subtitle="Grad-CAM overlay figures for the same output label and anatomical plane across selected models. Maps show model sensitivity for one output; they do not establish anatomical injury location or prove tissue abnormality detection."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedTabs ariaLabel="Explanation label" size="sm" value={exLabel} onChange={setExLabel} tabs={LABELS.map((l) => ({ id: l, label: labelName(l) }))} />
                <SegmentedTabs ariaLabel="Explanation plane" size="sm" value={exPlane} onChange={setExPlane} tabs={["sagittal", "coronal", "axial"].map((p) => ({ id: p, label: planeName(p) }))} />
              </div>
            }
          >
            {explainModels.length === 0 ? (
              <EmptyState title="None of the selected experiments has an explanation gallery" description="Explanation maps are stored for runs with explainability enabled." />
            ) : (
              <>
                {explainModels.length === 1 && (
                  <Callout tone="info" className="mb-3">
                    Only one selected experiment has an explanation gallery. Select a second experiment with stored explanations to compare maps side by side.
                  </Callout>
                )}
                {explainGalleries.loading && <LoadingBlock rows={3} label="Loading explanation galleries" />}
                {!explainGalleries.loading && explainGalleries.error && <ErrorPanel error={explainGalleries.error} onRetry={explainGalleries.reload} title="Explanation galleries could not be loaded" />}
                {!explainGalleries.loading && !explainGalleries.error && explainComparison.note && (
                  <p className="mb-3 inline-flex items-start gap-2 rounded-lg border border-line bg-surface2 px-3 py-2 text-[12px] leading-relaxed text-muted">
                    <Columns3 size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden /> {explainComparison.note}
                  </p>
                )}
                {!explainGalleries.loading && !explainGalleries.error && (
                <div className={`grid gap-4 ${explainModels.length >= 2 ? "md:grid-cols-2 xl:grid-cols-3" : "max-w-xl"}`}>
                  {explainModels.map((m, i) => {
                    const entry = explainComparison.entries[i] ?? null;
                    return (
                      <article key={`${m.run_id}-${i}`} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface2">
                        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.color }} aria-hidden />
                          <span className="font-mono text-[11px] font-semibold text-ink">{m.model_id} {m.version}</span>
                          <span className="ml-auto truncate text-[10.5px] text-muted" title={m.name}>{truncate(m.name, 34)}</span>
                        </div>
                        {entry ? (
                          <>
                            <a
                              href={`/api/models/${encodeURIComponent(m.model_id)}/explanations/${encodeURIComponent(entry.explain_id)}/figure?format=png&version=${encodeURIComponent(m.version ?? "")}`}
                              target="_blank"
                              rel="noreferrer"
                              className="block bg-white"
                              aria-label={`Open explanation figure: ${m.model_id} ${m.version}, exam ${entry.exam_id}, ${labelName(entry.label)}, ${planeName(entry.plane)} plane`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/models/${encodeURIComponent(m.model_id)}/explanations/${encodeURIComponent(entry.explain_id)}/figure?format=png&version=${encodeURIComponent(m.version ?? "")}`}
                                alt={`Grad-CAM explanation for ${m.model_id} ${m.version}: exam ${entry.exam_id}, ${labelName(entry.label)}, ${planeName(entry.plane)} plane, slice ${entry.target_slice + 1} of ${entry.n_slices}, ${entry.outcome}`}
                                loading="lazy"
                                className="h-auto w-full object-contain"
                              />
                            </a>
                            <div className="flex flex-1 flex-col p-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <OutcomeBadge outcome={entry.outcome} long />
                                <Badge tone="neutral">exam {entry.exam_id}</Badge>
                                <Badge tone="neutral">
                                  slice {entry.target_slice + 1}/{entry.n_slices}
                                </Badge>
                              </div>
                              <div className="mt-2 text-xs text-ink">
                                p = <span className="font-mono">{fmtNum(entry.prob, 3)}</span> · threshold {fmtNum(entry.threshold, 3)} · true label {entry.y_true === 1 ? "positive" : "negative"}
                              </div>
                              <div className="mt-1 text-[11px] leading-snug text-muted">
                                {entry.method} · {entry.influence_source === "attention_weight" ? "attention weights" : "Grad-CAM energy"}
                              </div>
                              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                                <Link
                                  href={`/workspace?case=${encodeURIComponent(entry.case_id)}&model=${encodeURIComponent(m.model_id)}&label=${encodeURIComponent(entry.label)}&plane=${encodeURIComponent(entry.plane)}`}
                                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                                >
                                  Open case in workspace <ArrowUpRight size={12} aria-hidden />
                                </Link>
                                <Link href={`/experiments/${m.run_id}`} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                                  Experiment {m.run_id}
                                </Link>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-1 items-center justify-center px-4 py-8 text-center text-xs leading-relaxed text-muted">
                            No stored {labelName(exLabel)} explanation in the {planeName(exPlane)} plane exists for {m.model_id} {m.version}.
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
                )}
              </>
            )}
          </Panel>
          )}

          {selectionCount === 2 && (
            <Panel
              id="disagreement"
              title="Where the models disagree"
              subtitle="A held-out example picked by a fixed, declared rule — not hand-picked. Both models can be wrong. A model score is not a probability of disease."
              actions={<SegmentedTabs ariaLabel="Disagreement label" size="sm" value={disagreeLabel} onChange={(v) => setDisagreeLabel(v)} tabs={LABELS.map((l) => ({ id: l, label: labelName(l) }))} />}
            >
              {disagreeRes.loading && !disagreeRes.data && <LoadingBlock rows={3} label="Looking for a disagreement" />}
              {disagreeRes.error && <ErrorPanel error={disagreeRes.error} onRetry={disagreeRes.reload} title="The disagreement activity could not be loaded" />}
              {disagreeRes.data &&
                (() => {
                  const d = disagreeRes.data;
                  return (
                    <div className="space-y-3">
                      <p className="text-[11.5px] leading-relaxed text-muted">{d.rule}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">{labelName(d.label)}</Badge>
                        <Badge tone="neutral">split {d.split}</Badge>
                        <Badge tone="neutral">{d.n_common_exams} common exams</Badge>
                        <Badge tone={d.n_disagreements > 0 ? "amber" : "teal"}>
                          {d.n_disagreements} disagreement{d.n_disagreements === 1 ? "" : "s"} at thresholds
                        </Badge>
                        {d.synthetic && <SyntheticBadge synthetic />}
                      </div>
                      {!d.found && (
                        <Callout tone="neutral" icon={<Info size={15} aria-hidden />}>
                          <p>
                            {d.note ?? `The two models agree at their validation-tuned thresholds on every common labelled examination for ${labelName(d.label)} on the ${d.split} split.`} Try another label above; this activity reports that honestly instead of inventing an example.
                          </p>
                          {capabilitiesRes.data?.disagreement_example?.available &&
                            capabilitiesRes.data.disagreement_example.url &&
                            !capabilitiesRes.data.disagreement_example.experiment_ids.every((id) => twoIds?.includes(id)) && (
                              <p className="mt-2">
                                <Link
                                  href={capabilitiesRes.data.disagreement_example.url}
                                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                                >
                                  Open a pair that disagrees ({capabilitiesRes.data.disagreement_example.experiment_ids.join(" vs ")})
                                  <ArrowUpRight size={12} aria-hidden />
                                </Link>
                              </p>
                            )}
                        </Callout>
                      )}
                      {d.found && (
                        <>
                          <div className="grid gap-3 md:grid-cols-2">
                            {d.experiments.map((ex, i) => (
                              <div key={ex.id} className="rounded-lg border border-line bg-surface2 p-3">
                                <div className="font-mono text-[11px] font-semibold text-accent">{ex.id}</div>
                                <div className="mt-0.5 text-[12.5px] font-medium leading-snug text-ink">{ex.name ?? ex.model_id}</div>
                                <dl className="mt-2 space-y-1 text-[12px]">
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted">Model score</dt>
                                    <dd className="tnum font-mono font-semibold text-ink">{fmtNum(d.probs?.[i], 3)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted">Threshold</dt>
                                    <dd className="tnum font-mono text-ink">{fmtNum(d.thresholds?.[i], 3)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted">Decision at threshold</dt>
                                    <dd className="font-medium text-ink">{d.predictions?.[i] ? "positive" : "negative"}</dd>
                                  </div>
                                </dl>
                              </div>
                            ))}
                          </div>
                          {!revealed ? (
                            <Button variant="secondary" size="md" onClick={() => setRevealKey(disagreementKey)}>
                              Reveal source label
                            </Button>
                          ) : (
                            <div className="rounded-lg border border-line bg-surface2 p-3.5">
                              <div className="text-[13px] font-semibold text-ink">
                                Source label: {labelName(d.label)} {d.y_true === 1 ? "present" : "absent"}
                                <span className="ml-2 font-normal text-muted">({d.label_source})</span>
                              </div>
                              <ul className="mt-2 space-y-1 text-[12.5px]">
                                {d.experiments.map((ex, i) => {
                                  const ok = d.correct?.[i];
                                  return (
                                    <li key={ex.id} className="flex flex-wrap items-center gap-1.5">
                                      <span className={`font-medium ${ok ? "text-teal" : "text-warn"}`}>
                                        <span aria-hidden>{ok ? "✓" : "✗"}</span> {ok ? "correct" : "incorrect"}
                                      </span>
                                      <span className="font-mono text-[11px] text-muted">{ex.id}</span>
                                      <span className="text-muted">
                                        predicted {d.predictions?.[i] ? "positive" : "negative"} at a model score of {fmtNum(d.probs?.[i], 3)}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{d.teaching_note}</p>
                              {d.workspace_url && (
                                <Link href={d.workspace_url} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                                  Open this case in the workspace <ArrowUpRight size={12} aria-hidden />
                                </Link>
                              )}
                            </div>
                          )}
                          <p className="text-[11px] leading-relaxed text-muted">Model scores are thresholded with each run&apos;s validation-tuned operating point. {d.disclaimer}</p>
                        </>
                      )}
                    </div>
                  );
                })()}
            </Panel>
          )}

          <p className="text-[11px] leading-relaxed text-muted">
            Comparison generated {comparison.generated_at ? `at ${comparison.generated_at}` : ""} on split <span className="font-mono">{comparison.split}</span>. Research and educational use only — these are experimental model comparisons, not clinical validation.{" "}
            <StatusBadge status="completed" /> rows only.
          </p>
        </>
      )}
    </div>
  );
}
