"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search as SearchIcon, X } from "lucide-react";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { useApi, usePageView } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import type { AnatomyResponse } from "@/lib/api";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { ANATOMY_EDUCATION } from "@/lib/anatomyEducation";
import { REFERENCE_IMAGES, REFERENCE_SELECTION_COUNT, REFERENCE_STACKS } from "@/lib/referenceImages";
import { CASES, CASE_IMAGE_COUNT } from "@/lib/cases";
import { VOLUMES } from "@/lib/volumes";
import {
  buildSearchIndex,
  EMPTY_SEARCH_FILTERS,
  KIND_LABELS,
  searchFacets,
  searchItems,
  type SearchFilters,
  type SearchKind,
} from "@/lib/search";

const SUGGESTIONS = ["cervical spine", "knee MRI", "chest CT", "planes", "preprocessing", "skull", "shoulder X-ray", "heatmap"];
const ANATOMY_FALLBACK_COUNT = Object.keys(ANATOMY_EDUCATION).length;

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded border border-line bg-surface px-2.5 text-[12.5px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SearchPage() {
  usePageView("search");
  const anatomyRes = useApi<AnatomyResponse>("/api/anatomy");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<SearchFilters>(EMPTY_SEARCH_FILTERS);
  const [urlReady, setUrlReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(() => buildSearchIndex(anatomyRes.data), [anatomyRes.data]);
  const anatomyEntryCount = anatomyRes.data?.stats?.structures ?? ANATOMY_FALLBACK_COUNT;
  const facets = useMemo(() => searchFacets(index), [index]);
  const results = useMemo(() => searchItems(index, query, filters), [index, query, filters]);
  const queryActive = query.trim().length > 0;
  const filterActive =
    filters.kind !== "all" ||
    filters.modality !== "all" ||
    filters.region !== "all" ||
    filters.availability !== "all" ||
    filters.view !== "all";
  const showResults = queryActive || filterActive;

  // Read deep links once on mount: /search?q=knee&kind=imaging&modality=X-ray
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      setQuery((params.get("q") ?? "").slice(0, 80));
      const kind = params.get("kind");
      if (kind && ["anatomy", "imaging", "lesson", "research"].includes(kind)) {
        setFilters((prev) => ({ ...prev, kind: kind as SearchKind }));
      }
      setFilters((prev) => ({
        ...prev,
        modality: (params.get("modality") ?? "all").slice(0, 30),
        region: (params.get("region") ?? "all").slice(0, 40),
        availability: ["viewable", "reference-only"].includes(params.get("availability") ?? "")
          ? (params.get("availability") as SearchFilters["availability"])
          : "all",
        view: (params.get("view") ?? "all").slice(0, 30),
      }));
    } catch {
      /* URLSearchParams unavailable */
    }
    setUrlReady(true);
  }, []);

  // Keep filters and query in the URL so a result can be refreshed or shared.
  useEffect(() => {
    if (!urlReady) return;
    try {
      const url = new URL(window.location.href);
      url.search = "";
      if (query.trim()) url.searchParams.set("q", query.trim().slice(0, 80));
      if (filters.kind !== "all") url.searchParams.set("kind", filters.kind);
      if (filters.modality !== "all") url.searchParams.set("modality", filters.modality);
      if (filters.region !== "all") url.searchParams.set("region", filters.region);
      if (filters.availability !== "all") url.searchParams.set("availability", filters.availability);
      if (filters.view !== "all") url.searchParams.set("view", filters.view);
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* history unavailable */
    }
  }, [query, filters, urlReady]);

  const updateFilter = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearAll = () => {
    setQuery("");
    setFilters(EMPTY_SEARCH_FILTERS);
  };

  const applySuggestion = (term: string) => {
    setQuery(term);
    setFilters(EMPTY_SEARCH_FILTERS);
    inputRef.current?.focus();
  };

  const kindOptions = [
    { value: "all", label: "All content" },
    { value: "anatomy", label: "Anatomy entries" },
    { value: "imaging", label: "Imaging" },
    { value: "lesson", label: "Lessons" },
    { value: "research", label: "Research & methods" },
  ];

  return (
    <div className="mx-auto max-w-[1120px] space-y-5">
      <PageHeader
        eyebrow="Search · anatomy, imaging, lessons and methods"
        title="Find an image, structure or lesson"
        subtitle="Search scientific names, common names and synonyms across anatomy entries, public reference images, interactive lessons and research notes. Everything runs in your browser; search terms are never sent to a server."
      />

      <Panel padded={false}>
        <div className="space-y-3 p-4 sm:p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              track("view_changed", "search", { change: "search" });
            }}
            role="search"
            className="flex flex-col gap-2 sm:flex-row"
          >
            <label htmlFor="site-search" className="sr-only">
              Search OrthoScope
            </label>
            <div className="relative min-w-0 flex-1">
              <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
              <input
                ref={inputRef}
                id="site-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value.slice(0, 80))}
                placeholder="Try: cervical spine, knee MRI, planes, heatmap…"
                autoComplete="off"
                className="h-11 w-full rounded border border-line bg-surface pl-9 pr-9 text-[14px] text-ink placeholder:text-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  <X size={14} aria-hidden />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center rounded-md bg-ink px-4 text-[13px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Search
            </button>
          </form>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <Select label="Content type" value={filters.kind} onChange={(v) => updateFilter("kind", v as SearchFilters["kind"])} options={kindOptions} />
            <Select
              label="Modality"
              value={filters.modality}
              onChange={(v) => updateFilter("modality", v)}
              options={[{ value: "all", label: "All modalities" }, ...facets.modalities.map((m) => ({ value: m, label: m }))]}
            />
            <Select
              label="Body region"
              value={filters.region}
              onChange={(v) => updateFilter("region", v)}
              options={[{ value: "all", label: "All regions" }, ...facets.regions.map((r) => ({ value: r, label: r }))]}
            />
            <Select
              label="Image view"
              value={filters.view}
              onChange={(v) => updateFilter("view", v)}
              options={[{ value: "all", label: "All views" }, ...facets.views.map((v) => ({ value: v, label: v }))]}
            />
            <Select
              label="Availability"
              value={filters.availability}
              onChange={(v) => updateFilter("availability", v as SearchFilters["availability"])}
              options={[
                { value: "all", label: "All" },
                { value: "viewable", label: "Viewable content" },
                { value: "reference-only", label: "Reference only" },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-[11.5px] text-muted">Try:</span>
            {SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => applySuggestion(term)}
                className="min-h-8 rounded border border-line bg-surface px-2 text-[11.5px] text-ink hover:border-line-strong hover:bg-surface2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                {term}
              </button>
            ))}
            {filterActive && (
              <button type="button" onClick={clearAll} className="ml-auto inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                <X size={12} aria-hidden /> Clear filters
              </button>
            )}
          </div>
        </div>
      </Panel>

      {showResults ? (
        <section aria-live="polite" aria-label="Search results">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-display text-[18px] font-semibold text-ink">
              {queryActive ? `Results for “${query.trim()}”` : "Filtered content"}
            </h2>
            <span className="text-[12px] text-muted">
              {results.length} {results.length === 1 ? "result" : "results"}
              {anatomyRes.loading ? " · loading anatomy index…" : ""}
            </span>
          </div>
          {results.length === 0 ? (
            <div className="rounded-md border border-line bg-surface px-4 py-6">
              <p className="font-display text-[17px] font-semibold text-ink">No matching content.</p>
              <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
                Check the spelling, use a shorter term, or clear a filter. Anatomy entries and reference images use both scientific and common
                names. The public edition does not include private atlas volumes, restricted datasets or real diagnostic cases.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex min-h-9 items-center rounded border border-line-strong bg-surface px-3 text-[12px] font-medium text-ink hover:border-ink"
                >
                  Clear search and filters
                </button>
                <Link href="/reference" className="inline-flex min-h-9 items-center gap-1 px-2 text-[12px] font-medium text-accent hover:underline">
                  Browse reference images <ArrowUpRight size={12} aria-hidden />
                </Link>
                <Link href="/learn" className="inline-flex min-h-9 items-center gap-1 px-2 text-[12px] font-medium text-accent hover:underline">
                  Browse lessons <ArrowUpRight size={12} aria-hidden />
                </Link>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
              {results.slice(0, 80).map((item) => (
                <li key={item.id} className="min-w-0 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.07em] text-faint">
                    <span
                      className={clsx(
                        "rounded border px-1.5 py-0.5",
                        item.kind === "imaging"
                          ? "border-teal/60 bg-teal-soft text-ink"
                          : "border-line bg-surface2 text-muted",
                      )}
                    >
                      {KIND_LABELS[item.kind]}
                    </span>
                    {item.meta.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </div>
                  <h3 className="mt-1 font-display text-[17px] font-semibold leading-snug text-ink">
                    <Link href={item.href} className="hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      {item.title}
                    </Link>
                  </h3>
                  <p className="mt-0.5 text-[12px] text-muted">{item.subtitle}</p>
                  <p className="mt-1 line-clamp-2 max-w-3xl text-[12.5px] leading-relaxed text-muted">{item.description}</p>
                </li>
              ))}
            </ul>
          )}
          {results.length > 80 && (
            <p className="mt-2 text-[12px] text-muted">Showing the first 80 results. Add a word or filter to narrow the list.</p>
          )}
        </section>
      ) : (
        <section aria-label="Search help" className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <Panel title="What search covers" subtitle="Public educational content only">
            <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
              <li>
                <span className="font-medium text-ink">{anatomyEntryCount} anatomy entries</span> from the Anatomy Explorer, including
                scientific names, common names and synonyms, once the index loads.
              </li>
              <li>
                <span className="font-medium text-ink">{REFERENCE_IMAGES.length} public reference images and {REFERENCE_STACKS.length} CT stacks</span>{" "}
                ({REFERENCE_SELECTION_COUNT} selections) across X-ray, CT and MRI. Modality, region and view filters apply.
              </li>
              <li>
                <span className="font-medium text-ink">{VOLUMES.length} labelled volumes and {CASES.length} documented cases</span>{" "}
                ({CASE_IMAGE_COUNT} case images): CT and MRI volumes in three planes, and fracture, tear and osteoarthritis cases. Labels and cases are not medically reviewed.
              </li>
              <li>
                <span className="font-medium text-ink">{LESSON_CATALOG.length} interactive lessons</span> from MRI basics to validation,
                model behaviour and bias.
              </li>
              <li>Research methods, limitations, teaching collections and imaging availability by region.</li>
            </ul>
            <p className="mt-3 rounded border border-line bg-surface2/60 px-3 py-2 text-[12px] leading-relaxed text-muted">
              Search is local and private. No query is sent to the server or stored in analytics. Restricted datasets, private atlas volumes
              and real patient records are not included in this edition.
            </p>
          </Panel>
          <Panel title="Search tips" subtitle="Find the right item faster">
            <dl className="space-y-2.5 text-[12.5px] leading-relaxed text-muted">
              <div>
                <dt className="font-medium text-ink">Use both names</dt>
                <dd>Try “cervical spine” or “neck spine”, or “knee MRI” and “sagittal”.</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">Narrow by modality or view</dt>
                <dd>Select X-ray, CT or MRI, or choose a view such as Lateral, Axial or AP.</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">Filter reference-only entries</dt>
                <dd>Use Availability → Reference only to see anatomy entries that have no viewable image yet.</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">Open the exact item</dt>
                <dd>Each result links directly to the matching structure, image, lesson or section. Nothing else is selected for you.</dd>
              </div>
            </dl>
          </Panel>
        </section>
      )}
    </div>
  );
}
