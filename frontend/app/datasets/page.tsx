"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { SelectInput, TextInput } from "@/components/ui/Field";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { integrationLabel, integrationTextClass } from "@/components/anatomy/coverage";
import { useApi, usePageView } from "@/lib/hooks";
import type {
  DatasetCard,
  DatasetRegistryEntry,
  DatasetRegistryResponse,
  DatasetSummaryAvailable,
  DatasetSummaryResponse,
  DatasetsResponse,
  ExamRow,
} from "@/lib/api";
import { fmtDateTime, fmtInt, fmtPct } from "@/lib/format";
import { readDatasetParam, resolveDatasetLink, writeDatasetParam } from "@/lib/datasetLinks";

/* ------------------------------------------------------------------ */
/* Installed datasets view                                             */
/* ------------------------------------------------------------------ */

function statusText(card: DatasetCard): { label: string; className: string } {
  if (card.status === "available") {
    if (card.synthetic) return { label: "Installed — synthetic fixture", className: "text-warn" };
    return { label: "Installed locally", className: "text-teal" };
  }
  if (card.status === "error") return { label: "Installed with errors", className: "text-danger" };
  if (card.access === "registration_required") return { label: "Not installed — access request required", className: "text-muted" };
  return { label: "Not installed", className: "text-muted" };
}

function isAvailable(s: DatasetSummaryResponse | null): s is DatasetSummaryAvailable {
  return Boolean(s && s.available === true);
}

