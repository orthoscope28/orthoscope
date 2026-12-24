"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ArrowUpRight, ZoomIn, ZoomOut } from "lucide-react";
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
import { isStaticEducation } from "@/lib/api";
import type { AnatomyResponse, AnatomyStructure } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { atlasKindText } from "@/lib/atlas";
import { chooseStructure, digit, scoreStructure, type AtlasLinkEntry } from "@/lib/atlasLinks";
import { viewsForStructure, type StructureViews } from "@/lib/anatomyViews";
import { ANATOMY_EDUCATION_DISCLAIMER, educationFor } from "@/lib/anatomyEducation";
import { REFERENCE_STRUCTURE_IDS, referenceImagesForStructure } from "@/lib/referenceImages";

// Inlined at build time: false in the default public static build, so atlas
// loading and atlas-only copy are removed from that build.
const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

function StructureRow({
  structure,
  active,
  views,
  onSelect,
}: {
  structure: AnatomyStructure;
  active: boolean;
  views: StructureViews;
  onSelect: (id: string) => void;
}) {
  const status = structure.coverage?.status ?? "anatomy_reference_only";
  const refs = referenceImagesForStructure(structure.id);
  const baseLabels = views.labels.filter((label) => label !== "Reference only");
  const labels = [...baseLabels, ...refs.modalityLabels.filter((label) => !baseLabels.includes(label))];
  const hasAnyView = views.hasView || labels.length > 0;
  const summary = labels.length > 0 ? labels.join(" · ") : "Reference only";
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(structure.id)}
        aria-pressed={active}
        className={clsx(
          "flex min-h-11 w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal",
          active ? "border-teal bg-teal-soft text-ink" : "border-transparent text-ink hover:bg-surface2",
        )}
      >
        <span
          className={clsx("inline-block h-2 w-2 shrink-0 rounded-full", hasAnyView ? "bg-teal" : coverageDotClass(status))}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{structure.name}</span>
          <span className="block truncate text-[11px] text-muted">
            {kindLabel(structure.kind)} · {summary}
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
  const staticMode = isStaticEducation();
  usePageView("anatomy");
  const { data, error, loading, reload } = useApi<AnatomyResponse>("/api/anatomy");

  const structures = useMemo(() => {
    const raw = data?.structures ?? [];
    // Add each structure's common name (from the education notes) to its search aliases.
    return raw.map((s) => {
      const common = educationFor(s.id)?.common_name;
      if (!common || s.aliases.includes(common)) return s;
      return { ...s, aliases: [...s.aliases, common] };
    });
  }, [data]);
  const regions = useMemo(() => data?.regions ?? [], [data]);
  const statuses = data?.coverage_statuses ?? [];
  const byId = useMemo(() => new Map(structures.map((s) => [s.id, s])), [structures]);

  // The atlas manifest is a separate owner-preview layer. It is fetched only when
  // this build enables the atlas (full app, or a static preview build with the switch).
  const [atlasEntries, setAtlasEntries] = useState<AtlasLinkEntry[]>([]);
  const [atlasStatus, setAtlasStatus] = useState<"off" | "loading" | "ready" | "error">(ATLAS_ENABLED ? "loading" : "off");
  useEffect(() => {
    if (!ATLAS_ENABLED) {
      setAtlasEntries([]);
      setAtlasStatus("off");
      return;
    }
    const controller = new AbortController();
    setAtlasStatus("loading");
    import("@/lib/atlas")
      .then(({ fetchAtlasManifest }) => fetchAtlasManifest(controller.signal))
      .then(({ entries }) => {
        if (controller.signal.aborted) return;
        setAtlasEntries(entries.map((e) => ({ id: e.id, title: e.title, kind: e.kind, structures: e.structures })));
        setAtlasStatus("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAtlasEntries([]);
        setAtlasStatus("error");
      });
    return () => controller.abort();
  }, []);

  const [explicitId, setExplicitId] = useState<string | null>(null);
  const [view, setView] = useState<BodyView>("anterior");
  const [mapZoom, setMapZoom] = useState(1);
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [hasViewOnly, setHasViewOnly] = useState(false);
  const initialised = useRef(false);
  const [urlReady, setUrlReady] = useState(false);
  const viewed = useRef<Set<string>>(new Set());

  // Restore search, region and selection from the URL once data arrives; default to the knee joint only
  // when no filter or query asks for something else.
  useEffect(() => {
    if (structures.length === 0 || initialised.current) return;
    initialised.current = true;
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      params = new URLSearchParams();
    }
    const q = (params.get("q") ?? "").slice(0, 80);
    const region = params.get("region") ?? "all";
    const onlyViews = params.get("has_view") === "1";
    const fromUrl = params.get("structure");
    if (q) setQuery(q);
    if (region !== "all" && regions.some((r) => r.id === region)) setRegionFilter(region);
    if (onlyViews) setHasViewOnly(true);
    if (fromUrl && byId.has(fromUrl)) setExplicitId(fromUrl);
    else if (!q && region === "all" && !onlyViews && byId.has("knee_joint")) setExplicitId("knee_joint");
    // Batch the parsed URL state with this flag so the URL-sync effect below never
    // writes a default selection over a deep link (for example ?q=wrist).
    setUrlReady(true);
  }, [structures, byId, regions]);

  const viewsById = useMemo(() => {
    const map = new Map<string, StructureViews>();
    for (const s of structures) map.set(s.id, viewsForStructure(s, atlasEntries));
    return map;
  }, [structures, atlasEntries]);

  const referenceIds = useMemo(() => REFERENCE_STRUCTURE_IDS, []);
  const withViewCount = useMemo(
    () => structures.reduce((n, s) => n + (viewsById.get(s.id)?.hasView || referenceIds.has(s.id) ? 1 : 0), 0),
    [structures, viewsById, referenceIds],
  );

  // Region filter first, then rank. Keeps an explicit selection only while it is still a match;
  // clears the selection when nothing matches. The default knee is only an initial explicit pick.
  const pool = useMemo(
    () => (hasViewOnly ? structures.filter((s) => viewsById.get(s.id)?.hasView || referenceIds.has(s.id)) : structures),
    [structures, hasViewOnly, viewsById, referenceIds],
  );
  const { matches, selected } = useMemo(
    () => chooseStructure(pool, query, explicitId, regionFilter),
    [pool, query, explicitId, regionFilter],
  );
  const selectedId = selected?.id ?? null;

  // Keep the URL in step so Back from a viewer or a reload restores the same search and selection.
  useEffect(() => {
    if (!urlReady) return;
    try {
      const url = new URL(window.location.href);
      if (selectedId) url.searchParams.set("structure", selectedId);
      else url.searchParams.delete("structure");
      if (query.trim()) url.searchParams.set("q", query.trim());
      else url.searchParams.delete("q");
      if (regionFilter !== "all") url.searchParams.set("region", regionFilter);
      else url.searchParams.delete("region");
      if (hasViewOnly) url.searchParams.set("has_view", "1");
      else url.searchParams.delete("has_view");
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* history unavailable in some embedded views */
    }
  }, [selectedId, query, regionFilter, hasViewOnly, urlReady]);

  useEffect(() => {
    const onPop = () => {
      try {
        const p = new URLSearchParams(window.location.search);
        setQuery(p.get("q") ?? "");
        const region = p.get("region") ?? "all";
        setRegionFilter(region);
        setHasViewOnly(p.get("has_view") === "1");
        const st = p.get("structure");
        setExplicitId(st && byId.has(st) ? st : null);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [byId]);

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

  const grouped = useMemo(() => {
    const regionName = new Map(regions.map((r) => [r.id, r.name]));
    const order = regions.map((r) => r.id);
    for (const s of matches) if (!order.includes(s.region)) order.push(s.region);
    return order
      .map((rid) => ({ id: rid, name: regionName.get(rid) ?? rid.replace(/_/g, " "), items: matches.filter((s) => s.region === rid) }))
      .filter((g) => g.items.length > 0);
  }, [matches, regions]);

  const selectExplicit = (id: string) => {
    if (!byId.has(id)) return;
    setExplicitId(id);
  };

  // A marker or related-item pick wins. If it conflicts with the current query, region or
  // "Has a view" filter, clear only the conflicting filter so the pick is visible.
  const selectFromMap = (id: string) => {
    const s = byId.get(id);
    if (!s) return;
    setQuery((prev) => (prev.trim() && scoreStructure(s, prev) === 0 ? "" : prev));
    setRegionFilter((prev) => (prev !== "all" && s.region !== prev ? "all" : prev));
    setHasViewOnly((prev) => (prev && !(viewsById.get(id)?.hasView || referenceIds.has(id)) ? false : prev));
    setExplicitId(id);
  };

  const clearFilters = () => {
    setQuery("");
    setRegionFilter("all");
    setHasViewOnly(false);
    setExplicitId(byId.has("knee_joint") ? "knee_joint" : null);
  };

  const showViewableExamples = () => {
    setQuery("");
    setRegionFilter("all");
    setHasViewOnly(true);
    setExplicitId(byId.has("knee_joint") ? "knee_joint" : null);
  };

  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = { all: structures.length };
    for (const s of structures) counts[s.region] = (counts[s.region] ?? 0) + 1;
    return counts;
  }, [structures]);

  const selectedEducation = selected ? educationFor(selected.id) : null;
  const selectedViews = selected ? viewsById.get(selected.id) : undefined;
  const atlasViews = selectedViews?.atlas ?? [];
  const kneeViews = selected?.example_cases ?? [];
  const selectedReferences = selected
    ? referenceImagesForStructure(selected.id)
    : { images: [], stacks: [], modalityLabels: [] };
  const hasSelectedReference = selectedReferences.images.length + selectedReferences.stacks.length > 0;
  const selectedLabels = (() => {
    const base = (selectedViews?.labels ?? []).filter((label) => label !== "Reference only");
    const merged = [...base];
    for (const label of selectedReferences.modalityLabels) if (!merged.includes(label)) merged.push(label);
    return merged.length > 0 ? merged : ["Reference only"];
  })();
  const queryDigit = digit(query);
  const orderedAtlasViews = [...atlasViews].sort((a, b) => Number(b.id === queryDigit) - Number(a.id === queryDigit));
  const checkingViews =
    ATLAS_ENABLED && atlasStatus === "loading" && atlasViews.length === 0 && kneeViews.length === 0 && !hasSelectedReference;

  return (
    <div>
      <PageHeader
        eyebrow="Anatomy explorer"
        title="Explore bones, joints and soft tissues"
        subtitle={
          structures.length > 0
            ? `${structures.length} structures across ${regions.length} body regions. ${withViewCount} of ${structures.length} have a viewable example in this edition: simulated knee MRI, public reference X-rays/CT/MRI${ATLAS_ENABLED ? ", and atlas entries" : ""}. Use the body map, search by common or scientific name, or turn on the Available imaging filter. Research registry details stay folded under Research details.`
            : "Search musculoskeletal structures by common or scientific name, use the body map and see which structures have viewable imaging. Coverage comes from installed data, never assumed."
        }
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

          {structures.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-teal/40 bg-teal-soft/40 px-3.5 py-2.5">
              <p className="text-[12.5px] leading-relaxed text-ink">
                <span className="font-semibold">{withViewCount} of {structures.length} structures</span> have a viewable example in this edition.
                Simulated knee MRI is the model exercise; public reference X-rays, CT stacks and MRI slices are normal-anatomy examples, not reviewed here.
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={showViewableExamples}
                  aria-pressed={hasViewOnly}
                  id="anatomy-available-banner"
                  className={clsx(
                    "inline-flex min-h-10 items-center gap-1.5 rounded border px-3 text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                    hasViewOnly ? "border-ink bg-ink text-bg" : "border-teal bg-surface text-ink hover:border-ink",
                  )}
                >
                  Available imaging ({withViewCount})
                </button>
                <Link
                  href="/reference"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded border border-line bg-surface px-3 text-[12.5px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  Reference images <ArrowUpRight size={12} aria-hidden />
                </Link>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-10 items-center rounded border border-line bg-surface px-3 text-[12.5px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  Show all structures
                </button>
              </div>
            </div>
          )}

          {structures.length === 0 ? (
            <EmptyState
              title="No anatomical structures are registered"
              description="The anatomy registry (configs/anatomy.json) is empty or could not be read. No coverage is shown."
            />
          ) : (
            <>
              {/* Registry counts sit behind a closed disclosure; viewable examples are listed first. */}
              <details className="rounded border border-line bg-surface" id="anatomy-research-details">
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                  <span>Research details</span>
                  <span className="text-[11.5px] font-normal text-muted">
                    Coverage counts, installed datasets &amp; registered models
                  </span>
                </summary>
                <div className="border-t border-line px-4 py-4">
                  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-5">
                    {[
                      { label: "Structures indexed", value: data.stats?.structures ?? structures.length, hint: `${data.stats?.regions ?? regions.length} body regions` },
                      { label: "Research imaging installed", value: data.stats?.with_research_imaging ?? 0, hint: "A synthetic fixture counts as installed and is labelled" },
                      { label: "Registered models", value: data.stats?.with_models ?? 0, hint: "Knee MRI models only, synthetic-trained" },
                      { label: "Adapter implemented, no data", value: data.stats?.with_adapter ?? 0, hint: "Data must be requested from the owners" },
                      {
                        label: "Reference only (registry)",
                        value: Math.max(0, structures.length - (data.stats?.with_research_imaging ?? 0) - (data.stats?.with_models ?? 0) - (data.stats?.with_adapter ?? 0)),
                        hint: "No research dataset or model registered for this deployment",
                      },
                    ].map((item) => (
                      <div key={item.label} className="bg-surface px-4 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{item.label}</dt>
                        <dd className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{fmtInt(item.value)}</dd>
                        <dd className="mt-1.5 text-[11px] leading-snug text-muted">{item.hint}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                    These counts describe the research registry, adapters and models. They are separate from the viewable examples
                    listed in the structure index ({withViewCount} of {structures.length} structures have a view in this edition).
                    {ATLAS_ENABLED
                      ? " CT slices and bone models come from the separate Slice atlas (private preview data and shape models); simulated MRI cases are the synthetic knee exercise. Public reference X-rays, CT stacks and MRI slices are listed on the Reference images page."
                      : " Simulated MRI cases are the synthetic knee exercise. Public reference X-rays, CT stacks and MRI slices are listed on the Reference images page; no CT volume or bone-model layer is included in this build."}
                  </p>
                </div>
              </details>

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

                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setMapZoom((z) => Math.max(1, Number((z - 0.2).toFixed(1))))}
                          disabled={mapZoom <= 1}
                          aria-label="Zoom body map out"
                          className="inline-flex h-9 w-9 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                        >
                          <ZoomOut size={15} aria-hidden />
                        </button>
                        <span className="w-10 text-center font-mono text-[10.5px] text-muted">{Math.round(mapZoom * 100)}%</span>
                        <button
                          type="button"
                          onClick={() => setMapZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(1))))}
                          disabled={mapZoom >= 1.8}
                          aria-label="Zoom body map in"
                          className="inline-flex h-9 w-9 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                        >
                          <ZoomIn size={15} aria-hidden />
                        </button>
                        {mapZoom !== 1 && (
                          <button
                            type="button"
                            onClick={() => setMapZoom(1)}
                            className="h-9 rounded border border-line bg-surface px-2 text-[11px] text-muted hover:text-ink"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <div className={clsx("overflow-auto", mapZoom > 1 && "max-h-[560px] rounded border border-line bg-surface2/40 p-2")}>
                        <div style={{ transform: `scale(${mapZoom})`, transformOrigin: "top center" }}>
                          <BodyMap structures={structures} selectedId={selectedId} onSelect={selectFromMap} view={view} regionFilter={regionFilter} />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Region filter</div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRegionFilter("all")}
                            aria-pressed={regionFilter === "all"}
                            className={clsx(
                              "min-h-11 rounded border px-2.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                              regionFilter === "all" ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink",
                            )}
                          >
                            All <span className="tnum font-mono text-[10px] text-muted">{regionCounts.all ?? 0}</span>
                          </button>
                          {regions.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setRegionFilter(regionFilter === r.id ? "all" : r.id)}
                              aria-pressed={regionFilter === r.id}
                              title={r.description}
                              className={clsx(
                                "min-h-11 rounded border px-2.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                                regionFilter === r.id ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink",
                              )}
                            >
                              {r.name} <span className="tnum font-mono text-[10px] text-muted">{regionCounts[r.id] ?? 0}</span>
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
                    subtitle={`${matches.length} of ${structures.length} structures shown${hasViewOnly ? " · has a view" : ""}`}
                    padded={false}
                    className="lg:sticky lg:top-4"
                  >
                    <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                      <div className="min-w-0 flex-1">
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
                      <button
                        type="button"
                        id="anatomy-has-view"
                        onClick={() => setHasViewOnly((v) => !v)}
                        aria-pressed={hasViewOnly}
                        title="Show only structures with a viewable example"
                        className={clsx(
                          "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                          hasViewOnly ? "border-teal bg-teal-soft text-ink" : "border-line-strong bg-surface text-muted hover:border-ink hover:text-ink",
                        )}
                      >
                        Available imaging <span className="tnum font-mono text-[10px] text-faint">{withViewCount}</span>
                      </button>
                    </div>
                    {grouped.length === 0 ? (
                      <div className="px-4 py-6 text-[13px] text-muted">
                        {query.trim() || regionFilter !== "all" || hasViewOnly
                          ? `No structure matches${query.trim() ? ` “${query.trim()}”` : ""}${regionFilter !== "all" ? " in this region" : ""}${hasViewOnly ? " with a view" : ""}.`
                          : "No structures are listed."}{" "}
                        <button type="button" className="inline-flex min-h-11 items-center text-accent underline" onClick={clearFilters}>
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
                                <StructureRow
                                  key={s.id}
                                  structure={s}
                                  active={s.id === selectedId}
                                  views={viewsById.get(s.id) ?? viewsForStructure(s, atlasEntries)}
                                  onSelect={selectExplicit}
                                />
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
                      <EmptyState
                        title={query.trim() || regionFilter !== "all" || hasViewOnly ? "No matching structure" : "Select a structure"}
                        description={
                          query.trim() || regionFilter !== "all" || hasViewOnly
                            ? "No structure matches the current search and filters. Clear the filters or choose an example that has a view."
                            : "Choose a marker on the body map or a row in the structure index to see its viewable examples, coverage, linked datasets and models."
                        }
                      />
                      {(query.trim() || regionFilter !== "all" || hasViewOnly) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex min-h-11 items-center rounded border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                          >
                            Clear filters
                          </button>
                          <button
                            type="button"
                            onClick={showViewableExamples}
                            className="inline-flex min-h-11 items-center rounded border border-teal bg-teal-soft px-3 text-[13px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                          >
                            Show examples with a view
                          </button>
                        </div>
                      )}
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

                        {/* Viewable examples come first; research registry details are folded below. */}
                        <section aria-labelledby="anatomy-views-heading" className="rounded border border-line bg-surface2 px-3.5 py-3" id="anatomy-views">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 id="anatomy-views-heading" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                              Available views
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedLabels.map((label) => (
                                <span
                                  key={label}
                                  className={clsx(
                                    "rounded border px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.02em]",
                                    label === "Reference only" ? "border-line bg-surface text-muted" : "border-teal/60 bg-teal-soft text-ink",
                                  )}
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                          </div>

                          {checkingViews ? (
                            <p role="status" className="mt-2 text-[13px] text-muted">
                              Checking for a viewable example…
                            </p>
                          ) : orderedAtlasViews.length === 0 && kneeViews.length === 0 && !hasSelectedReference ? (
                            <div className="mt-2 space-y-2">
                              <p className="text-[13px] leading-relaxed text-muted">
                                <span className="font-semibold text-ink">Reference only.</span>{" "}
                                {ATLAS_ENABLED ? "No CT volume, bone model, simulated MRI case or linked public reference image" : "No simulated MRI case or linked public reference image"} in this edition
                                covers {selected.name} yet. The entry is listed for anatomical orientation.
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={showViewableExamples}
                                  className="inline-flex min-h-11 items-center rounded border border-teal bg-surface px-3 text-[12.5px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                                >
                                  Show examples with a view
                                </button>
                                <Link
                                  href="/reference"
                                  className="inline-flex min-h-11 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline"
                                >
                                  Browse reference images <ArrowUpRight size={12} aria-hidden />
                                </Link>
                                {ATLAS_ENABLED && (
                                  <Link
                                    href="/atlas"
                                    className="inline-flex min-h-11 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline"
                                  >
                                    Open the Slice atlas <ArrowUpRight size={12} aria-hidden />
                                  </Link>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              {(orderedAtlasViews.length > 0 || kneeViews.length > 0 || hasSelectedReference) && (
                                <ul className="mt-2 divide-y divide-line">
                                  {ATLAS_ENABLED && orderedAtlasViews.map((entry) => (
                                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-1">
                                      <div className="min-w-0">
                                        <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.02em] text-teal">
                                          {atlasKindText(entry.kind)}
                                        </span>
                                        <span className="ml-2 text-[13px] font-medium text-ink">{entry.title}</span>
                                        {queryDigit === entry.id && <span className="ml-2 text-[11px] text-muted">matches your search</span>}
                                      </div>
                                      <Link
                                        href={`/atlas/?study=${encodeURIComponent(entry.id)}`}
                                        aria-label={`Open ${entry.title} in the Slice atlas`}
                                        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent hover:underline"
                                      >
                                        {entry.kind === "ct" ? "Open CT" : "Open bone model"} <ArrowUpRight size={12} aria-hidden />
                                      </Link>
                                    </li>
                                  ))}
                                  {kneeViews.map((c) => (
                                    <li key={c.case_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-1">
                                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.02em] text-warn">
                                          Simulated MRI
                                        </span>
                                        <span className="text-[13px] font-medium text-ink">
                                          {c.exam_id ? `Case ${c.exam_id}` : "Knee example"}
                                          {c.split ? ` · ${c.split} split` : ""}
                                        </span>
                                        {c.synthetic && <span className="font-mono text-[10px] uppercase tracking-wide text-warn">synthetic</span>}
                                      </div>
                                      <Link
                                        href={`/workspace?case=${encodeURIComponent(c.case_id)}`}
                                        aria-label={`Open simulated knee MRI case ${c.exam_id ?? ""} in the workspace`}
                                        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent hover:underline"
                                      >
                                        Open case in workspace <ArrowUpRight size={12} aria-hidden />
                                      </Link>
                                    </li>
                                  ))}
                                  {selectedReferences.stacks.map((stack) => (
                                    <li key={stack.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-1">
                                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.02em] text-teal">
                                          {stack.modality} stack
                                        </span>
                                        <span className="text-[13px] font-medium text-ink">{stack.title}</span>
                                        <span className="text-[11px] text-muted">
                                          {stack.sliceCount} axial slices · {stack.license}
                                        </span>
                                      </div>
                                      <Link
                                        href={`/reference?stack=${encodeURIComponent(stack.id)}`}
                                        aria-label={`Open ${stack.title} in Reference images`}
                                        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent hover:underline"
                                      >
                                        Open CT stack <ArrowUpRight size={12} aria-hidden />
                                      </Link>
                                    </li>
                                  ))}
                                  {selectedReferences.images.map((image) => (
                                    <li key={image.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-1">
                                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                        <span
                                          className={clsx(
                                            "rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.02em]",
                                            image.modality === "MRI" ? "text-warn" : "text-teal",
                                          )}
                                        >
                                          {image.modality} reference
                                        </span>
                                        <span className="text-[13px] font-medium text-ink">
                                          {image.title} · {image.subtitle}
                                        </span>
                                        <span className="text-[11px] text-muted">{image.license}</span>
                                      </div>
                                      <Link
                                        href={`/reference?image=${encodeURIComponent(image.id)}`}
                                        aria-label={`Open ${image.title} ${image.subtitle} in Reference images`}
                                        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent hover:underline"
                                      >
                                        Open reference image <ArrowUpRight size={12} aria-hidden />
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {kneeViews.length > 0 && (
                                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2 text-[11.5px] leading-relaxed text-muted">
                                  <span>Computer-generated knee MRI phantom — no patient data. Heatmaps exist only in this synthetic exercise.</span>
                                  <Link href="/workspace?tour=1" className="inline-flex min-h-11 items-center gap-1 font-medium text-accent hover:underline">
                                    Start the guided knee tour <ArrowUpRight size={12} aria-hidden />
                                  </Link>
                                </div>
                              )}
                              {hasSelectedReference && (
                                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                                  Public reference images come from Wikimedia Commons (CC0 1.0 or CC BY-SA 4.0). Each opens on the{" "}
                                  <Link href="/reference" className="font-medium text-accent hover:underline">
                                    Reference images
                                  </Link>{" "}
                                  page with its author, source and caveats. They are separate from the simulated knee exercise and not medically
                                  reviewed here.
                                </p>
                              )}
                              {ATLAS_ENABLED && orderedAtlasViews.length > 0 && (
                                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                                  {orderedAtlasViews.some((e) => e.kind === "ct")
                                    ? "CT slices are public reference volumes, shown 8-bit with no HU values or measurements. "
                                    : ""}
                                  {orderedAtlasViews.some((e) => e.kind === "mesh")
                                    ? "Bone models are cross-sections through a mean shape model, not patient scans or density images. "
                                    : ""}
                                  Owner preview only — not approved for public display. Each atlas example opens directly, including in this
                                  static bundle.
                                </p>
                              )}
                            </>
                          )}
                        </section>

                        {selected.description && <p className="text-sm leading-relaxed text-ink">{selected.description}</p>}

                        {selectedEducation && (
                          <section aria-labelledby="anatomy-education-heading" className="rounded border border-line bg-surface2/40 px-3.5 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 id="anatomy-education-heading" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                                Anatomy notes
                              </h3>
                              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">Educational summary · not medically reviewed</span>
                            </div>
                            <dl className="mt-2.5 grid gap-x-4 gap-y-2 text-[13px] leading-relaxed sm:grid-cols-[130px_minmax(0,1fr)]">
                              {[
                                { label: "Common name", value: selectedEducation.common_name ?? "Not listed" },
                                { label: "Location", value: selectedEducation.location },
                                { label: "Function", value: selectedEducation.function },
                                {
                                  label: "Articulates with",
                                  value: selectedEducation.articulations.length > 0 ? selectedEducation.articulations.join(", ").replace(/_/g, " ") : "Not listed",
                                },
                                { label: "Biomechanics", value: selectedEducation.biomechanics },
                                { label: "Imaging examples", value: selectedEducation.imaging_examples },
                                { label: "Learning activity", value: selectedEducation.learning_activities },
                              ].map((row) => (
                                <div key={row.label} className="contents">
                                  <dt className="text-[11.5px] font-semibold text-muted sm:pt-0.5">{row.label}</dt>
                                  <dd className="text-ink/90">{row.value ?? "Not listed"}</dd>
                                </div>
                              ))}
                            </dl>
                            {selectedEducation.references.length > 0 && (
                              <div className="mt-3 border-t border-line pt-2.5">
                                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">References</p>
                                <ul className="mt-1 space-y-1 text-[11.5px] leading-relaxed text-muted">
                                  {selectedEducation.references.map((ref) => (
                                    <li key={ref.label}>
                                      {ref.url ? (
                                        <a href={ref.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                                          {ref.label}
                                        </a>
                                      ) : (
                                        ref.label
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <p className="mt-2 text-[10.5px] leading-relaxed text-muted">{ANATOMY_EDUCATION_DISCLAIMER}</p>
                          </section>
                        )}

                        <details className="rounded border border-line bg-surface" id="structure-research-details">
                          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5 text-[12.5px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                            <span>Research details</span>
                            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">
                              {selected.datasets.length} dataset{selected.datasets.length === 1 ? "" : "s"} · {selected.models.length} model{selected.models.length === 1 ? "" : "s"}
                            </span>
                          </summary>
                          <div className="space-y-4 border-t border-line px-3.5 pb-4 pt-3.5">
                            <div className="rounded border border-line bg-surface2 px-3.5 py-3">
                              <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">Research coverage status</div>
                              <div className={clsx("mt-1 flex items-center gap-2 text-[13px] font-semibold", coverageTextClass(selected.coverage?.status ?? ""))}>
                                <span className={clsx("inline-block h-2 w-2 rounded-full", coverageDotClass(selected.coverage?.status ?? ""))} aria-hidden />
                                {selected.coverage?.label ?? "Coverage unknown"}
                              </div>
                              <p className="mt-1 text-[13px] leading-relaxed text-muted">{selected.coverage?.summary}</p>
                            </div>

                            <DetailBlock title="Linked datasets">
                              {selected.datasets.length === 0 ? (
                                <p className="text-[13px] leading-relaxed text-muted">
                                  No dataset in the research registry covers this structure. The entry is listed for anatomical orientation only.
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
                                {staticMode ? (
                                  <>Dataset status is summarised for the educational edition from installed synthetic fixtures. Restricted data is never downloaded automatically.</>
                                ) : (
                                  <>Dataset status comes from the <Link href="/datasets" className="text-accent hover:underline">Dataset Library</Link> registry. Restricted data is never downloaded automatically.</>
                                )}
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
                                          {staticMode ? (
                                            <span className="font-mono text-[11px] text-muted">{m.run_id}</span>
                                          ) : (
                                            <>
                                              <Link href="/registry" className="text-accent hover:underline">Model registry</Link>
                                              <Link href={`/experiments/${encodeURIComponent(m.run_id)}`} className="text-accent hover:underline">Experiment {m.run_id}</Link>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {selected.models.length > 0 && (
                                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                                  These models are knee MRI multi-label classifiers trained on the synthetic MRNet-format fixture. Their scores are software checks, not evidence about real MRI.{" "}
                                  {staticMode ? (
                                    <>See the <Link href="/#methods" className="text-accent hover:underline">methods and limitations</Link> section for limits.</>
                                  ) : (
                                    <>See the <Link href="/validation" className="text-accent hover:underline">Validation</Link> page for limits.</>
                                  )}
                                </p>
                              )}
                            </DetailBlock>

                            {ATLAS_ENABLED && (
                              <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                                {atlasStatus === "error"
                                  ? "The Slice atlas manifest could not be loaded, so atlas links are unavailable right now."
                                  : atlasStatus === "loading"
                                    ? "Checking the Slice atlas for mapped examples…"
                                    : `${atlasEntries.length} atlas example${atlasEntries.length === 1 ? "" : "s"} loaded from the verified manifest. Mappings list only structures actually visible in each source; nothing is inferred from nearby anatomy.`}
                              </p>
                            )}
                          </div>
                        </details>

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
                                    onClick={() => selectFromMap(r.id)}
                                    className="min-h-11 rounded border border-line px-2.5 text-xs text-ink hover:border-teal hover:bg-teal-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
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
