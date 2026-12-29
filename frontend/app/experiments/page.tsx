"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, FlaskConical, KeyRound, Send } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { Field, SelectInput, TextArea, TextInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { TableEmpty, TableWrap, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi, usePageView } from "@/lib/hooks";
import { ApiError, apiFetch, authHeaders, getResearchToken, setResearchToken } from "@/lib/api";
import type { CreateExperimentResponse, ExperimentSummary, PresetsResponse } from "@/lib/api";
import { fmtDateTime, fmtDuration, fmtInt, fmtNum, truncate } from "@/lib/format";
import { planeName } from "@/lib/labels";

function ExperimentRequestPanel({ onQueued }: { onQueued: () => void }) {
  const presetsRes = useApi<PresetsResponse>("/api/experiments/presets");
  const presets = presetsRes.data?.presets ?? [];
  const [presetId, setPresetId] = useState("");
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [seed, setSeed] = useState("42");
  const [token, setToken] = useState(() => getResearchToken() ?? "");
  const [tokenSaved, setTokenSaved] = useState(Boolean(getResearchToken()));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CreateExperimentResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const selectedPreset = presets.find((p) => p.id === presetId) ?? presets[0] ?? null;
  const activePresetId = presetId || selectedPreset?.id || "";

  const saveToken = () => {
    setResearchToken(token.trim() || null);
    setTokenSaved(Boolean(token.trim()));
    setError(null);
  };
  const clearToken = () => {
    setToken("");
    setResearchToken(null);
    setTokenSaved(false);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePresetId) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const parsedSeed = Number(seed);
    const body: Record<string, unknown> = { preset_id: activePresetId };
    if (name.trim()) body.name = name.trim();
    if (question.trim()) body.research_question = question.trim();
    if (Number.isFinite(parsedSeed) && seed.trim() !== "") body.seed = Math.trunc(parsedSeed);
    try {
      const res = await apiFetch<CreateExperimentResponse>("/api/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      setResult(res);
      setName("");
      setQuestion("");
      onQueued();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "unknown_error", err instanceof Error ? err.message : "Unexpected error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Request a research experiment"
      subtitle="Queue a pre-approved experiment preset for the authorized research environment. Training never runs inside the web server, and arbitrary code or configs cannot be submitted."
      actions={<Badge tone="violet">Research access required</Badge>}
    >
      {presetsRes.loading && <LoadingBlock rows={3} label="Loading presets" />}
      {!presetsRes.loading && presetsRes.error && <ErrorPanel error={presetsRes.error} onRetry={presetsRes.reload} title="Experiment presets could not be loaded" />}
      {!presetsRes.loading && !presetsRes.error && presets.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <form onSubmit={submit} className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Experiment preset" htmlFor="req-preset">
                <SelectInput id="req-preset" value={activePresetId} onChange={(e) => setPresetId(e.target.value)}>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Random seed" htmlFor="req-seed" hint="Integer 0 – 2147483647. Same seed + config ⇒ same run.">
                <TextInput id="req-seed" type="number" min={0} max={2147483647} step={1} value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" />
              </Field>
            </div>
            <Field label="Run name (optional)" htmlFor="req-name" hint="Up to 120 characters. Defaults to the preset title.">
              <TextInput id="req-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Attention-ResNet seed replicate 7" />
            </Field>
            <Field label="Research question (optional)" htmlFor="req-question" hint="Up to 500 characters. Stored with the experiment record and model card.">
              <TextArea id="req-question" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} placeholder="What question should this run help answer?" className="min-h-[72px]" />
            </Field>

            <div className="rounded-lg border border-line bg-surface2 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <KeyRound size={13} aria-hidden /> Research token (optional, kept only in this browser tab)
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <div className="min-w-[180px] flex-1">
                  <label htmlFor="req-token" className="sr-only">
                    Research token (X-Research-Token)
                  </label>
                  <TextInput id="req-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="X-Research-Token value" autoComplete="off" />
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={saveToken}>
                  {tokenSaved ? "Update token" : "Use token"}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={clearToken} disabled={!tokenSaved && !token}>
                  Clear
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                {tokenSaved ? "A research token is active for this tab. It is sent as the X-Research-Token header on API requests." : "No research token is set. Queuing works without a token only in the authorized local research environment (ORTHOSCOPE_MODE=research)."}
              </p>
            </div>

            {error && (
              <div className="space-y-2">
                {error.status === 403 || error.code === "research_access_required" ? (
                  <Callout tone="warn" title="Queuing requires the authorized research environment">
                    <p>
                      The public demonstration is read-only: creating experiments needs the local research environment (ORTHOSCOPE_MODE=research on localhost) or a valid research token. You can still browse all completed experiments, metrics, figures, exports and model cards.
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-muted">HTTP 403 · {error.code}</p>
                  </Callout>
                ) : (
                  <Callout tone="danger" title="The experiment could not be queued">
                    <p>{error.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted">HTTP {error.status} · {error.code}</p>
                  </Callout>
                )}
              </div>
            )}
            {result && (
              <Callout tone="success" title={`Queued as ${result.experiment.id}`}>
                <p>{result.note}</p>
                <div className="mt-2">
                  <div className="mb-1 text-[11px] font-semibold text-muted">Run this in the authorized research environment:</div>
                  <code className="block overflow-x-auto rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[12px] text-ink">{result.execute_command}</code>
                </div>
                <div className="mt-2">
                  <Link href={`/experiments/${result.experiment.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                    Open queued experiment <ArrowUpRight size={13} aria-hidden />
                  </Link>
                </div>
              </Callout>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={busy || !activePresetId}>
                <Send size={14} aria-hidden /> {busy ? "Queuing…" : "Queue experiment"}
              </Button>
              <span className="text-[11px] leading-snug text-muted">The record is created with status “queued”. Nothing is trained by this request.</span>
            </div>
          </form>

          <aside className="rounded-lg border border-line bg-surface2 p-3.5 text-xs leading-relaxed">
            {selectedPreset ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-faint">Selected preset</div>
                <div className="mt-1 text-[13px] font-semibold text-ink">{selectedPreset.title}</div>
                <p className="mt-1.5 text-muted">{selectedPreset.description}</p>
                <dl className="mt-3 space-y-1.5">
                  <div>
                    <dt className="text-faint">Research question</dt>
                    <dd className="text-muted">{selectedPreset.research_question}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-faint">Config file</dt>
                    <dd className="font-mono text-[11px] text-ink">{selectedPreset.config}</dd>
                  </div>
                  {typeof selectedPreset.estimated_minutes === "number" && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-faint">Estimated runtime (CPU)</dt>
                      <dd className="text-ink">≈ {selectedPreset.estimated_minutes} min</dd>
                    </div>
                  )}
                </dl>
                <p className="mt-3 border-t border-line pt-2.5 text-[11px] text-muted">{presetsRes.data?.note}</p>
              </>
            ) : (
              <p className="text-muted">No presets are available.</p>
            )}
          </aside>
        </div>
      )}
    </Panel>
  );
}

export default function ExperimentsPage() {
  usePageView("experiments");
  const { data, error, loading, reload } = useApi<{ experiments: ExperimentSummary[] }>("/api/experiments?limit=200");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");

  const all = useMemo(() => data?.experiments ?? [], [data]);
  const tags = useMemo(() => Array.from(new Set(all.flatMap((e) => e.tags ?? []))).sort(), [all]);
  const filtered = useMemo(
    () =>
      all.filter((e) => {
        if (statusFilter !== "all" && e.status !== statusFilter) return false;
        if (tagFilter !== "all" && !(e.tags ?? []).includes(tagFilter)) return false;
        if (kindFilter === "synthetic" && !e.dataset?.synthetic) return false;
        if (kindFilter === "real" && e.dataset?.synthetic) return false;
        return true;
      }),
    [all, statusFilter, tagFilter, kindFilter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length, completed: 0, running: 0, queued: 0, failed: 0 };
    for (const e of all) c[e.status] = (c[e.status] ?? 0) + 1;
    return c;
  }, [all]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Experiment registry"
        title="Experiments"
        subtitle="Every training run is saved with a unique ID, its full configuration, measured evaluation results, limitations and exported artifacts. Nothing on this page is simulated."
        actions={
          <Link href="/research/model-comparison">
            <Button variant="secondary" size="md">
              Compare completed runs
            </Button>
          </Link>
        }
      />

      <Panel
        title="Registered experiments"
        subtitle="Newest first. Select an experiment to inspect per-label metrics, curves, figures, explanations, error analysis and exports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="exp-status" className="sr-only">
              Filter by status
            </label>
            <SelectInput id="exp-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 w-[160px] max-w-full text-xs">
              <option value="all">All statuses ({counts.all})</option>
              <option value="completed">Completed ({counts.completed ?? 0})</option>
              <option value="running">Running ({counts.running ?? 0})</option>
              <option value="queued">Queued ({counts.queued ?? 0})</option>
              <option value="failed">Failed ({counts.failed ?? 0})</option>
            </SelectInput>
            <label htmlFor="exp-tag" className="sr-only">
              Filter by tag
            </label>
            <SelectInput id="exp-tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="h-8 w-[160px] max-w-full text-xs">
              <option value="all">All tags</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectInput>
            <label htmlFor="exp-kind" className="sr-only">
              Filter by data type
            </label>
            <SelectInput id="exp-kind" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className="h-8 w-[160px] max-w-full text-xs">
              <option value="all">Synthetic and real</option>
              <option value="synthetic">Synthetic fixture runs</option>
              <option value="real">Real-data runs</option>
            </SelectInput>
            <Button size="sm" variant="secondary" onClick={reload}>
              Refresh
            </Button>
          </div>
        }
        padded={false}
      >
        {loading && (
          <div className="p-4">
            <LoadingBlock rows={5} label="Loading experiments" />
          </div>
        )}
        {!loading && error && (
          <div className="p-4">
            <ErrorPanel error={error} onRetry={reload} title="Experiments could not be loaded" />
          </div>
        )}
        {!loading && !error && all.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={<FlaskConical size={22} aria-hidden />}
              title="No experiments have been recorded yet"
              description={
                <>
                  Train the first model with <code className="rounded bg-surface3 px-1 font-mono text-[12px]">python -m research.train --config configs/runs/baseline.yaml</code>. The experiment record, metrics, figures, explanations and exports appear here automatically.
                </>
              }
            />
          </div>
        )}
        {!loading && !error && all.length > 0 && (
          <TableWrap className="rounded-none border-0">
            <Thead>
              <tr>
                <Th sticky>Experiment</Th>
                <Th>Model</Th>
                <Th>Architecture / design</Th>
                <Th>Primary split</Th>
                <Th align="right">Macro AUROC</Th>
                <Th align="right">Exams</Th>
                <Th align="right">Seed</Th>
                <Th align="right">Train time</Th>
                <Th>Completed</Th>
                <Th>Status</Th>
              </tr>
            </Thead>
            <tbody>
              {filtered.length === 0 && <TableEmpty colSpan={10}>No experiments match the current filters.</TableEmpty>}
              {filtered.map((e) => {
                const m = e.summary?.macro;
                return (
                  <Tr key={e.id}>
                    <Td sticky className="max-w-[320px]">
                      <Link href={`/experiments/${e.id}`} className="group block">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-accent">{e.id}</span>
                          {e.dataset?.synthetic ? <SyntheticBadge synthetic /> : <Badge tone="teal">Real data</Badge>}
                        </div>
                        <div className="mt-0.5 text-[13px] font-semibold leading-snug text-ink group-hover:text-accent">{e.name}</div>
                        {e.research_question && <div className="mt-0.5 text-[11px] leading-snug text-muted">{truncate(e.research_question, 110)}</div>}
                      </Link>
                    </Td>
                    <Td>
                      <div className="font-mono text-xs text-ink">{e.model?.id}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{e.model?.version ?? "—"}</div>
                    </Td>
                    <Td>
                      <div className="text-xs text-ink">{e.model?.architecture}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {e.model?.aggregation && <Badge tone="neutral">{e.model.aggregation} pooling</Badge>}
                        {e.model?.fusion && <Badge tone="neutral">{e.model.fusion} fusion</Badge>}
                      </div>
                      <div className="mt-1 text-[11px] text-muted">{(e.model?.planes ?? []).map(planeName).join(" + ") || "—"}</div>
                    </Td>
                    <Td>
                      {e.summary?.primary_split ? <Badge tone="neutral" className="font-mono">{e.summary.primary_split}</Badge> : <span className="text-muted">—</span>}
                    </Td>
                    <Td align="right">
                      {m?.auroc !== undefined && m?.auroc !== null ? (
                        <div>
                          <div className="font-mono text-[13px] font-semibold text-ink">{fmtNum(m.auroc)}</div>
                          <div className="text-[10.5px] text-muted">Brier {fmtNum(m.brier)} · ECE {fmtNum(m.ece)}</div>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td align="right">{e.summary?.n_eval_exams !== undefined ? fmtInt(e.summary.n_eval_exams) : "—"}</Td>
                    <Td align="right">{e.seed}</Td>
                    <Td align="right">{fmtDuration(e.runtime?.train_duration_s)}</Td>
                    <Td>
                      <span className="whitespace-nowrap text-[11px] text-muted">{fmtDateTime(e.completed_at ?? e.created_at)}</span>
                    </Td>
                    <Td>
                      <StatusBadge status={e.status} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <ExperimentRequestPanel onQueued={reload} />
    </div>
  );
}