function SplitLabelTable({ summary }: { summary: DatasetSummaryAvailable }) {
  const labels = summary.labels ?? [];
  const splits = Object.entries(summary.splits ?? {}).filter(([, info]) => info.n_exams > 0);
  if (splits.length === 0) return <p className="text-[13px] text-muted">No split directories were found in the installed dataset.</p>;
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
        <thead className="bg-surface2 text-[11px] uppercase tracking-wide text-faint">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Split</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Examinations</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Labeled</th>
            {labels.map((l) => (
              <th key={l} scope="col" className="px-3 py-2 text-right font-semibold">
                {summary.label_display?.[l] ?? l} positive
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {splits.map(([split, info]) => (
            <tr key={split} className="border-t border-line">
              <td className="px-3 py-2">
                <span className="font-mono text-xs text-ink">{split}</span>
                {!info.labels_available && <span className="ml-2 text-[11px] text-muted">no labels</span>}
              </td>
              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtInt(info.n_exams)}</td>
              <td className="tnum px-3 py-2 text-right font-mono text-xs text-ink">{fmtInt(info.n_labeled)}</td>
              {labels.map((l) => {
                const c = info.label_counts?.[l];
                if (!c) {
                  return (
                    <td key={l} className="px-3 py-2 text-right font-mono text-xs text-faint">
                      —
                    </td>
                  );
                }
                return (
                  <td key={l} className="tnum px-3 py-2 text-right font-mono text-xs text-ink" title={`${c.positive} positive of ${c.n} labeled (${fmtPct(c.prevalence)})`}>
                    {fmtInt(c.positive)} <span className="text-muted">/ {fmtInt(c.n)}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExamExplorer({ summary }: { summary: DatasetSummaryAvailable }) {
  const [search, setSearch] = useState("");
  const [split, setSplit] = useState("all");
  const [rowStatus, setRowStatus] = useState("all");
  const [visible, setVisible] = useState(40);

  const exams = summary.exams ?? [];
  const labels = summary.labels ?? [];
  const splitNames = useMemo(() => Object.keys(summary.splits ?? {}), [summary]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((e) => {
      if (split !== "all" && e.split !== split) return false;
      if (rowStatus === "complete" && e.status !== "complete") return false;
      if (rowStatus === "incomplete" && e.status === "complete") return false;
      if (q && !e.exam_id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exams, search, split, rowStatus]);

  if (exams.length === 0) {
    return <p className="text-[13px] text-muted">No per-examination rows are attached to this summary.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-60">
          <label htmlFor="exam-search" className="sr-only">
            Search examination identifiers
          </label>
          <TextInput
            id="exam-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisible(40);
            }}
            placeholder="Search examination id"
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="exam-split" className="sr-only">
            Split
          </label>
          <SelectInput
            id="exam-split"
            value={split}
            onChange={(e) => {
              setSplit(e.target.value);
              setVisible(40);
            }}
            className="w-[140px]"
          >
            <option value="all">All splits</option>
            {splitNames.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectInput>
        </div>
        <div>
          <label htmlFor="exam-status" className="sr-only">
            Plane status
          </label>
          <SelectInput
            id="exam-status"
            value={rowStatus}
            onChange={(e) => {
              setRowStatus(e.target.value);
              setVisible(40);
            }}
            className="w-[170px]"
          >
            <option value="all">All plane states</option>
            <option value="complete">All planes present</option>
            <option value="incomplete">Missing a plane</option>
          </SelectInput>
        </div>
        <span className="ml-auto pb-1 font-mono text-[11px] text-faint">
          {filtered.length} of {exams.length} examinations
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="text-[13px] text-muted">No examination matches these filters.</p>
      ) : (
        <>
          <div className="scroll-thin max-h-[420px] overflow-auto rounded border border-line">
            <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
              <thead className="sticky top-0 bg-surface2 text-[11px] uppercase tracking-wide text-faint">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Examination</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Split</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Planes (slices)</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Labels</th>
                  <th scope="col" className="px-3 py-2 font-semibold">State</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, visible).map((e: ExamRow) => (
                  <tr key={`${e.split}-${e.exam_id}`} className="border-t border-line align-top">
                    <td className="px-3 py-1.5 font-mono text-[11px] text-ink">{e.exam_id}</td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-muted">{e.split}</td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-ink">
                      {Object.entries(e.planes ?? {})
                        .map(([p, info]) => `${p} ${info.exists ? (info.slices ?? "?") : "—"}`)
                        .join(" · ")}
                    </td>
                    <td className="px-3 py-1.5">
                      {e.labels
                        ? labels.map((l) => (
                            <span
                              key={l}
                              className={clsx(
                                "mr-1 inline-block rounded border px-1 py-0.5 font-mono text-[10px]",
                                e.labels?.[l] === 1 ? "border-teal/50 bg-teal-soft text-ink" : "border-line text-faint",
                              )}
                            >
                              {l}
                            </span>
                          ))
                        : <span className="text-faint">no labels</span>}
                    </td>
                    <td className="px-3 py-1.5">
                      <span className={clsx("text-[11px]", e.status === "complete" ? "text-muted" : "text-warn")}>{e.status.replace(/_/g, " ")}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible < filtered.length && (
            <button type="button" onClick={() => setVisible((v) => v + 60)} className="rounded border border-line px-2.5 py-1 text-xs text-ink hover:border-teal hover:bg-teal-soft">
              Show more ({Math.min(60, filtered.length - visible)} of {filtered.length - visible} remaining)
            </button>
          )}
          <p className="text-[11px] leading-relaxed text-muted">
            Labels: solid tag = positive, outlined tag = negative. Examination tables are only returned to authorized research access. Synthetic rows contain no patient data.
          </p>
        </>
      )}
    </div>
  );
}

function InstalledSummary({ summary, card }: { summary: DatasetSummaryAvailable; card: DatasetCard | null }) {
  const issues = summary.issues ?? [];
  const license = summary.license ?? {};
  const source = summary.source ?? {};
  const integrity = summary.integrity;
  const disjoint = summary.disjointness;
  return (
    <div className="space-y-4">
      {summary.synthetic ? (
        <Callout tone="warn" title="Synthetic development fixture — not patient data">
          <p>
            These volumes are computer-generated phantoms. They test the software end to end and must never be presented as evidence about real MRI. Regenerate them with{" "}
            <code className="rounded bg-surface px-1 font-mono text-[12px]">python -m research.data.synthetic --force</code>.
          </p>
        </Callout>
      ) : (
        <Callout tone="info" title="Restricted research dataset">
          <p>
            {license.name ?? "Restricted dataset"}
            {license.redistribution ? ` — ${String(license.redistribution)}` : ""} Images are available only in the authorized research environment.
          </p>
        </Callout>
      )}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-4">
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Usable examinations</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(summary.total_exams)}</dd>
          <dd className="mt-1.5 text-[11px] text-muted">{summary.total_exams - summary.exams_missing_plane} with all {summary.planes.length} planes</dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Files ok</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(integrity.files_ok)}</dd>
          <dd className="mt-1.5 text-[11px] text-muted">
            {fmtInt(integrity.files_missing)} missing · {fmtInt(integrity.files_malformed)} malformed
          </dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Labels per examination</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(summary.labels.length)}</dd>
          <dd className="mt-1.5 text-[11px] text-muted">{summary.labels.map((l) => summary.label_display?.[l] ?? l).join(" · ")}</dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Split disjointness</dt>
          <dd className={clsx("mt-1 font-mono text-xl font-semibold leading-none", disjoint?.disjoint ? "text-teal" : "text-warn")}>
            {disjoint ? (disjoint.disjoint ? "Pass" : "Fail") : "Not checked"}
          </dd>
          <dd className="mt-1.5 text-[11px] text-muted">
            {disjoint ? `${disjoint.exam_id_overlaps?.length ?? 0} exam overlaps · ${disjoint.patient_id_overlaps?.length ?? 0} patient overlaps` : "No disjointness record"}
          </dd>
        </div>
      </dl>

      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Label distribution by split</h3>
        <div className="rounded border border-line">
          <SplitLabelTable summary={summary} />
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Examinations</h3>
        <ExamExplorer summary={summary} />
      </div>

      {issues.length > 0 && (
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Integrity notes ({issues.length})</h3>
          <ul className="divide-y divide-line rounded border border-line text-[12px]">
            {issues.slice(0, 12).map((issue, i) => (
              <li key={i} className="flex gap-2 px-3 py-2">
                <span
                  className={clsx(
                    "w-16 shrink-0 font-mono text-[10px] uppercase",
                    issue.severity === "error" ? "text-danger" : issue.severity === "warning" ? "text-warn" : "text-muted",
                  )}
                >
                  {issue.severity}
                </span>
                <span className="text-ink">
                  <span className="font-mono text-[11px] text-faint">{issue.code}</span> {issue.message}
                </span>
              </li>
            ))}
          </ul>
          {issues.length > 12 && <p className="mt-1 text-[11px] text-muted">Showing the first 12 of {issues.length} notes.</p>}
        </div>
      )}

      <div className="grid gap-x-6 gap-y-1.5 border-t border-line pt-3 text-[12px] sm:grid-cols-2">
        <div className="text-muted">
          <span className="font-semibold text-ink">Source:</span> {source.name ?? "—"} {source.doi ? `· DOI ${String(source.doi)}` : ""}
          {source.page ? (
            <>
              {" · "}
              <a href={String(source.page)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                dataset page
              </a>
            </>
          ) : null}
        </div>
        <div className="text-muted">
          <span className="font-semibold text-ink">Generated:</span> {summary.generated_at ? fmtDateTime(summary.generated_at) : "—"}
          {card?.public_demo ? " · public demonstration eligible" : " · restricted to research access"}
        </div>
      </div>
    </div>
  );
}

function InstalledDatasetsTab({ onRegistryDataset }: { onRegistryDataset?: (id: string) => void }) {
  const cardsRes = useApi<DatasetsResponse>("/api/datasets");
  const cards = useMemo(() => cardsRes.data?.datasets ?? [], [cardsRes.data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const viewed = useRef<Set<string>>(new Set());

  const fallbackSelection = useCallback(
    (prev: string | null) => {
      if (prev && cards.some((c) => c.id === prev)) return prev;
      const available = cards.find((c) => c.status === "available");
      return (available ?? cards[0]).id;
    },
    [cards],
  );

  useEffect(() => {
    if (cards.length === 0) return;
    const fromUrl = readDatasetParam();
    if (fromUrl) {
      const availableIds = cards.filter((c) => c.status === "available").map((c) => c.id);
      const link = resolveDatasetLink(fromUrl, availableIds, []);
      if (link.installedId) {
        setSelectedId((prev) => (prev && cards.some((c) => c.id === prev) ? prev : link.installedId));
        return;
      }
      // Not installed here: the page either opens the matching registry entry or ignores an unknown id.
      onRegistryDataset?.(fromUrl);
      setSelectedId((prev) => fallbackSelection(prev));
      return;
    }
    setSelectedId((prev) => fallbackSelection(prev));
  }, [cards, onRegistryDataset, fallbackSelection]);

  // Shareable state: keep an installed, available selection in the address bar.
  // Datasets that are configured but not installed are never written there; their shared link
  // opens the registry entry instead (see resolveDatasetLink).
  useEffect(() => {
    if (!selectedId) return;
    const card = cards.find((c) => c.id === selectedId);
    writeDatasetParam(card && card.status === "available" ? selectedId : null);
  }, [selectedId, cards]);

  useEffect(() => {
    if (!selectedId || viewed.current.has(selectedId)) return;
    viewed.current.add(selectedId);
    void import("@/lib/analytics").then((m) => m.track("dataset_view", "datasets", { dataset_id: selectedId }, { dataset_id: selectedId }));
  }, [selectedId]);

  const selectedCard = cards.find((c) => c.id === selectedId) ?? null;
  const summaryRes = useApi<DatasetSummaryResponse>(selectedId ? `/api/datasets/${encodeURIComponent(selectedId)}/summary` : null);

  if (cardsRes.loading && cards.length === 0) {
    return (
      <div className="h-48 rounded border border-line bg-surface px-4 py-3">
        <LoadingBlock rows={5} />
      </div>
    );
  }
  if (cardsRes.error) return <ErrorPanel error={cardsRes.error} onRetry={cardsRes.reload} title="Configured datasets could not be loaded" />;
  if (cards.length === 0) {
    return (
      <EmptyState
        title="No datasets are configured"
        description="No dataset is installed in this edition. Public reference images, documented cases and labeled volumes are available under Explore and Cases."
      />
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="min-w-0 space-y-2 lg:col-span-4 xl:col-span-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Configured in this deployment</h2>
        <ul className="divide-y divide-line rounded border border-line">
          {cards.map((c) => {
            const st = statusText(c);
            const active = c.id === selectedId;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  aria-pressed={active}
                  className={clsx("w-full border-l-2 px-3 py-2.5 text-left transition-colors", active ? "border-teal bg-teal-soft" : "border-transparent hover:bg-surface2")}
                >
                  <span className="block text-[13px] font-medium leading-snug text-ink">{c.name}</span>
                  <span className="mt-0.5 block font-mono text-[11px] text-faint">
                    {c.id} · v{c.version} · {c.modality} · {c.anatomy}
                  </span>
                  <span className={clsx("mt-1 block text-[11px] font-medium", st.className)}>{st.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-relaxed text-muted">
          Research datasets available in this deployment. Only datasets actually present locally return exams and images. Nothing is downloaded automatically; public teaching images live under Explore, Reference and Cases.
        </p>
      </div>

      <div className="min-w-0 lg:col-span-8 xl:col-span-9">
        {selectedCard && (
          <Panel
            title={selectedCard.name}
            subtitle={selectedCard.description || selectedCard.access_note}
            actions={
              selectedCard.source?.page ? (
                <a href={String(selectedCard.source.page)} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline">
                  Dataset page
                </a>
              ) : undefined
            }
          >
            {summaryRes.loading && (
              <div className="py-2">
                <LoadingBlock rows={6} />
              </div>
            )}
            {summaryRes.error && <ErrorPanel error={summaryRes.error} onRetry={summaryRes.reload} title="Dataset summary could not be loaded" />}
            {!summaryRes.loading && !summaryRes.error && summaryRes.data && !isAvailable(summaryRes.data) && (
              <div className="space-y-3">
                <div className="rounded border border-line bg-surface2 px-3.5 py-3">
                  <div className="text-[13px] font-semibold text-ink">Data not installed in this deployment</div>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{summaryRes.data.message}</p>
                </div>
                {summaryRes.data.notes && <p className="text-[13px] leading-relaxed text-ink">{summaryRes.data.notes}</p>}
                <dl className="grid gap-x-6 gap-y-2 border-t border-line pt-3 text-[12px] sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">License and access</dt>
                    <dd className="mt-0.5 leading-relaxed text-ink">
                      {summaryRes.data.license?.name ?? selectedCard.license?.name ?? "See dataset page"}
                      {summaryRes.data.license?.redistribution ? <span className="block text-muted">{String(summaryRes.data.license.redistribution)}</span> : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">How to install</dt>
                    <dd className="mt-0.5 leading-relaxed text-muted">
                      Request access from the dataset owners, place the extracted files at the configured path outside version control, then run{" "}
                      <code className="font-mono text-[11px]">python -m research.prepare_data --config &lt;dataset.yaml&gt; --full</code>.
                    </dd>
                  </div>
                </dl>
              </div>
            )}
            {!summaryRes.loading && !summaryRes.error && summaryRes.data && isAvailable(summaryRes.data) && (
              <InstalledSummary summary={summaryRes.data} card={selectedCard} />
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Research dataset registry view                                      */
/* ------------------------------------------------------------------ */

type RegistryEntry = DatasetRegistryEntry;

function sourceLabel(src: string): string {
  try {
    return new URL(src).hostname.replace(/^www\./, "");
  } catch {
    return src;
  }
}

function RegistryDetail({ entry }: { entry: RegistryEntry }) {
  return (
    <div className="grid gap-5 border-t border-line px-4 py-4 lg:grid-cols-2">
      <dl className="space-y-3 text-[13px] leading-relaxed">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Authors</dt>
          <dd className="mt-0.5 text-ink">{(entry.authors ?? []).join(", ") || "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Publication</dt>
          <dd className="mt-0.5 text-ink">{entry.publication ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Official links</dt>
          <dd className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
            {entry.url && (
              <a href={entry.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                Dataset page
              </a>
            )}
            {entry.doi && (
              <a href={entry.doi.startsWith("http") ? entry.doi : `https://doi.org/${entry.doi}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                DOI: {entry.doi}
              </a>
            )}
            {!entry.url && !entry.doi && <span className="text-muted">No link recorded</span>}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Annotation definition</dt>
          <dd className="mt-0.5 text-ink">{entry.annotation_definition}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Provenance</dt>
          <dd className="mt-0.5 text-ink">{entry.provenance}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Task types and labels</dt>
          <dd className="mt-0.5 font-mono text-[12px] text-ink">
            {(entry.task_types ?? []).join(", ").replace(/_/g, " ")}
            <span className="block font-sans text-muted">label schema: {(entry.anatomy_labels ?? []).join(", ") || "—"}</span>
          </dd>
        </div>
      </dl>

      <dl className="space-y-3 text-[13px] leading-relaxed">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">License and access</dt>
          <dd className="mt-0.5 text-ink">
            {entry.license?.name ?? "Not recorded"}
            {entry.license?.access && <span className="mt-0.5 block text-muted">Access: {entry.license.access}</span>}
            {entry.license?.redistribution && <span className="mt-0.5 block text-muted">Redistribution: {entry.license.redistribution}</span>}
            {entry.license?.commercial_use && <span className="mt-0.5 block text-muted">Commercial use: {entry.license.commercial_use}</span>}
            {entry.license?.attribution && <span className="mt-0.5 block text-muted">Attribution: {entry.license.attribution}</span>}
            {entry.verified_on ? (
              <span className="mt-1.5 block border-t border-line pt-1.5 text-[11.5px] text-muted">
                License and access checked {entry.verified_on}
                {entry.verification_sources?.length ? (
                  <>
                    {" · sources: "}
                    {entry.verification_sources.map((src, i) => (
                      <span key={src}>
                        {i > 0 ? ", " : ""}
                        <a href={src} target="_blank" rel="noreferrer" title={src} className="text-accent hover:underline">
                          {sourceLabel(src)}
                        </a>
                      </span>
                    ))}
                  </>
                ) : null}
                {" · terms can change; confirm with the dataset owners before use."}
              </span>
            ) : (
              <span className="mt-1.5 block text-[11.5px] text-muted">Project-generated entry; no external license check needed.</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Redistribution restrictions</dt>
          <dd className="mt-0.5 text-ink">{entry.redistribution_restrictions}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Access notes</dt>
          <dd className="mt-0.5 text-ink">{entry.access_note ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Public demonstration</dt>
          <dd className="mt-0.5 text-ink">
            {entry.public_demo_eligible ? "Eligible for the public demonstration when installed with open terms." : "Not eligible. Restricted images never appear in the public demonstration."}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Adapter and splits</dt>
          <dd className="mt-0.5 font-mono text-[12px] text-ink">
            {entry.adapter ? entry.adapter : "No adapter implemented"}
            {entry.config ? <span className="block text-muted">config: {entry.config}</span> : null}
            {entry.splits_available?.length ? <span className="block font-sans text-muted">splits: {entry.splits_available.join(" · ")}</span> : null}
          </dd>
        </div>
        {entry.reported_scale && (entry.reported_scale.examinations || entry.reported_scale.images) ? (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Reported scale (from publication, not installed)</dt>
            <dd className="mt-0.5 text-ink">
              {entry.reported_scale.examinations ? `${fmtInt(entry.reported_scale.examinations)} examinations/studies` : ""}
              {entry.reported_scale.examinations && entry.reported_scale.images ? " · " : ""}
              {entry.reported_scale.images ? `${fmtInt(entry.reported_scale.images)} images` : ""}
              {entry.reported_scale.note ? <span className="block text-[12px] text-muted">{entry.reported_scale.note}</span> : null}
            </dd>
          </div>
        ) : null}
        {(entry.known_limitations ?? []).length > 0 && (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Known limitations</dt>
            <dd className="mt-1">
              <ul className="list-disc space-y-1 pl-4 text-ink">
                {(entry.known_limitations ?? []).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {(entry.anatomy_structures ?? []).length > 0 && (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Anatomy entries</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {(entry.anatomy_structures ?? []).slice(0, 10).map((sid) => (
                <Link key={sid} href={`/anatomy?structure=${encodeURIComponent(sid)}`} className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-ink hover:border-teal hover:bg-teal-soft">
                  {sid}
                </Link>
              ))}
              {(entry.anatomy_structures ?? []).length > 10 && (
                <span className="px-1 font-mono text-[11px] text-faint">+{(entry.anatomy_structures ?? []).length - 10} more</span>
              )}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function ResearchRegistryTab({ initialExpanded }: { initialExpanded?: string | null }) {
  const registryRes = useApi<DatasetRegistryResponse>("/api/dataset-registry");
  const entries = useMemo(() => registryRes.data?.datasets ?? [], [registryRes.data]);
  const [expanded, setExpanded] = useState<string | null>(initialExpanded ?? null);
  const [modality, setModality] = useState("all");
  const [status, setStatus] = useState("all");
  const viewed = useRef<Set<string>>(new Set());

  // Expand the entry named in a shared link such as /datasets?dataset=fracatlas.
  useEffect(() => {
    if (entries.length === 0) return;
    const fromUrl = initialExpanded ?? readDatasetParam();
    const link = resolveDatasetLink(
      fromUrl,
      [],
      entries.map((e) => e.id),
    );
    if (link.registryId) {
      setExpanded(link.registryId);
      return;
    }
    // An unknown ?dataset= id is removed so the address bar matches what is shown.
    if (fromUrl && !link.known) writeDatasetParam(null);
  }, [entries, initialExpanded]);

  const modalities = useMemo(() => Array.from(new Set(entries.map((e) => e.modality))).sort(), [entries]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (modality !== "all" && e.modality !== modality) return false;
      if (status === "installed" && !e.installed) return false;
      if (status === "adapter" && e.integration_status !== "adapter_implemented_data_not_installed") return false;
      if (status === "identified" && e.integration_status !== "identified_integration_pending") return false;
      return true;
    });
  }, [entries, modality, status]);

  const counts = useMemo(() => {
    let installed = 0;
    let adapter = 0;
    let identified = 0;
    for (const e of entries) {
      if (e.installed) installed += 1;
      else if (e.integration_status === "adapter_implemented_data_not_installed") adapter += 1;
      else identified += 1;
    }
    return { total: entries.length, installed, adapter, identified };
  }, [entries]);

  const toggle = (entry: RegistryEntry) => {
    const next = expanded === entry.id ? null : entry.id;
    setExpanded(next);
    writeDatasetParam(next);
    if (next && !viewed.current.has(entry.id)) {
      viewed.current.add(entry.id);
      void import("@/lib/analytics").then((m) => m.track("dataset_view", "datasets", { dataset_id: entry.id, integration_status: entry.integration_status }, { dataset_id: entry.id }));
    }
  };

  if (registryRes.loading && entries.length === 0) {
    return (
      <div className="h-48 rounded border border-line bg-surface px-4 py-3">
        <LoadingBlock rows={5} />
      </div>
    );
  }
  if (registryRes.error) return <ErrorPanel error={registryRes.error} onRetry={registryRes.reload} title="The dataset registry could not be loaded" />;
  if (entries.length === 0) {
    return <EmptyState title="The dataset registry is empty" description="No research dataset registry entries are installed in this edition." />;
  }

  return (
    <div className="space-y-5">
      <Callout tone="neutral" title="Real research resources, only partly installed">
        <p>
          This registry lists the real public research datasets that OrthoScope can describe or integrate. A registry entry is not installed data. Counts marked “installed” come from local files; publication numbers
          are labeled as reported. Restricted datasets need a request to the dataset owners, and the platform never downloads them or accepts their agreements for you.
        </p>
      </Callout>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-4">
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Registry entries</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.total)}</dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Installed locally</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.installed)}</dd>
          <dd className="mt-1.5 text-[11px] text-muted">Includes the synthetic fixture</dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Adapter implemented, no data</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.adapter)}</dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Identified, integration pending</dt>
          <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(counts.identified)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="registry-modality" className="block text-[11px] font-semibold text-muted">
            Modality
          </label>
          <SelectInput id="registry-modality" value={modality} onChange={(e) => setModality(e.target.value)} className="mt-1 w-[170px]">
            <option value="all">All modalities</option>
            {modalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </SelectInput>
        </div>
        <div>
          <label htmlFor="registry-status" className="block text-[11px] font-semibold text-muted">
            Installation status
          </label>
          <SelectInput id="registry-status" value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-[280px]">
            <option value="all">All statuses</option>
            <option value="installed">Installed</option>
            <option value="adapter">Adapter implemented — data not installed</option>
            <option value="identified">Identified — integration pending</option>
          </SelectInput>
        </div>
        <span className="ml-auto pb-1.5 font-mono text-[11px] text-faint">
          {filtered.length} of {entries.length} shown
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No registry entry matches" description="Change the modality or installation status filter." />
      ) : (
        <div className="divide-y divide-line rounded border border-line bg-surface">
          {filtered.map((entry) => {
            const open = expanded === entry.id;
            const isInstalled = entry.installed;
            return (
              <div key={entry.id}>
                <button
                  type="button"
                  onClick={() => toggle(entry)}
                  aria-expanded={open}
                  aria-controls={`registry-detail-${entry.id}`}
                  className="flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-surface2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-display text-[17px] leading-snug text-ink">{entry.name}</span>
                      <span className="font-mono text-[11px] text-faint">
                        v{entry.version} · {entry.id}
                      </span>
                    </div>
                    <div className="mt-1 text-[12px] text-muted">
                      <span className="font-medium text-ink">{entry.modality}</span> · {(entry.anatomy_regions ?? []).join(", ")} · {(entry.task_types ?? []).join(", ").replace(/_/g, " ")}
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted">
                      {isInstalled ? (
                        <span className="font-mono text-ink">
                          Installed: {fmtInt(entry.examinations ?? 0)} examinations · {fmtInt(entry.images ?? 0)} {entry.count_unit ?? "files"}
                        </span>
                      ) : entry.reported_scale && (entry.reported_scale.examinations || entry.reported_scale.images) ? (
                        <span>
                          Reported scale (not installed): {entry.reported_scale.examinations ? `${fmtInt(entry.reported_scale.examinations)} examinations/studies` : ""}
                          {entry.reported_scale.examinations && entry.reported_scale.images ? " · " : ""}
                          {entry.reported_scale.images ? `${fmtInt(entry.reported_scale.images)} images` : ""}
                          {entry.reported_scale.note ? ` · ${entry.reported_scale.note}` : ""}
                        </span>
                      ) : (
                        <span>Not installed</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                    <span className={clsx("text-[12px] font-semibold", integrationTextClass(entry.integration_status))}>{integrationLabel(entry.integration_status)}</span>
                    <span className="text-[11px] text-muted">
                      license: {entry.license?.name ? entry.license.name.split(/[.;(]/)[0].slice(0, 46) : "see detail"}
                    </span>
                    <span className="text-[11px] text-accent">{open ? "Hide detail" : "Show detail"}</span>
                  </div>
                </button>
                {open && (
                  <div id={`registry-detail-${entry.id}`}>
                    <RegistryDetail entry={entry} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function DatasetLibraryPage() {
  usePageView("datasets");
  const [tab, setTab] = useState("installed");
  const [registryFocus, setRegistryFocus] = useState<string | null>(null);

  const openRegistryDataset = useCallback((id: string) => {
    setRegistryFocus(id);
    setTab("registry");
  }, []);

  const changeTab = useCallback((next: string) => {
    setTab(next);
    setRegistryFocus(null);
    // A manual tab change starts a fresh view; drop the dataset named in the previous link.
    writeDatasetParam(null);
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Data sources"
        title="Dataset Library"
        subtitle="Two separate things: the datasets configured in this deployment (what is actually installed here), and the broader registry of real musculoskeletal research datasets that OrthoScope can describe or integrate."
      />

      <div className="mb-5">
        <SegmentedTabs
          ariaLabel="Dataset library sections"
          value={tab}
          onChange={changeTab}
          tabs={[
            { id: "installed", label: "Installed & configured datasets" },
            { id: "registry", label: "Research dataset registry" },
          ]}
        />
      </div>

      {tab === "installed" ? <InstalledDatasetsTab onRegistryDataset={openRegistryDataset} /> : <ResearchRegistryTab initialExpanded={registryFocus} />}

      <p className="mt-8 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        Dataset descriptors are documented in <Link href="/docs" className="text-accent hover:underline">Research Documentation</Link>. Coverage per anatomical structure is shown in the{" "}
        <Link href="/anatomy" className="text-accent hover:underline">Anatomy Explorer</Link>. Numbers on this page are computed from local files; nothing is entered by hand.
      </p>
    </div>
  );
}
