"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, Database, ExternalLink, FileCheck2, FlaskConical, Info, Lock, Search, ShieldAlert, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Callout } from "@/components/ui/Callout";
import { LabelChip, PlaneChip, SeverityBadge, StatusBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { SelectInput, TextInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatCard } from "@/components/ui/StatCard";
import { TableEmpty, TableWrap, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { ChartTooltip, LegendChips } from "@/components/charts/ChartKit";
import { useApi, usePageView } from "@/lib/hooks";
import type { DatasetCard, DatasetSummaryAvailable, DatasetSummaryResponse, DatasetsResponse } from "@/lib/api";
import { fmtCi, fmtDateTime, fmtInt, fmtNum, fmtPct, safeJson } from "@/lib/format";
import { LABELS, LABEL_COLORS, labelName, planeName } from "@/lib/labels";

function isAvailable(s: DatasetSummaryResponse | null): s is DatasetSummaryAvailable {
  return Boolean(s && s.available === true);
}

function SplitDistributionChart({ summary }: { summary: DatasetSummaryAvailable }) {
  const splits = Object.entries(summary.splits ?? {}).filter(([, info]) => info.n_exams > 0);
  const data = splits.map(([split, info]) => {
    const row: Record<string, string | number> = { split: `${split} (n=${info.n_exams})` };
    for (const label of LABELS) {
      const c = info.label_counts?.[label];
      row[`${label}_pos`] = c?.positive ?? 0;
      row[`${label}_neg`] = c ? c.n - c.positive : 0;
    }
    return row;
  });
  const legend = LABELS.flatMap((label) => [
    { label: `${labelName(label)} positive`, color: LABEL_COLORS[label] },
    { label: `${labelName(label)} negative`, color: LABEL_COLORS[label], muted: true },
  ]);
  return (
    <div>
      <div style={{ height: 260 }} role="img" aria-label="Examination label distribution per split: positive and negative counts per label">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="split" tick={{ fill: "var(--chart-text)", fontSize: 11 }} stroke="var(--chart-axis)" tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--chart-text)", fontSize: 11 }} stroke="var(--chart-axis)" tickLine={false} />
            <Tooltip cursor={{ fill: "var(--surface-3)", opacity: 0.5 }} content={<ChartTooltip digits={0} />} />
            {LABELS.map((label, i) => (
              <Bar key={`${label}-pos`} dataKey={`${label}_pos`} name={`${labelName(label)} positive`} stackId={`l${i}`} fill={LABEL_COLORS[label]} maxBarSize={18} />
            ))}
            {LABELS.map((label, i) => (
              <Bar key={`${label}-neg`} dataKey={`${label}_neg`} name={`${labelName(label)} negative`} stackId={`l${i}`} fill={LABEL_COLORS[label]} fillOpacity={0.22} radius={[4, 4, 0, 0]} maxBarSize={18} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <LegendChips className="mt-2" items={legend} />
      <p className="mt-1.5 text-[11px] text-muted">Solid = positive examinations, faded = negative examinations. Each label is an independent binary flag; one examination can be positive for several labels. Unlabeled splits are omitted.</p>
    </div>
  );
}

function DatasetSummaryView({ summary, card }: { summary: DatasetSummaryAvailable; card: DatasetCard | null }) {
  const [splitFilter, setSplitFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [search, setSearch] = useState("");

  const exams = summary.exams ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((e) => {
      if (splitFilter !== "all" && e.split !== splitFilter) return false;
      if (statusFilter === "complete" && e.status !== "complete") return false;
      if (statusFilter === "missing" && e.status === "complete") return false;
      if (labelFilter !== "all" && !(e.labels && e.labels[labelFilter] === 1)) return false;
      if (q && !e.exam_id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exams, splitFilter, statusFilter, labelFilter, search]);

  const splitNames = Object.keys(summary.splits ?? {});
  const issues = summary.issues ?? [];
  const issueCounts = summary.issue_counts ?? {};
  const lic = summary.license ?? {};
  const src = summary.source ?? {};
  const ref = summary.reference_metrics ?? {};
  const refLabels = (ref as { labels?: Record<string, { auroc?: number; ci95?: [number, number] }> }).labels ?? {};
  const refSource = (ref as { source?: string; note?: string }).source ?? "";
  const refNote = (ref as { note?: string }).note ?? "";
  const prov = summary.provenance;

  return (
    <div className="space-y-5">
      {summary.synthetic ? (
        <Callout tone="warn" title="Synthetic development fixture — not patient data" icon={<FlaskConical size={16} aria-hidden />}>
          <p>{String((prov as { notice?: string } | null)?.notice ?? "These volumes are computer-generated phantoms. They are built to test the software end to end and must never be presented as real scientific evidence about knee MRI.")}</p>
          {Boolean((prov as { signal_model?: string } | null)?.signal_model) && <p className="mt-1.5"><span className="font-medium text-ink">Planted signal:</span> {String((prov as { signal_model?: string }).signal_model)}</p>}
          <p className="mt-1.5">Regenerate with <code className="rounded bg-surface px-1 font-mono text-[12px]">python -m research.data.synthetic --force</code>. The fixture is intentionally small so CPU-only runs finish quickly.</p>
        </Callout>
      ) : (
        <Callout tone="info" title="Restricted real research dataset" icon={<Lock size={16} aria-hidden />}>
          <p>
            {lic.name ?? "Restricted dataset"}{lic.redistribution ? ` — ${lic.redistribution}` : ""} Pixel data is only accessible in the authorized local research environment; the public demonstration never exposes restricted images or per-exam tables.
          </p>
        </Callout>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Usable examinations" value={fmtInt(summary.total_exams)} icon={<Database size={17} aria-hidden />} tone="blue" hint={`${summary.exams_with_all_planes} with all ${summary.planes.length} planes · ${summary.exams_missing_plane} missing ≥ 1 plane`} />
        <StatCard label="Labels stored" value={fmtInt(summary.labels.length)} icon={<FileCheck2 size={17} aria-hidden />} tone="teal" hint={summary.labels.map(labelName).join(" · ")} />
        <StatCard label="Planes per exam" value={String(summary.planes.length)} icon={<Database size={17} aria-hidden />} tone="violet" hint={summary.planes.map(planeName).join(" · ")} />
        <StatCard
          label="Split disjointness"
          value={summary.disjointness?.disjoint ? "Pass" : "Fail"}
          icon={summary.disjointness?.disjoint ? <CheckCircle2 size={17} aria-hidden /> : <ShieldAlert size={17} aria-hidden />}
          tone={summary.disjointness?.disjoint ? "teal" : "amber"}
          hint={`exam overlaps: ${summary.disjointness?.exam_id_overlaps?.length ?? 0} · patient overlaps: ${summary.disjointness?.patient_id_overlaps?.length ?? 0}`}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Label distribution by split" subtitle="Counts computed from the stored labels CSV files. Independent binary labels; co-occurrence is possible.">
          <SplitDistributionChart summary={summary} />
        </Panel>

        <Panel title="Integrity checks" subtitle="File existence, headers and (when enabled) full content validation.">
          <dl className="space-y-2 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Usable plane files</dt>
              <dd className="tnum font-mono font-semibold text-ink">{fmtInt(summary.integrity.files_ok)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Missing plane files</dt>
              <dd className="tnum font-mono text-ink">{fmtInt(summary.integrity.files_missing)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Malformed / unreadable files</dt>
              <dd className={`tnum font-mono ${summary.integrity.files_malformed > 0 ? "text-danger" : "text-ink"}`}>{fmtInt(summary.integrity.files_malformed)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Full content check (finite values)</dt>
              <dd>{summary.integrity.full_content_check ? <Badge tone="green">Performed</Badge> : <Badge tone="neutral">Header only</Badge>}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">SHA-256 recorded</dt>
              <dd>{summary.integrity.sha256_recorded ? <Badge tone="green">Yes</Badge> : <Badge tone="neutral">No</Badge>}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Missing planes handled by</dt>
              <dd className="text-right text-xs text-muted">plane masks in every model (never imputed)</dd>
            </div>
          </dl>
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Split disjointness</div>
            {summary.disjointness?.disjoint ? (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" aria-hidden /> No exam ID or patient ID appears in more than one split. Checked: {(summary.disjointness.checked ?? []).join(", ")}.
              </p>
            ) : (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-danger">
                <ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> Overlap detected between splits. Training refuses to run while strict split checking is enabled.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Split summary" subtitle="Per-split examination counts, label prevalence, plane availability and slice statistics." padded={false}>
        <TableWrap className="rounded-none border-0">
          <Thead>
            <tr>
              <Th sticky>Split</Th>
              <Th>Dir</Th>
              <Th align="right">Exams</Th>
              <Th align="right">Labeled</Th>
              {LABELS.map((l) => (
                <Th key={l} align="right">
                  {labelName(l)} positive
                </Th>
              ))}
              <Th align="right">ACL + meniscus</Th>
              <Th align="right">Exams missing a plane</Th>
              {summary.planes.map((p) => (
                <Th key={p} align="right">
                  {planeName(p)} files
                </Th>
              ))}
              <Th align="right">Slices / plane (min / median / max)</Th>
            </tr>
          </Thead>
          <tbody>
            {splitNames.length === 0 && <TableEmpty colSpan={8 + summary.planes.length}>No splits are present.</TableEmpty>}
            {splitNames.map((split) => {
              const s = summary.splits[split];
              return (
                <Tr key={split}>
                  <Td sticky className="bg-surface font-medium">
                    {split}
                    {!s.labels_available && (
                      <div className="mt-0.5">
                        <Badge tone="amber">no labels</Badge>
                      </div>
                    )}
                  </Td>
                  <Td className="font-mono text-xs text-muted">{s.dir}</Td>
                  <Td align="right">{fmtInt(s.n_exams)}</Td>
                  <Td align="right">{fmtInt(s.n_labeled)}</Td>
                  {LABELS.map((l) => {
                    const c = s.label_counts?.[l];
                    return (
                      <Td key={l} align="right">
                        {c && c.n > 0 ? (
                          <>
                            <span className="font-semibold text-ink">{c.positive}</span>
                            <span className="text-[11px] text-muted"> ({fmtPct(c.prevalence, 0)})</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </Td>
                    );
                  })}
                  <Td align="right">{s.co_occurrence ? (s.co_occurrence.acl_and_meniscus ?? "—") : "—"}</Td>
                  <Td align="right">{fmtInt(s.exams_missing_any_plane)}</Td>
                  {summary.planes.map((p) => (
                    <Td key={p} align="right">
                      {fmtInt(s.planes_available?.[p] ?? 0)}
                      {(s.missing_plane_counts?.[p] ?? 0) > 0 && <span className="text-[11px] text-warn"> −{s.missing_plane_counts[p]}</span>}
                    </Td>
                  ))}
                  <Td align="right" className="font-mono text-xs">
                    {s.slice_stats ? `${s.slice_stats.min} / ${s.slice_stats.median} / ${s.slice_stats.max}` : "—"}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </TableWrap>
        <p className="px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">
          Plane file counts are usable .npy series per plane; “−n” marks missing planes. Slice counts are total slices per usable plane file. Co-occurrence counts examinations positive for both ACL tear and meniscal tear.
        </p>
      </Panel>

      <Panel
        title="Examination explorer"
        subtitle={summary.exams_note ?? "Per-exam metadata for authorized research use; no pixel data or patient identifiers are included."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ds-split" className="sr-only">
              Filter by split
            </label>
            <SelectInput id="ds-split" value={splitFilter} onChange={(e) => setSplitFilter(e.target.value)} className="h-8 w-auto text-xs">
              <option value="all">All splits</option>
              {splitNames.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectInput>
            <label htmlFor="ds-label" className="sr-only">
              Filter by label
            </label>
            <SelectInput id="ds-label" value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)} className="h-8 w-auto text-xs">
              <option value="all">Any label</option>
              {LABELS.map((l) => (
                <option key={l} value={l}>
                  {labelName(l)} positive
                </option>
              ))}
            </SelectInput>
            <label htmlFor="ds-status" className="sr-only">
              Filter by status
            </label>
            <SelectInput id="ds-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 w-auto text-xs">
              <option value="all">All statuses</option>
              <option value="complete">Complete (all planes)</option>
              <option value="missing">Missing a plane</option>
            </SelectInput>
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
              <label htmlFor="ds-search" className="sr-only">
                Search exam ID
              </label>
              <TextInput id="ds-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Exam ID…" className="h-8 w-36 pl-7 text-xs" />
            </div>
          </div>
        }
        padded={false}
      >
        <TableWrap className="max-h-[560px] rounded-none border-0">
          <Thead>
            <tr>
              <Th sticky>Exam</Th>
              <Th>Split</Th>
              <Th>Labels (positive highlighted)</Th>
              <Th>Planes (usable slice counts)</Th>
              <Th align="right">Total slices</Th>
              <Th>Status</Th>
            </tr>
          </Thead>
          <tbody>
            {filtered.length === 0 && <TableEmpty colSpan={6}>No examinations match the current filters.</TableEmpty>}
            {filtered.map((e) => (
              <Tr key={`${e.split}-${e.exam_id}`}>
                <Td sticky className="bg-surface font-mono text-xs font-semibold">
                  {e.exam_id}
                </Td>
                <Td className="font-mono text-xs text-muted">{e.split}</Td>
                <Td>
                  {e.labels ? (
                    <div className="flex flex-wrap gap-1">
                      {LABELS.map((l) => (
                        <LabelChip key={l} label={l} positive={e.labels?.[l] === 1} />
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted">unlabeled</span>
                  )}
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {summary.planes.map((p) => {
                      const info = e.planes?.[p];
                      const missing = !info || !info.usable;
                      return <PlaneChip key={p} plane={p} sliceCount={info?.usable ? info.slices : null} missing={missing} />;
                    })}
                  </div>
                </Td>
                <Td align="right">{fmtInt(e.n_slices_total)}</Td>
                <Td>
                  <StatusBadge status={e.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11px] text-muted sm:px-5">
          <span>
            Showing {filtered.length} of {exams.length} examinations.
          </span>
          <span>Raw pixel data is not listed here. Open individual cases in the Imaging Workspace.</span>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Provenance and licensing" subtitle="Where this dataset comes from and what may be done with it.">
          <dl className="space-y-2.5 text-[13px]">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Description</dt>
              <dd className="mt-0.5 leading-relaxed text-muted">{summary.description || "—"}</dd>
            </div>
            {summary.notes && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-line leading-relaxed text-muted">{summary.notes}</dd>
              </div>
            )}
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">License</dt>
              <dd className="mt-0.5 text-muted">
                <span className="font-medium text-ink">{lic.name ?? "—"}</span>
                {lic.redistribution && <div>Redistribution: {String(lic.redistribution)}</div>}
                {lic.commercial_use && <div>Commercial use: {String(lic.commercial_use)}</div>}
                {lic.terms && <div>{String(lic.terms)}</div>}
                {typeof lic.url === "string" && lic.url && (
                  <a href={lic.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-medium text-accent hover:underline">
                    License / terms <ExternalLink size={12} aria-hidden />
                  </a>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Source</dt>
              <dd className="mt-0.5 space-y-0.5 text-muted">
                {src.name && <div className="font-medium text-ink">{String(src.name)}</div>}
                {src.generator && (
                  <div>
                    Generator: <span className="font-mono text-xs">{String(src.generator)}</span> {src.version ? `v${String(src.version)}` : ""}
                  </div>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                  {typeof src.page === "string" && src.page && (
                    <a href={src.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                      Dataset page <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                  {typeof src.project === "string" && src.project && (
                    <a href={src.project} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                      Project page <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                  {typeof src.doi === "string" && src.doi && (
                    <a href={src.doi} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                      DOI <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                  {typeof src.paper === "string" && src.paper && (
                    <a href={src.paper} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                      Paper <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                </div>
                {typeof src.citation === "string" && src.citation && <p className="mt-2 rounded-lg border border-line bg-surface2 px-3 py-2 text-xs leading-relaxed">{src.citation}</p>}
              </dd>
            </div>
          </dl>
          {prov && (
            <details className="mt-3 rounded-lg border border-line bg-surface2">
              <summary className="cursor-pointer px-3.5 py-2.5 text-xs font-semibold text-ink">Provenance record (PROVENANCE.json)</summary>
              <pre className="scroll-thin max-h-[300px] overflow-auto border-t border-line p-3.5 font-mono text-[11px] leading-relaxed text-muted">{safeJson(prov)}</pre>
            </details>
          )}
        </Panel>

        <div className="space-y-5">
          <Panel title="Reference benchmarks" subtitle="Published values for comparison, stored with the dataset descriptor.">
            {Object.keys(refLabels).length > 0 ? (
              <div>
                <TableWrap>
                  <Thead>
                    <tr>
                      <Th>Label</Th>
                      <Th align="right">Published AUROC</Th>
                      <Th align="right">95% CI</Th>
                    </tr>
                  </Thead>
                  <tbody>
                    {Object.entries(refLabels).map(([label, v]) => (
                      <Tr key={label}>
                        <Td className="font-medium">{labelName(label)}</Td>
                        <Td align="right" className="font-semibold">{fmtNum(v.auroc)}</Td>
                        <Td align="right">{fmtCi(v.ci95)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
                {refSource && <p className="mt-2 text-[12px] leading-relaxed text-muted"><span className="font-medium text-ink">Source:</span> {refSource}</p>}
                {refNote && <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{refNote}</p>}
                {summary.synthetic && <Callout tone="warn" className="mt-3">These published values describe the original MRNet model on real patient data. They cannot be compared with results on this synthetic fixture.</Callout>}
              </div>
            ) : (
              <p className="text-[13px] leading-relaxed text-muted">No published reference benchmarks are stored for this dataset. {summary.synthetic ? "The synthetic fixture has no external benchmark because it is not real patient data." : ""}</p>
            )}
          </Panel>

          <Panel title="Preprocessing preview" subtitle="Default preprocessing parameters shown in the Imaging Workspace “Preprocessed” view. Each experiment logs the values it actually used.">
            {summary.preprocessing_preview ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {Object.entries(summary.preprocessing_preview).map(([k, v]) => (
                  <div key={k} className={typeof v === "object" && v !== null ? "col-span-2" : ""}>
                    <dt className="text-faint">{k.replace(/_/g, " ")}</dt>
                    <dd className="font-mono text-[11px] text-ink">{typeof v === "object" && v !== null ? safeJson(v).replace(/\s+/g, " ") : String(v)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-[13px] text-muted">No preprocessing preview is stored. Run <code className="font-mono text-xs">python -m research.prepare_data</code> to store it.</p>
            )}
          </Panel>

          <Panel title="Integrity issues" subtitle={`${issueCounts.error ?? 0} error(s) · ${issueCounts.warning ?? 0} warning(s) · ${issueCounts.info ?? 0} info message(s)`}>
            {issues.length === 0 ? (
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <CheckCircle2 size={15} className="text-success" aria-hidden /> No integrity issues were recorded.
              </p>
            ) : (
              <ul className="scroll-thin max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                {issues.slice(0, 60).map((it, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs leading-relaxed">
                    <SeverityBadge severity={it.severity} />
                    <span className="min-w-0 flex-1 text-muted">
                      <span className="font-mono text-[10.5px] text-faint">{it.code}</span> {it.message}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {issues.length > 60 && <p className="mt-2 text-[11px] text-muted">Showing the first 60 of {issues.length} issues. Missing planes are expected for a few examinations and are handled with masks.</p>}
            {summary.generated_at && <p className="mt-2 text-[11px] text-faint">Summary generated {fmtDateTime(summary.generated_at)}.</p>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function UnavailableDatasetPanel({ summary, card }: { summary: DatasetSummaryResponse; card: DatasetCard | null }) {
  const s = summary as Extract<DatasetSummaryResponse, { available: false }>;
  const src = s.source ?? card?.source ?? {};
  const lic = s.license ?? card?.license ?? {};
  return (
    <div className="space-y-4">
      <Callout tone="warn" title="Access required — dataset files are not present in this environment" icon={<Lock size={16} aria-hidden />}>
        <p>{s.message ?? card?.status_message ?? "Dataset files were not found. The platform never downloads restricted datasets or accepts data-use agreements on your behalf."}</p>
      </Callout>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="How to add this dataset to a research environment" subtitle="Manual, agreement-respecting steps. Nothing is downloaded automatically.">
          <ol className="list-decimal space-y-2.5 pl-5 text-[13px] leading-relaxed text-muted marker:font-semibold marker:text-ink">
            <li>
              Request access at the official source and accept the data-use agreement there
              {typeof src.page === "string" && src.page ? (
                <>
                  {" "}
                  (
                  <a href={src.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                    {src.name ?? "dataset page"} <ExternalLink size={11} aria-hidden />
                  </a>
                  )
                </>
              ) : null}
              . Access decisions are made by the data owners, not by this platform.
            </li>
            <li>
              Place the extracted files <span className="font-medium text-ink">outside version control</span> at <code className="rounded bg-surface3 px-1 font-mono text-[12px] text-ink">data/raw/MRNet-v1.0</code> with the official layout: <code className="font-mono text-[12px] text-ink">train/</code>, <code className="font-mono text-[12px] text-ink">valid/</code> (and optionally <code className="font-mono text-[12px] text-ink">test/</code>) each containing <code className="font-mono text-[12px] text-ink">axial/</code>, <code className="font-mono text-[12px] text-ink">coronal/</code>, <code className="font-mono text-[12px] text-ink">sagittal/</code> NumPy arrays and the matching <code className="font-mono text-[12px] text-ink">-labels.csv</code> files.
            </li>
            <li>
              Validate files, labels and split disjointness: <code className="rounded bg-surface3 px-1 font-mono text-[12px] text-ink">python -m research.prepare_data --config configs/mrnet.yaml --full</code>
            </li>
            <li>
              Start the backend in the authorized local research environment (<code className="rounded bg-surface3 px-1 font-mono text-[12px] text-ink">ORTHOSCOPE_MODE=research</code> on localhost) and train with <code className="rounded bg-surface3 px-1 font-mono text-[12px] text-ink">python -m research.train --config configs/runs/baseline.yaml</code>.
            </li>
            <li>Never commit images, labels, derived pixel data or trained checkpoints to Git. The repository’s .gitignore excludes data/, experiments/ and model weights.</li>
          </ol>
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-surface2 px-3 py-2.5 text-xs leading-relaxed text-muted">
            <Info size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden /> The public demonstration shows only public-demo datasets such as the synthetic fixture. Restricted datasets and patient images are never served to public requests.
          </p>
        </Panel>
        <Panel title="Dataset details" subtitle="Provenance stored in the dataset descriptor.">
          <dl className="space-y-2.5 text-[13px]">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Description</dt>
              <dd className="mt-0.5 leading-relaxed text-muted">{s.description ?? card?.description ?? "—"}</dd>
            </div>
            {(s.notes ?? card?.notes) && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-line leading-relaxed text-muted">{s.notes ?? card?.notes}</dd>
              </div>
            )}
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">Access</dt>
              <dd className="mt-0.5">
                <Badge tone="amber">{String(s.access ?? card?.access ?? "registration_required").replace(/_/g, " ")}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-faint">License</dt>
              <dd className="mt-0.5 text-muted">
                <span className="font-medium text-ink">{lic.name ?? "—"}</span>
                {lic.redistribution && <div>Redistribution: {String(lic.redistribution)}</div>}
                {lic.commercial_use && <div>Commercial use: {String(lic.commercial_use)}</div>}
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {typeof src.page === "string" && src.page && (
                <a href={src.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  Stanford AIMI dataset page <ExternalLink size={12} aria-hidden />
                </a>
              )}
              {typeof src.project === "string" && src.project && (
                <a href={src.project} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  Project page <ExternalLink size={12} aria-hidden />
                </a>
              )}
              {typeof src.doi === "string" && src.doi && (
                <a href={src.doi} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  Dataset DOI <ExternalLink size={12} aria-hidden />
                </a>
              )}
              {typeof src.paper === "string" && src.paper && (
                <a href={src.paper} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  Original paper <ExternalLink size={12} aria-hidden />
                </a>
              )}
            </div>
          </dl>
        </Panel>
      </div>
    </div>
  );
}

export default function DatasetsPage() {
  usePageView("datasets");
  const datasetsRes = useApi<DatasetsResponse>("/api/datasets");
  const datasets = useMemo(() => datasetsRes.data?.datasets ?? [], [datasetsRes.data]);
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    if (datasets.length === 0) return;
    if (selectedId && datasets.some((d) => d.id === selectedId)) return;
    const firstAvailable = datasets.find((d) => d.status === "available");
    setSelectedId((firstAvailable ?? datasets[0]).id);
  }, [datasets, selectedId]);

  const selectedCard = datasets.find((d) => d.id === selectedId) ?? null;
  const summaryRes = useApi<DatasetSummaryResponse>(selectedId ? `/api/datasets/${encodeURIComponent(selectedId)}/summary` : null);
  const summary = summaryRes.data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Datasets and provenance"
        title="Dataset Explorer"
        subtitle="Inspect authorized orthopedic imaging datasets: label distributions, file integrity, split disjointness, provenance, licensing and per-exam metadata. Restricted datasets are never exposed to public requests."
      />

      {datasetsRes.loading && <LoadingBlock rows={4} label="Loading datasets" />}
      {!datasetsRes.loading && datasetsRes.error && <ErrorPanel error={datasetsRes.error} onRetry={datasetsRes.reload} title="Datasets could not be loaded" />}
      {!datasetsRes.loading && !datasetsRes.error && datasets.length === 0 && (
        <EmptyState icon={<Database size={22} aria-hidden />} title="No datasets are configured" description="Add a dataset descriptor under configs/ and run python -m research.prepare_data." />
      )}

      {datasets.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" role="group" aria-label="Dataset selection">
          {datasets.map((d) => {
            const active = d.id === selectedId;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedId(d.id)}
                aria-pressed={active}
                className={`rounded-xl border px-4 py-3.5 text-left transition-colors ${active ? "border-accent bg-accent-soft card-shadow" : "border-line bg-surface hover:border-line-strong card-shadow"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-snug text-ink">{d.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-muted">
                      {d.id} · v{d.version} · {d.modality} / {d.anatomy}
                    </div>
                  </div>
                  <SyntheticBadge synthetic={d.synthetic} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={d.status} />
                  <Badge tone={d.access === "public_demo" ? "blue" : "amber"}>{d.access.replace(/_/g, " ")}</Badge>
                  {d.counts.total_exams > 0 && <Badge tone="neutral">{fmtInt(d.counts.total_exams)} exams</Badge>}
                </div>
                <p className="mt-2 text-[11.5px] leading-snug text-muted">{d.access_note || (d.synthetic ? "Synthetic development fixture." : "Restricted research dataset.")}</p>
              </button>
            );
          })}
        </div>
      )}

      {selectedId && summaryRes.loading && !summary && (
        <Panel title="Dataset summary">
          <LoadingBlock rows={6} label="Loading dataset summary" />
        </Panel>
      )}
      {selectedId && summaryRes.error && <ErrorPanel error={summaryRes.error} onRetry={summaryRes.reload} title="Dataset summary could not be loaded" />}

      {summary && isAvailable(summary) && <DatasetSummaryView summary={summary} card={selectedCard} />}
      {summary && !isAvailable(summary) && <UnavailableDatasetPanel summary={summary} card={selectedCard} />}

      {selectedCard && !summary && !summaryRes.loading && !summaryRes.error && (
        <Callout tone="warn" title={selectedCard.status_message ?? "Dataset not available"} icon={<TriangleAlert size={16} aria-hidden />}>
          {selectedCard.description}
        </Callout>
      )}
    </div>
  );
}
