"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TextInput } from "@/components/ui/Field";
import { Callout } from "@/components/ui/Callout";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { BodyMap, type BodyView } from "@/components/anatomy/BodyMap";
import {
  coverageDotClass,
  coverageTextClass,
  integrationLabel,
  integrationTextClass,
  kindLabel,
  lateralityLabel,
} from "@/components/anatomy/coverage";
import { useApi, usePageView } from "@/lib/hooks";
import type { AnatomyResponse, AnatomyStructure } from "@/lib/api";
import { fmtInt } from "@/lib/format";

function StructureRow({
  structure,
  active,
  onSelect,
}: {
  structure: AnatomyStructure;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const status = structure.coverage?.status ?? "anatomy_reference_only";
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(structure.id)}
        aria-pressed={active}
        className={clsx(
          "flex w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-[13px] leading-snug transition-colors",
          active ? "border-teal bg-teal-soft text-ink" : "border-transparent text-ink hover:bg-surface2",
        )}
      >
        <span className={clsx("inline-block h-2 w-2 shrink-0 rounded-full", coverageDotClass(status))} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{structure.name}</span>
          <span className="block truncate text-[11px] text-muted">
            {kindLabel(structure.kind)}
            {structure.datasets.length > 0 ? ` · ${structure.datasets.length} dataset${structure.datasets.length === 1 ? "" : "s"}` : ""}
            {structure.models.length > 0 ? ` · ${structure.models.length} model${structure.models.length === 1 ? "" : "s"}` : ""}
          </span>
        </span>
      </button>
    </li>
  );
}

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-4">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">{title}</h3>
      {children}
    </div>
  );
}

