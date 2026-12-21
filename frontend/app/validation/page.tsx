"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2, ChevronRight, ListChecks, ScanSearch, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { OutcomeBadge, SplitBadge, StatusBadge } from "@/components/ui/DomainBadges";
import { Field, SelectInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TableEmpty, TableWrap, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi, usePageView } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import type { ErrorsResponse, ErrorCase, TripodItem, ValidationSummaryResponse } from "@/lib/api";
import { fmtDateTime, fmtNum } from "@/lib/format";
import { LABELS, labelName } from "@/lib/labels";

function TripodBadge({ status }: { status: string }) {
  const map: Record<string, { tone: "green" | "amber" | "red" | "neutral"; label: string }> = {
    addressed: { tone: "green", label: "Addressed" },
    partial: { tone: "amber", label: "Partial" },
    missing: { tone: "red", label: "Missing" },
    not_applicable: { tone: "neutral", label: "Not applicable" },
  };
  const cfg = map[status] ?? { tone: "neutral" as const, label: status };
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

function CaseList({ title, items, emptyText }: { title: string; items: ErrorCase[]; emptyText: string }) {
  return (
    <div>
      <h4 className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink">
        {title}
        <span className="tnum rounded-full bg-surface3 px-1.5 text-[10px] font-medium text-muted">{items.length}</span>
      </h4>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong bg-surface2 px-3 py-3 text-xs text-muted">{emptyText}</p>
      ) : (
        <TableWrap maxHeight={260}>
          <Thead>
            <tr>
              <Th>Case</Th>
              <Th>Ground truth</Th>
              <Th align="right">Score</Th>
              <Th align="right">Margin</Th>
              <Th>Workspace</Th>
            </tr>
          </Thead>
          <tbody>
            {items.map((c) => (
              <Tr key={c.case_id}>
                <Td className="font-mono text-[11.5px]">{c.exam_id}</Td>
                <Td>{c.y_true === 1 ? "Positive" : "Negative"}</Td>
                <Td align="right" className="font-mono">
                  {fmtNum(c.prob, 4)}
                </Td>
                <Td align="right" className="font-mono">
                  {fmtNum(c.margin, 3)}
                </Td>
                <Td>
                  <Link
                    href={`/workspace?case=${encodeURIComponent(c.case_id)}`}
                    onClick={() => track("demo_interaction", "validation", { action: "open_error_case" })}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                  >
                    Open in workspace <ArrowUpRight size={12} aria-hidden />
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}

function ErrorAnalysisDashboard({ summary, initialExp }: { summary: ValidationSummaryResponse; initialExp: string | null }) {
  const experiments = summary.error_analysis?.experiments ?? [];
  const [expId, setExpId] = useState("");
  const [split, setSplit] = useState("");
  const [labelTab, setLabelTab] = useState("abnormal");
  const appliedInitial = useRef(false);

  useEffect(() => {
    if (experiments.length === 0) return;
    if (expId && experiments.some((e) => e.experiment_id === expId)) return;
    const wanted = !appliedInitial.current && initialExp && experiments.some((e) => e.experiment_id === initialExp) ? initialExp : null;
    appliedInitial.current = true;
    setExpId(wanted ?? experiments[0].experiment_id);
  }, [experiments, expId, initialExp]);

  const errorsRes = useApi<ErrorsResponse>(expId ? `/api/experiments/${encodeURIComponent(expId)}/errors${split ? `?split=${encodeURIComponent(split)}` : ""}` : null);
  const data = errorsRes.data;

  useEffect(() => {
    if (data?.split && data.split !== split) setSplit(data.split);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.split]);

  useEffect(() => {
    if (!expId) return;
    const t = setTimeout(() => track("demo_interaction", "validation", { action: "error_analysis_view" }), 800);
    return () => clearTimeout(t);
  }, [expId, split]);

  const activeLabel = data?.labels?.includes(labelTab) ? labelTab : data?.labels?.[0] ?? "abnormal";
  const block = data?.per_label?.[activeLabel];

  if (experiments.length === 0) {
    return <EmptyState icon={<ScanSearch size={22} aria-hidden />} title="No completed experiments yet" description="Error analysis becomes available when an experiment has stored per-exam predictions." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Experiment" htmlFor="ea-exp" className="min-w-[260px] flex-1">
          <SelectInput id="ea-exp" value={expId} onChange={(e) => { setExpId(e.target.value); setSplit(""); }}>
            {experiments.map((e) => (
              <option key={e.experiment_id} value={e.experiment_id}>
                {e.experiment_id} — {e.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Evaluation split" htmlFor="ea-split" className="w-40">
          <SelectInput id="ea-split" value={split} onChange={(e) => setSplit(e.target.value)}>
            {(data?.available_splits ?? ["val", "test"]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectInput>
        </Field>
        {data && (
          <div className="flex flex-wrap items-center gap-2 pb-1.5">
            <SplitBadge split={data.split} />
            <Badge tone="neutral">{data.n_exams} exams</Badge>
            <Badge tone={data.synthetic ? "amber" : "teal"}>{data.synthetic ? "Synthetic fixture" : "Real research data"}</Badge>
            <Link href={`/experiments/${data.experiment_id}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Open experiment <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
        )}
      </div>

      {errorsRes.loading && !data && <LoadingBlock rows={4} label="Loading error analysis" />}
      {errorsRes.error && (
        <ErrorPanel
          error={errorsRes.error}
          onRetry={errorsRes.reload}
          title={
            errorsRes.error.code === "conflict"
              ? "This experiment is not completed yet"
              : errorsRes.error.code === "not_found"
                ? "No stored predictions exist for this split"
                : "Error analysis could not be loaded"
          }
        />
      )}
      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs ariaLabel="Select label for error analysis" value={activeLabel} onChange={setLabelTab} tabs={(data.labels ?? LABELS).map((l) => ({ id: l, label: labelName(l) }))} />
            {block && <span className="text-xs text-muted">Threshold {fmtNum(block.threshold, 3)} (validation-tuned, Youden&apos;s J) · <span className="font-mono">p ≥ threshold → predicted positive</span></span>}
          </div>

          {block && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["True positives", block.counts.TP, "green"],
                    ["True negatives", block.counts.TN, "neutral"],
                    ["False positives", block.counts.FP, "amber"],
                    ["False negatives", block.counts.FN, "red"],
                  ] as Array<[string, number, "green" | "neutral" | "amber" | "red"]>
                ).map(([lab, val, tone]) => (
                  <div key={lab} className="rounded-xl border border-line bg-surface px-4 py-3 card-shadow">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">{lab}</span>
                      <OutcomeBadge outcome={lab === "True positives" ? "TP" : lab === "True negatives" ? "TN" : lab === "False positives" ? "FP" : "FN"} />
                    </div>
                    <div className="tnum mt-1 text-2xl font-semibold text-ink">{val}</div>
                  </div>
                ))}
              </div>

              <Panel title={`Scores close to the threshold — ${labelName(activeLabel)}`} subtitle="Examinations with |probability − threshold| ≤ 0.10, closest first. Small score changes around the threshold would flip these research classifications." padded={false}>
                {block.close_to_threshold.length === 0 ? (
                  <p className="px-4 py-4 text-[13px] text-muted">No examination lies within 0.10 of the threshold in this split.</p>
                ) : (
                  <TableWrap className="rounded-none border-0" maxHeight={280}>
                    <Thead>
                      <tr>
                        <Th>Case</Th>
                        <Th>Ground truth</Th>
                        <Th align="right">Score</Th>
                        <Th align="right">Threshold</Th>
                        <Th align="right">Margin</Th>
                        <Th>Outcome</Th>
                        <Th>Workspace</Th>
                      </tr>
                    </Thead>
                    <tbody>
                      {block.close_to_threshold.map((c) => (
                        <Tr key={c.case_id}>
                          <Td className="font-mono text-[11.5px]">{c.exam_id}</Td>
                          <Td>{c.y_true === 1 ? "Positive" : "Negative"}</Td>
                          <Td align="right" className="font-mono">{fmtNum(c.prob, 4)}</Td>
                          <Td align="right" className="font-mono">{fmtNum(c.threshold, 4)}</Td>
                          <Td align="right" className="font-mono">{fmtNum(c.margin, 4)}</Td>
                          <Td>{c.outcome ? <OutcomeBadge outcome={c.outcome} long /> : "—"}</Td>
                          <Td>
                            <Link
                              href={`/workspace?case=${encodeURIComponent(c.case_id)}`}
                              onClick={() => track("demo_interaction", "validation", { action: "open_threshold_case" })}
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                            >
                              Inspect <ArrowUpRight size={12} aria-hidden />
                            </Link>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </Panel>

              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="False positives" subtitle="Negative examinations classified positive (most confident errors first; up to 20 shown)." className="min-w-0">
                  <CaseList title="False-positive cases" items={block.false_positives} emptyText="No false positives for this label in this split." />
                </Panel>
                <Panel title="False negatives" subtitle="Positive examinations classified negative (most confident errors first; up to 20 shown)." className="min-w-0">
                  <CaseList title="False-negative cases" items={block.false_negatives} emptyText="No false negatives for this label in this split." />
                </Panel>
                <Panel title="True positives" subtitle="Positive examinations classified positive (highest scores first)." className="min-w-0">
                  <CaseList title="True-positive cases" items={block.true_positives} emptyText="No true positives for this label in this split." />
                </Panel>
                <Panel title="True negatives" subtitle="Negative examinations classified negative (lowest scores first)." className="min-w-0">
                  <CaseList title="True-negative cases" items={block.true_negatives} emptyText="No true negatives for this label in this split." />
                </Panel>
              </div>

              <Callout tone="neutral" title="How to read this dashboard">
                <ul className="list-disc space-y-1 pl-5">
                  {(data.notes ?? []).map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                  <li>These are research-classification errors of an experimental model, not clinical misdiagnoses. Case-level images open in the Imaging Workspace; cross-model disagreements can be inspected on the Model Comparison page after selecting the relevant runs.</li>
                </ul>
              </Callout>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default function ValidationPage() {
  return (
    <Suspense fallback={<div className="p-2"><LoadingBlock rows={6} label="Loading validation summary" /></div>}>
      <ValidationInner />
    </Suspense>
  );
}

function ValidationInner() {
  usePageView("validation");
  const searchParams = useSearchParams();
  const initialExp = searchParams.get("exp");
  const { data, error, loading, reload } = useApi<ValidationSummaryResponse>("/api/validation/summary");

  const tripodCounts = useMemo(() => {
    const c: Record<string, number> = { addressed: 0, partial: 0, missing: 0, not_applicable: 0 };
    for (const t of data?.tripod_ai ?? []) c[t.status] = (c[t.status] ?? 0) + 1;
    return c;
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Transparency and reliability"
        title="Validation"
        subtitle="Transparent evaluation of model reliability, calibration, robustness and failure modes, organised around TRIPOD+AI reporting principles. Nothing here establishes clinical validity."
      />

      {loading && <LoadingBlock rows={6} label="Loading validation summary" />}
      {!loading && error && <ErrorPanel error={error} onRetry={reload} title="Validation summary could not be loaded" />}

      {!loading && !error && data && (
        <>
          <Callout tone={data.data_status.synthetic_only ? "warn" : data.data_status.has_real_dataset ? "info" : "neutral"} title="Current evidence status" icon={data.data_status.synthetic_only ? <TriangleAlert size={16} aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}>
            <p>{data.data_status.message}</p>
          </Callout>

          {/* Transparency checklist */}
          <Panel
            title="Transparency checklist (TRIPOD+AI informed)"
            subtitle="Each item is marked from the actual state of the platform and stored artifacts. It is an educational mapping, not a formal TRIPOD+AI compliance audit."
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="green">{tripodCounts.addressed ?? 0} addressed</Badge>
                <Badge tone="amber">{tripodCounts.partial ?? 0} partial</Badge>
                <Badge tone="red">{tripodCounts.missing ?? 0} missing</Badge>
                {(tripodCounts.not_applicable ?? 0) > 0 && <Badge tone="neutral">{tripodCounts.not_applicable} n/a</Badge>}
              </div>
            }
            padded={false}
          >
            <TableWrap className="rounded-none border-0">
              <Thead>
                <tr>
                  <Th>ID</Th>
                  <Th>Reporting item</Th>
                  <Th>Status</Th>
                  <Th>Evidence in this platform</Th>
                </tr>
              </Thead>
              <tbody>
                {(data.tripod_ai ?? []).map((t: TripodItem) => (
                  <Tr key={t.id}>
                    <Td className="font-mono text-[11px] text-muted">{t.id}</Td>
                    <Td className="max-w-[360px] font-medium text-ink">{t.item}</Td>
                    <Td>
                      <TripodBadge status={t.status} />
                    </Td>
                    <Td className="max-w-[520px] text-[12.5px] leading-relaxed text-muted">{t.evidence}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </Panel>

          <div className="grid gap-5 xl:grid-cols-3">
            <Panel title="External validation" subtitle="Performance on an independent institution, scanner or dataset." className="xl:col-span-1">
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${data.external_validation.performed ? "bg-success-soft text-success" : "bg-warn-soft text-warn"}`}>
                  {data.external_validation.performed ? <CheckCircle2 size={17} aria-hidden /> : <TriangleAlert size={17} aria-hidden />}
                </span>
                <div>
                  <div className="text-sm font-semibold text-ink">{data.external_validation.performed ? "Performed" : "Not performed"}</div>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{data.external_validation.note}</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">External validation is required before any claim of generalisability. All current numbers come from a single dataset and its stored splits.</p>
                </div>
              </div>
            </Panel>

            <Panel title="Subgroup and fairness assessment" subtitle="Performance variation across demographic or acquisition subgroups." className="xl:col-span-2">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface3 text-muted">
                  <ListChecks size={17} aria-hidden />
                </span>
                <div>
                  <div className="text-sm font-semibold text-ink">{data.subgroups.available ? "Subgroup data available" : "Not assessable with this data"}</div>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{data.subgroups.note}</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">No fairness, equity or demographic-robustness claim is made anywhere on this platform.</p>
                </div>
              </div>
            </Panel>
          </div>

          {/* Calibration summary */}
          <Panel title="Calibration summary" subtitle="Brier score (mean squared error of predicted probabilities; lower is better) and expected calibration error (ECE; lower is better). Calibration slope 1 and intercept 0 indicate perfect calibration; values here are descriptive and unstable with small samples." padded={false}>
            {(data.calibration_summary ?? []).length === 0 ? (
              <div className="p-4"><EmptyState title="No calibration results yet" description="Calibration metrics are computed for every completed experiment." /></div>
            ) : (
              <TableWrap className="rounded-none border-0">
                <Thead>
                  <tr>
                    <Th sticky>Experiment</Th>
                    <Th>Model</Th>
                    <Th>Split</Th>
                    <Th align="right">n exams</Th>
                    <Th align="right">Macro Brier</Th>
                    <Th align="right">Macro ECE</Th>
                    {LABELS.map((l) => (
                      <Th key={l} align="right">
                        {labelName(l)}: Brier / ECE / slope / intercept
                      </Th>
                    ))}
                  </tr>
                </Thead>
                <tbody>
                  {(data.calibration_summary ?? []).map((c) => (
                    <Tr key={`${c.experiment_id}-${c.split}`}>
                      <Td sticky className="bg-surface">
                        <Link href={`/experiments/${c.experiment_id}`} className="font-mono text-[11.5px] font-semibold text-accent hover:underline">
                          {c.experiment_id}
                        </Link>
                        <div className="mt-0.5 max-w-[240px] text-[11.5px] leading-snug text-muted">{c.name}</div>
                        {c.synthetic && <Badge tone="amber" className="mt-1">synthetic fixture</Badge>}
                      </Td>
                      <Td className="font-mono text-[11px]">
                        {c.model_id} {c.version ?? ""}
                      </Td>
                      <Td>
                        <SplitBadge split={c.split} />
                      </Td>
                      <Td align="right">{c.n_eval_exams}</Td>
                      <Td align="right" className="font-semibold">{fmtNum(c.macro_brier)}</Td>
                      <Td align="right" className="font-semibold">{fmtNum(c.macro_ece)}</Td>
                      {LABELS.map((l) => {
                        const e = c.per_label?.[l];
                        return (
                          <Td key={l} align="right" className="font-mono text-[11.5px]">
                            {fmtNum(e?.brier)} / {fmtNum(e?.ece)} / {fmtNum(e?.calibration_slope, 2)} / {fmtNum(e?.calibration_intercept, 2)}
                          </Td>
                        );
                      })}
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
            <p className="px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">Reliability diagrams for every split are available as figures on each experiment page. Calibration slope and intercept come from logistic recalibration on the logit of predicted probabilities.</p>
          </Panel>

          {/* Robustness summary */}
          <Panel title="Robustness checks" subtitle="Evaluation-time corruptions applied without retraining on each experiment's held-out split: Gaussian noise, random slice dropout and removal of one input plane. Probes sensitivity to shift; not external validation." padded={false}>
            {(data.robustness_summary ?? []).length === 0 ? (
              <div className="p-4"><EmptyState title="No robustness results yet" description="Robustness conditions are evaluated for every completed experiment." /></div>
            ) : (
              <TableWrap className="rounded-none border-0">
                <Thead>
                  <tr>
                    <Th sticky>Experiment</Th>
                    <Th>Split</Th>
                    {LABELS.map((l) => (
                      <Th key={l} align="right">
                        {labelName(l)} AUROC
                      </Th>
                    ))}
                    <Th align="right">Macro AUROC</Th>
                  </tr>
                </Thead>
                <tbody>
                  {(data.robustness_summary ?? []).map((r) => (
                    r.conditions.length === 0 ? (
                      <Tr key={r.experiment_id}>
                        <Td sticky className="bg-surface"><Link href={`/experiments/${r.experiment_id}`} className="font-mono text-[11.5px] font-semibold text-accent hover:underline">{r.experiment_id}</Link></Td>
                        <Td><SplitBadge split={r.split} /></Td>
                        <Td colSpan={4} className="text-muted">No robustness conditions stored.</Td>
                      </Tr>
                    ) : (
                      r.conditions.map((c, i) => (
                        <Tr key={`${r.experiment_id}-${c.id}`}>
                          {i === 0 && (
                            <>
                              <Td sticky rowSpan={r.conditions.length} className="bg-surface">
                                <Link href={`/experiments/${r.experiment_id}`} className="font-mono text-[11.5px] font-semibold text-accent hover:underline">
                                  {r.experiment_id}
                                </Link>
                                <div className="mt-0.5 max-w-[220px] text-[11.5px] leading-snug text-muted">{r.name}</div>
                                <div className="mt-0.5 font-mono text-[10.5px] text-faint">{r.model_id}</div>
                              </Td>
                              <Td rowSpan={r.conditions.length}>
                                <SplitBadge split={r.split} />
                              </Td>
                            </>
                          )}
                          <Td colSpan={5} className="p-0">
                            <div className="flex items-center gap-3 px-3 py-2">
                              <span className="w-[230px] shrink-0 text-[12px] font-medium text-ink">{c.label}</span>
                              {LABELS.map((l) => (
                                <span key={l} className="tnum w-16 text-right font-mono text-[12px] text-ink">
                                  {fmtNum(c.per_label?.[l])}
                                </span>
                              ))}
                              <span className="tnum ml-auto w-20 text-right font-mono text-[12px] font-semibold text-ink">{fmtNum(c.macro_auroc)}</span>
                            </div>
                          </Td>
                        </Tr>
                      ))
                    )
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Panel>

          {/* Error analysis dashboard */}
          <Panel
            id="error-analysis"
            title="Error analysis dashboard"
            subtitle="Inspect true positives, true negatives, false positives, false negatives and examinations whose scores lie close to the research classification threshold. Research-classification errors only — not clinical misdiagnoses."
            actions={
              <a href="#error-analysis" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                <ChevronRight size={13} aria-hidden className="rotate-90" /> Jump to dashboard
              </a>
            }
          >
            <ErrorAnalysisDashboard summary={data} initialExp={initialExp} />
          </Panel>

          {/* Limitations overview */}
          <Panel title="Limitations overview" subtitle="Key limitations that apply across the current evidence.">
            {(data.limitations_overview ?? []).length === 0 ? (
              <p className="text-[13px] text-muted">No limitations were listed.</p>
            ) : (
              <ul className="grid gap-2 text-[13px] leading-relaxed text-muted lg:grid-cols-2">
                {(data.limitations_overview ?? []).map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            )}
            {data.generated_at && <p className="mt-3 text-[11px] text-faint">Summary generated {fmtDateTime(data.generated_at)}.</p>}
          </Panel>
        </>
      )}
    </div>
  );
}
