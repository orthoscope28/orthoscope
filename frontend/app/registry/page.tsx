"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { TextInput } from "@/components/ui/Field";
import { useApi, usePageView } from "@/lib/hooks";
import type { ModelsResponse, ModelInfo } from "@/lib/api";
import { fmtDateTime, fmtInt, fmtNum } from "@/lib/format";

function aggGroup(m: ModelInfo): "attention" | "mean" | "other" {
  const a = (m.aggregation ?? "").toLowerCase();
  if (!a) return "other";
  if (a.includes("attention")) return "attention";
  if (a.includes("mean")) return "mean";
  return "other";
}

function aggLabel(value: string | null | undefined): string {
  if (!value) return "Not declared";
  return value.replace(/_/g, " ");
}

function statusLabel(status: string): string {
  return status ? status.replace(/_/g, " ") : "registered";
}

export default function ModelRegistryPage() {
  usePageView("registry");
  const { data, error, loading, reload } = useApi<ModelsResponse>("/api/models");
  const [filter, setFilter] = useState<"all" | "attention" | "mean" | "other">("all");
  const [query, setQuery] = useState("");

  const models = useMemo(() => data?.models ?? [], [data]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (filter !== "all" && aggGroup(m) !== filter) return false;
      if (!q) return true;
      return [m.model_id, m.version, m.name, m.architecture, m.aggregation ?? "", m.run_id].join(" ").toLowerCase().includes(q);
    });
  }, [models, filter, query]);

  const counts = useMemo(() => {
    const c = { all: models.length, attention: 0, mean: 0, other: 0 };
    for (const m of models) c[aggGroup(m)] += 1;
    return c;
  }, [models]);

  const syntheticCount = models.filter((m) => m.dataset?.synthetic).length;
  const compatNote = models.find((m) => m.compatibility_note)?.compatibility_note;

  return (
    <div>
      <PageHeader
        eyebrow="Registered checkpoints"
        title="Model Registry"
        subtitle="Every trained model version registered in this deployment, with its declared task, modality, anatomy, dataset and evaluation summary. Evaluation numbers are stored results, not entered by hand."
      />

      {loading && (
        <div className="space-y-4">
          <div className="h-16 rounded border border-line bg-surface px-4 py-3">
            <LoadingBlock rows={2} />
          </div>
          <div className="h-72 rounded border border-line bg-surface px-4 py-3">
            <LoadingBlock rows={6} />
          </div>
        </div>
      )}
      {!loading && error && <ErrorPanel error={error} onRetry={reload} title="The model registry could not be loaded" />}

      {!loading && !error && (
        <div className="space-y-5">
          <Callout tone="neutral" title="A model only applies to the data it declares">
            <p>
              {compatNote ??
                "Each model declares its task, modality, anatomical region, label schema and supported dataset formats. A knee MRI multi-label model cannot be applied to radiographs, CT or other body regions. The API refuses incompatible model and dataset pairings."}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              All registered models below were trained on the synthetic MRNet-format fixture. Their metrics check the software pipeline only and are not evidence about real knee MRI.
            </p>
          </Callout>

          {/* Summary strip */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-4">
            <div className="bg-surface px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Registered versions</dt>
              <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(models.length)}</dd>
            </div>
            <div className="bg-surface px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Attention aggregation</dt>
              <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.attention)}</dd>
            </div>
            <div className="bg-surface px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Mean-pooling controls</dt>
              <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.mean)}</dd>
            </div>
            <div className="bg-surface px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Trained on synthetic data</dt>
              <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(syntheticCount)}</dd>
              <dd className="mt-1.5 text-[11px] leading-snug text-muted">of {models.length} versions</dd>
            </div>
          </dl>

          <Panel
            title="Registered models"
            subtitle="Sorted by model identifier. Expand a row with the links to open its experiment record or model card."
            padded={false}
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <div className="w-full sm:w-64">
                <label htmlFor="registry-search" className="sr-only">
                  Filter models
                </label>
                <TextInput
                  id="registry-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by model id, architecture, run"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by aggregation">
                {(
                  [
                    ["all", `All ${counts.all}`],
                    ["attention", `Attention ${counts.attention}`],
                    ["mean", `Mean pooling ${counts.mean}`],
                    ["other", `Other ${counts.other}`],
                  ] as Array<[typeof filter, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    aria-pressed={filter === id}
                    className={clsx(
                      "rounded border px-2.5 py-1 text-xs",
                      filter === id ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {models.length === 0 ? (
              <div className="px-4 py-4">
                <EmptyState
                  title="No models are registered"
                  description="Train a model (python -m research.train --config configs/runs/baseline.yaml) or run the suite. Registered checkpoints and their model cards appear here."
                />
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-6 text-[13px] text-muted">
                No model matches the current filter.{" "}
                <button type="button" className="text-accent underline" onClick={() => { setQuery(""); setFilter("all"); }}>
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left text-[13px]">
                  <thead className="bg-surface2 text-[11px] uppercase tracking-wide text-faint">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold">Model</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Architecture</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Aggregation</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Declared task / modality / anatomy</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Training data</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">Macro AUROC</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Trained</th>
                      <th scope="col" className="px-4 py-2 font-semibold">Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((m) => {
                      const ms = m.metrics_summary;
                      const cardHref = `/api/models/${encodeURIComponent(m.model_id)}/card?version=${encodeURIComponent(m.version)}`;
                      return (
                        <tr key={`${m.model_id}-${m.version}-${m.run_id}`} className="border-t border-line align-top">
                          <td className="px-4 py-3">
                            <div className="font-mono text-[12px] font-semibold text-ink">{m.model_id}</div>
                            <div className="mt-0.5 text-xs text-muted">
                              <span className="font-mono">{m.version}</span>
                              {m.name ? ` · ${m.name}` : ""}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={clsx(
                                  "rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide",
                                  m.restricted ? "border-line text-muted" : "border-teal/40 text-teal",
                                )}
                                title={m.restricted ? "Restricted dataset: served only to authorized research access" : "Public demonstration model"}
                              >
                                {m.restricted ? "restricted" : "public demo"}
                              </span>
                              <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">{statusLabel(m.status)}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="text-ink">{m.architecture.replace(/_/g, " ")}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-faint">
                              {m.params !== null && m.params !== undefined ? `${fmtInt(m.params)} params · ` : ""}
                              {m.input_size ? `${m.input_size}×${m.input_size} input` : "input size not declared"}
                              {m.planes?.length ? ` · ${m.planes.join("/")}` : ""}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="text-ink">{aggLabel(m.aggregation)}</div>
                            {m.fusion && <div className="mt-0.5 font-mono text-[11px] text-faint">fusion: {aggLabel(m.fusion)}</div>}
                          </td>
                          <td className="px-3 py-3">
                            {m.task_type ? (
                              <>
                                <div className="text-ink">{m.task_type.replace(/_/g, " ")}</div>
                                <div className="mt-0.5 text-[11px] text-muted">
                                  {m.modality ?? "modality not declared"} · {m.anatomy_region ?? "anatomy not declared"}
                                </div>
                                {m.compatible_dataset_formats?.length ? (
                                  <div className="mt-0.5 font-mono text-[11px] text-faint">formats: {m.compatible_dataset_formats.join(", ")}</div>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-muted">Not declared by this server</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="text-ink">{m.dataset?.name ?? m.dataset?.id ?? "Unknown"}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-faint">
                              {m.dataset?.id ?? "—"} {m.dataset?.version ? `v${m.dataset.version}` : ""}
                              {m.seed !== undefined && m.seed !== null ? ` · seed ${m.seed}` : ""}
                            </div>
                            {m.dataset?.synthetic ? (
                              <div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-warn">synthetic fixture — software check only</div>
                            ) : (
                              <div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-muted">restricted research data</div>
                            )}
                          </td>
                          <td className="tnum px-3 py-3 text-right font-mono text-xs text-ink">
                            {ms && ms.macro?.auroc !== null && ms.macro?.auroc !== undefined ? (
                              <>
                                <div>{fmtNum(ms.macro.auroc)}</div>
                                <div className="mt-0.5 font-sans text-[11px] text-muted">
                                  {ms.primary_split} · n = {ms.n_eval_exams}
                                </div>
                              </>
                            ) : (
                              <span className="font-sans text-muted">Not available</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs text-muted">
                            {m.trained_at ? fmtDateTime(m.trained_at) : "—"}
                            {m.version_history && m.version_history.length > 1 && (
                              <div className="mt-0.5 font-mono text-[11px] text-faint">{m.version_history.length} versions</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1 text-xs">
                              <Link
                                href={`/experiments/${encodeURIComponent(m.run_id)}`}
                                className="text-accent hover:underline"
                                onClick={() => void import("@/lib/analytics").then((t) => t.track("model_view", "registry", { model_id: m.model_id, version: m.version }))}
                              >
                                Experiment {m.run_id}
                              </Link>
                              <a href={cardHref} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                                Model card (JSON)
                              </a>
                              {m.has_explanations && <span className="text-[11px] text-muted">Explanations available</span>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="What compatibility means here">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2 text-[13px] leading-relaxed text-ink">
                <p>
                  Each model belongs to a model family with a fixed declaration: task type, imaging modality, anatomical region, label schema and supported dataset formats. The registry shows that declaration next to each version.
                </p>
                <p className="text-muted">
                  The list below is the only family implemented today. Other modalities and anatomy appear on the <Link href="/anatomy" className="text-accent hover:underline">Anatomy Explorer</Link> as coverage status, not as models.
                </p>
              </div>
              <dl className="space-y-2 text-[13px]">
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Task</dt>
                  <dd className="text-ink">Multilabel classification (abnormal, ACL tear, meniscal tear)</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Modality</dt>
                  <dd className="text-ink">MRI</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Anatomy</dt>
                  <dd className="text-ink">Knee joint (with ACL and menisci as structures of interest)</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Data</dt>
                  <dd className="text-ink">MRNet-format knee MRI datasets only: synthetic fixture, or an authorized local copy of Stanford MRNet</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Refused</dt>
                  <dd className="text-ink">Radiographs (for example MURA hand X-rays), CT (for example VerSe spine), other label schemas, other body regions</dd>
                </div>
              </dl>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
              No model in this deployment has been externally validated. Do not use these outputs for diagnosis, treatment or patient care.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