export default function AnatomyExplorerPage() {
  usePageView("anatomy");
  const { data, error, loading, reload } = useApi<AnatomyResponse>("/api/anatomy");

  const structures = useMemo(() => data?.structures ?? [], [data]);
  const regions = data?.regions ?? [];
  const statuses = data?.coverage_statuses ?? [];
  const byId = useMemo(() => new Map(structures.map((s) => [s.id, s])), [structures]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<BodyView>("anterior");
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const viewed = useRef<Set<string>>(new Set());

  // Pick a sensible default (and honour ?structure=<id> deep links) once data arrives.
  useEffect(() => {
    if (structures.length === 0) return;
    setSelectedId((prev) => {
      if (prev && byId.has(prev)) return prev;
      try {
        const fromUrl = new URLSearchParams(window.location.search).get("structure");
        if (fromUrl && byId.has(fromUrl)) return fromUrl;
      } catch {
        /* ignore */
      }
      if (byId.has("knee_joint")) return "knee_joint";
      return structures[0].id;
    });
  }, [structures, byId]);

  // Track anatomy_view once per structure opened in this tab (aggregate counter with region + dataset context).
  useEffect(() => {
    if (!selectedId) return;
    const s = byId.get(selectedId);
    if (!s || viewed.current.has(selectedId)) return;
    viewed.current.add(selectedId);
    void import("@/lib/analytics").then((m) =>
      m.track("anatomy_view", "anatomy", { structure: s.id, status: s.coverage?.status ?? "unknown" }, { region: s.region }),
    );
  }, [selectedId, byId]);

  const selected = selectedId ? byId.get(selectedId) : undefined;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return structures.filter((s) => {
      if (regionFilter !== "all" && s.region !== regionFilter) return false;
      if (!q) return true;
      const haystack = [s.name, s.latin_name ?? "", s.id, ...(s.aliases ?? [])].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [structures, query, regionFilter]);

  const grouped = useMemo(() => {
    const regionName = new Map(regions.map((r) => [r.id, r.name]));
    const order = regions.map((r) => r.id);
    for (const s of filtered) if (!order.includes(s.region)) order.push(s.region);
    return order
      .map((rid) => ({ id: rid, name: regionName.get(rid) ?? rid.replace(/_/g, " "), items: filtered.filter((s) => s.region === rid) }))
      .filter((g) => g.items.length > 0);
  }, [filtered, regions]);

  const select = (id: string) => {
    if (!byId.has(id)) return;
    setSelectedId(id);
  };

  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = { all: structures.length };
    for (const s of structures) counts[s.region] = (counts[s.region] ?? 0) + 1;
    return counts;
  }, [structures]);

  return (
    <div>
      <PageHeader
        eyebrow="Anatomical registry"
        title="Anatomy Explorer"
        subtitle="Explore musculoskeletal anatomy and see, for each structure, which research datasets and registered models actually cover it in this deployment. Coverage is computed from installed data and registered models, never assumed."
      />

      {loading && (
        <div className="space-y-4">
          <div className="h-16 rounded border border-line bg-surface px-4 py-3">
            <LoadingBlock rows={2} />
          </div>
          <div className="h-80 rounded border border-line bg-surface px-4 py-3">
            <LoadingBlock rows={7} />
          </div>
        </div>
      )}
      {!loading && error && <ErrorPanel error={error} onRetry={reload} title="The anatomy registry could not be loaded" />}

      {!loading && !error && data && (
        <div className="space-y-5">
          {data.disclaimer && (
            <Callout tone="neutral" title="Research and education only">
              <p>{data.disclaimer}</p>
            </Callout>
          )}

          {structures.length === 0 ? (
            <EmptyState
              title="No anatomical structures are registered"
              description="The anatomy registry (configs/anatomy.json) is empty or could not be read. No coverage is shown."
            />
          ) : (
            <>
              {/* Coverage summary strip */}
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-5">
                {[
                  { label: "Structures indexed", value: data.stats?.structures ?? structures.length, hint: `${data.stats?.regions ?? regions.length} body regions` },
                  { label: "Research imaging installed", value: data.stats?.with_research_imaging ?? 0, hint: "Synthetic fixture counts as installed and is labelled" },
                  { label: "Registered models", value: data.stats?.with_models ?? 0, hint: "Knee MRI models only, synthetic-trained" },
                  { label: "Adapter implemented, no data", value: data.stats?.with_adapter ?? 0, hint: "Data must be requested from the owners" },
                  { label: "Reference only", value: Math.max(0, structures.length - (data.stats?.with_research_imaging ?? 0) - (data.stats?.with_models ?? 0) - (data.stats?.with_adapter ?? 0)), hint: "No dataset or model in this deployment" },
                ].map((item) => (
                  <div key={item.label} className="bg-surface px-4 py-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{item.label}</dt>
                    <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(item.value)}</dd>
                    <dd className="mt-1.5 text-[11px] leading-snug text-muted">{item.hint}</dd>
                  </div>
                ))}
              </dl>

              <div className="grid gap-5 lg:grid-cols-12">
                {/* Left: schematic map + legend */}
                <div className="space-y-5 lg:col-span-4 xl:col-span-3">
                  <Panel
                    title="Body map"
                    subtitle="Schematic navigation map. Shapes are simplified and are not an anatomical atlas or a medical reference."
                    padded={false}
                  >
                    <div className="space-y-4 px-4 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <SegmentedTabs
                          ariaLabel="Body view"
                          size="sm"
                          value={view}
                          onChange={(id) => setView(id as BodyView)}
                          tabs={[
                            { id: "anterior", label: "Anterior" },
                            { id: "posterior", label: "Posterior" },
                          ]}
                        />
                        <span className="text-[11px] text-muted">Select a marker</span>
                      </div>

                      <BodyMap structures={structures} selectedId={selectedId} onSelect={select} view={view} regionFilter={regionFilter} />

                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Region filter</div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRegionFilter("all")}
                            aria-pressed={regionFilter === "all"}
                            className={clsx(
                              "rounded border px-2 py-1 text-xs",
                              regionFilter === "all" ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink",
                            )}
                          >
                            All <span className="tnum font-mono text-[10px] text-faint">{regionCounts.all ?? 0}</span>
                          </button>
                          {regions.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setRegionFilter(regionFilter === r.id ? "all" : r.id)}
                              aria-pressed={regionFilter === r.id}
                              title={r.description}
                              className={clsx(
                                "rounded border px-2 py-1 text-xs",
                                regionFilter === r.id ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink",
                              )}
                            >
                              {r.name} <span className="tnum font-mono text-[10px] text-faint">{regionCounts[r.id] ?? 0}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </Panel>

                  <Panel title="Coverage statuses" subtitle="Every structure carries one of these labels. They describe this deployment, not clinical capability.">
                    <ul className="space-y-2.5">
                      {statuses.map((st) => (
                        <li key={st.id} className="flex gap-2.5">
                          <span className={clsx("mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full", coverageDotClass(st.id))} aria-hidden />
                          <div className="min-w-0">
                            <div className={clsx("text-[12px] font-semibold leading-snug", coverageTextClass(st.id))}>{st.label}</div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{st.description}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                      Soft-tissue entries (tendons, ligaments, cartilage, menisci, intervertebral discs) are not drawn on the schematic map. Select them from the structure index.
                    </p>
                  </Panel>
                </div>

                {/* Middle: structure index */}
                <div className="lg:col-span-4 xl:col-span-3">
                  <Panel
                    title="Structure index"
                    subtitle={`${filtered.length} of ${structures.length} structures shown`}
                    padded={false}
                    className="lg:sticky lg:top-4"
                  >
                    <div className="border-b border-line px-3 py-2.5">
                      <label htmlFor="anatomy-search" className="sr-only">
                        Search anatomical structures
                      </label>
                      <TextInput
                        id="anatomy-search"
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search name or alias (for example: knee, wrist, C1)"
                        autoComplete="off"
                      />
                    </div>
                    {grouped.length === 0 ? (
                      <div className="px-4 py-6 text-[13px] text-muted">
                        No structure matches “{query}”.{" "}
                        <button type="button" className="text-accent underline" onClick={() => { setQuery(""); setRegionFilter("all"); }}>
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      <div className="scroll-thin max-h-[560px] overflow-y-auto">
                        {grouped.map((g) => (
                          <div key={g.id}>
                            <div className="border-b border-line bg-surface2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                              {g.name}
                            </div>
                            <ul className="divide-y divide-line">
                              {g.items.map((s) => (
                                <StructureRow key={s.id} structure={s} active={s.id === selectedId} onSelect={select} />
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </Panel>
                </div>

                {/* Right: selected structure detail */}
                <div className="lg:col-span-4 xl:col-span-6">
                  {!selected ? (
                    <Panel title="Structure detail">
                      <EmptyState title="Select a structure" description="Choose a marker on the body map or a row in the structure index to see its coverage, linked datasets and models." />
                    </Panel>
                  ) : (
                    <Panel padded={false}>
                      <div className="space-y-4 px-4 py-4 sm:px-5">
                        <header>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] uppercase tracking-[0.1em] text-faint">
                            <span className="text-teal">{kindLabel(selected.kind)}</span>
                            {lateralityLabel(selected.laterality) && (
                              <>
                                <span aria-hidden>·</span>
                                <span className="normal-case tracking-normal">{lateralityLabel(selected.laterality)}</span>
                              </>
                            )}
                            <span aria-hidden>·</span>
                            <span className="normal-case tracking-normal">{regions.find((r) => r.id === selected.region)?.name ?? selected.region}</span>
                          </div>
                          <h2 className="mt-1.5 font-display text-[26px] leading-tight text-ink">{selected.name}</h2>
                          {selected.latin_name && <p className="mt-0.5 text-sm italic text-muted">{selected.latin_name}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-faint">
                            <span>id: {selected.id}</span>
                            {selected.aliases.length > 0 && <span>· aliases: {selected.aliases.join(", ")}</span>}
                          </div>
                        </header>

                        <div className="rounded border border-line bg-surface2 px-3.5 py-3">
                          <div className={clsx("flex items-center gap-2 text-[13px] font-semibold", coverageTextClass(selected.coverage?.status ?? ""))}>
                            <span className={clsx("inline-block h-2 w-2 rounded-full", coverageDotClass(selected.coverage?.status ?? ""))} aria-hidden />
                            {selected.coverage?.label ?? "Coverage unknown"}
                          </div>
                          <p className="mt-1 text-[13px] leading-relaxed text-muted">{selected.coverage?.summary}</p>
                        </div>

                        {selected.description && <p className="text-sm leading-relaxed text-ink">{selected.description}</p>}

                        <DetailBlock title="Linked datasets">
                          {selected.datasets.length === 0 ? (
                            <p className="text-[13px] leading-relaxed text-muted">
                              No dataset in the registry covers this structure. The entry is listed for anatomical orientation only.
                            </p>
                          ) : (
                            <ul className="divide-y divide-line rounded border border-line">
                              {selected.datasets.map((d) => (
                                <li key={d.dataset_id} className="px-3 py-2.5">
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                    <div className="min-w-0">
                                      <div className="text-[13px] font-medium text-ink">{d.name}</div>
                                      <div className="font-mono text-[11px] text-faint">
                                        {d.dataset_id} · {d.modality} · {(d.task_types ?? []).join(", ").replace(/_/g, " ")}
                                      </div>
                                    </div>
                                    <div className="text-right">
                                      <div className={clsx("text-[12px] font-medium", integrationTextClass(d.integration_status))}>{integrationLabel(d.integration_status)}</div>
                                      <div className="text-[11px] text-muted">
                                        {d.installed ? (d.synthetic_fixture ? "Installed as synthetic fixture — no patient data" : "Installed locally in the research environment") : "Not installed in this deployment"}
                                      </div>
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-2 text-[11px] leading-relaxed text-muted">
                            Dataset status comes from the <Link href="/datasets" className="text-accent hover:underline">Dataset Library</Link> registry. Restricted data is never downloaded automatically.
                          </p>
                        </DetailBlock>

                        <DetailBlock title="Registered research models">
                          {selected.models.length === 0 ? (
                            <p className="text-[13px] leading-relaxed text-muted">No registered research model targets this structure.</p>
                          ) : (
                            <ul className="divide-y divide-line rounded border border-line">
                              {selected.models.map((m) => (
                                <li key={`${m.model_id}-${m.version}-${m.run_id}`} className="px-3 py-2.5">
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                    <div className="min-w-0">
                                      <div className="text-[13px] font-medium text-ink">
                                        <span className="font-mono">{m.model_id}</span> <span className="font-mono text-xs text-muted">{m.version}</span>
                                        {m.name ? ` · ${m.name}` : ""}
                                      </div>
                                      <div className="font-mono text-[11px] text-faint">
                                        {m.architecture} · {m.task_type.replace(/_/g, " ")}
                                        {m.synthetic ? " · trained on synthetic data" : ""}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 text-xs">
                                      <Link href="/registry" className="text-accent hover:underline">Model registry</Link>
                                      <Link href={`/experiments/${encodeURIComponent(m.run_id)}`} className="text-accent hover:underline">Experiment {m.run_id}</Link>
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                          {selected.models.length > 0 && (
                            <p className="mt-2 text-[11px] leading-relaxed text-muted">
                              These models are knee MRI multi-label classifiers trained on the synthetic MRNet-format fixture. Their scores are software checks, not evidence about real MRI. See the <Link href="/validation" className="text-accent hover:underline">Validation</Link> page for limits.
                            </p>
                          )}
                        </DetailBlock>

                        {selected.example_cases.length > 0 && (
                          <DetailBlock title="Example cases">
                            <ul className="space-y-1.5">
                              {selected.example_cases.map((c) => (
                                <li key={c.case_id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                                  <span>
                                    <span className="font-mono text-xs text-ink">{c.case_id}</span>
                                    {c.label ? <span className="text-muted"> · label: {c.label}</span> : null}
                                    {(c.synthetic ?? false) && <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-warn">synthetic</span>}
                                  </span>
                                  <Link href={`/workspace?case=${encodeURIComponent(c.case_id)}`} className="text-accent hover:underline">
                                    Open in Imaging Workspace
                                  </Link>
                                </li>
                              ))}
                            </ul>
                            <p className="mt-2 text-[11px] leading-relaxed text-muted">
                              Example cases come only from installed public demonstration data. They are computer-generated phantom scans for software testing.
                            </p>
                          </DetailBlock>
                        )}

                        {selected.scientific_background && selected.scientific_background !== selected.description && (
                          <DetailBlock title="Scientific background">
                            <p className="text-[13px] leading-relaxed text-ink">{selected.scientific_background}</p>
                          </DetailBlock>
                        )}

                        {selected.limitations && (
                          <DetailBlock title="Limitations">
                            <p className="text-[13px] leading-relaxed text-muted">{selected.limitations}</p>
                          </DetailBlock>
                        )}

                        {selected.related.length > 0 && (
                          <DetailBlock title="Related structures">
                            <div className="flex flex-wrap gap-1.5">
                              {selected.related
                                .map((rid) => byId.get(rid))
                                .filter((r): r is AnatomyStructure => Boolean(r))
                                .map((r) => (
                                  <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => select(r.id)}
                                    className="rounded border border-line px-2 py-1 text-xs text-ink hover:border-teal hover:bg-teal-soft"
                                  >
                                    {r.name}
                                  </button>
                                ))}
                            </div>
                          </DetailBlock>
                        )}
                      </div>
                    </Panel>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
