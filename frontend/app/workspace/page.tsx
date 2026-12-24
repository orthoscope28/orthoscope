"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Info, Search, TriangleAlert, X } from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { SliceViewer, type PaintedFrame } from "@/components/viewer/SliceViewer";
import { GuidedTourPanel, TourInvitation, WorkspaceHelp } from "@/components/workspace/GuidedTour";
import type {
  ApiError,
  DatasetsResponse,
  DatasetCard,
  ExplanationEntry,
  ExplanationsResponse,
  ModelInputResponse,
  ModelInfo,
  ModelsResponse,
  OverlayResponse,
  ResearchCase,
  ResearchCasesResponse,
  SlicesResponse,
} from "@/lib/api";
import { isStaticEducation } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { useApi, useDebouncedValue, usePageView } from "@/lib/hooks";
import { useUiMode } from "@/lib/uiMode";
import { decodeOverlay, type DecodedOverlay } from "@/lib/decode";
import { LABELS, labelName, planeName } from "@/lib/labels";
import { track, trackOnce } from "@/lib/analytics";
import { nearestRetainedIndex, sampledIndexForSource, sourceSliceForSampledIndex, verifyPair } from "@/lib/alignment";
import { buildCasesPath, buildWorkspaceShareQuery, datasetIdForCase, pageMatchesQuery, unavailableModelLinkMessage } from "@/lib/workspaceState";
import {
  INITIAL_TOUR_STATE,
  TOUR_QUIZ,
  buildTourSteps,
  currentTourStep,
  loadTourStatus,
  resolveResumeIndex,
  saveTourStatus,
  tourReducer,
  tourTelemetry,
  type TourAction,
  type TourState,
  type TourStep,
  type TourStored,
} from "@/lib/tourState";

const ALL_PLANES = ["axial", "coronal", "sagittal"];
const PAGE_SIZE = 24;
const DEFAULT_LABEL = "abnormal";

function otherPlane(avail: string[], current: string): string {
  for (const p of ["coronal", "axial", "sagittal"]) {
    if (p !== current && avail.includes(p)) return p;
  }
  return avail.find((p) => p !== current) ?? current;
}

function defaultPlane(avail: string[]): string {
  for (const p of ["sagittal", "coronal", "axial"]) {
    if (avail.includes(p)) return p;
  }
  return avail[0] ?? "sagittal";
}

function pickDefaultCase(cases: ResearchCase[]): ResearchCase | null {
  return (
    cases.find((c) => c.split === "test" && c.planes_available.length >= 2) ??
    cases.find((c) => c.split === "test") ??
    cases.find((c) => c.planes_available.length >= 2) ??
    cases[0] ??
    null
  );
}

function examFromCaseId(caseId: string): string {
  const parts = caseId.split(":");
  return parts[parts.length - 1] ?? caseId;
}

interface TourScene {
  caseId: string;
  datasetId: string;
  plane: string;
  secondPlane: string;
  startSlice: number;
  secondStartSlice: number;
  startModelSlice: number;
  secondStartModelSlice: number;
  modelId: string;
  version: string;
  label: string;
  explainId: string | null;
  secondExplainId: string | null;
  steps: TourStep[];
  compareUrl: string | null;
  resetKey: string;
}

type PendingConfirm =
  | { stepId: "slice"; runId: number; caseId: string; plane: string; slice: number; fromSlice: number }
  | { stepId: "plane"; runId: number; caseId: string; plane: string; fromPlane: string }
  | { stepId: "model-input"; runId: number; caseId: string; plane: string; processedFallback: boolean; modelId: string; version: string }
  | { stepId: "heatmap"; runId: number; caseId: string; plane: string; explainId: string | null };

interface PendingStart {
  steps: TourStep[];
  resumeStepId: string | null;
  caseId: string;
  plane: string;
  view: "raw" | "model";
  modelId?: string;
  version?: string;
}

/* ------------------------------------------------------------------ case browser */

function CaseBrowserPanel({
  datasets,
  datasetId,
  onDatasetChange,
  split,
  onSplitChange,
  labelFilter,
  onLabelChange,
  search,
  onSearchChange,
  cases,
  loading,
  error,
  onRetry,
  total,
  page,
  pageSize,
  onPageChange,
  selectedCaseId,
  onSelect,
  onClose,
}: {
  datasets: DatasetCard[];
  datasetId: string;
  onDatasetChange: (id: string) => void;
  split: string;
  onSplitChange: (v: string) => void;
  labelFilter: string;
  onLabelChange: (v: string) => void;
  search: string;
  onSearchChange: (v: string) => void;
  cases: ResearchCase[];
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  selectedCaseId: string | null;
  onSelect: (caseId: string) => void;
  onClose?: () => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : Math.min(total, page * pageSize + 1);
  const end = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold text-ink">Browse examinations</h2>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close case browser" className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-surface2 hover:text-ink">
            <X size={16} aria-hidden />
          </button>
        )}
      </div>
      <div className="mt-2 space-y-2">
        <label className="block">
          <span className="mb-0.5 block text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">Dataset</span>
          <select
            value={datasetId}
            onChange={(e) => onDatasetChange(e.target.value)}
            className="h-8 w-full rounded border border-line bg-surface px-2 text-[12px] text-ink"
            aria-label="Dataset"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.version}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-0.5 block text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">Split</span>
            <select
              value={split}
              onChange={(e) => onSplitChange(e.target.value)}
              className="h-8 w-full rounded border border-line bg-surface px-2 text-[12px] text-ink"
              aria-label="Split"
            >
              <option value="all">All splits</option>
              <option value="train">Train</option>
              <option value="val">Validation</option>
              <option value="test">Test</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">Label</span>
            <select
              value={labelFilter}
              onChange={(e) => onLabelChange(e.target.value)}
              className="h-8 w-full rounded border border-line bg-surface px-2 text-[12px] text-ink"
              aria-label="Label filter"
            >
              <option value="all">Any label</option>
              {LABELS.map((l) => (
                <option key={l} value={l}>
                  {labelName(l)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="relative block">
          <span className="sr-only">Search by exam number</span>
          <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search exam number"
            className="h-8 w-full rounded border border-line bg-surface pl-7 pr-2 text-[12px] text-ink placeholder:text-faint"
          />
        </label>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-muted" aria-live="polite">
        <span>{loading ? "Loading cases…" : `${start}–${end} of ${total} examinations`}</span>
        <span className="font-mono text-[10px] text-faint">Page {Math.min(page + 1, pages)} / {pages}</span>
      </div>

      <div className="mt-1.5 min-h-[120px] flex-1 space-y-1 overflow-y-auto pr-0.5">
        {error && !loading && <ErrorPanel error={error} onRetry={onRetry} title="Cases could not be loaded" className="p-3 text-xs" />}
        {loading && (
          <div className="space-y-1.5 py-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-surface2" />
            ))}
          </div>
        )}
        {!loading && !error && cases.length === 0 && (
          <p className="rounded border border-dashed border-line px-3 py-4 text-center text-[12px] text-muted">No examinations match these filters.</p>
        )}
        {!loading && !error && cases.map((c) => {
          const selected = c.case_id === selectedCaseId;
          const positives = LABELS.filter((l) => c.labels && c.labels[l] === 1);
          return (
            <button
              key={c.case_id}
              type="button"
              data-case-option={c.case_id}
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(c.case_id)}
              className={clsx(
                "flex w-full items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left transition-colors",
                selected ? "border-teal bg-teal-soft/60 text-ink" : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/60",
              )}
            >
              <span className="min-w-0">
                <span className="block font-mono text-[12px] font-semibold leading-tight">Exam {c.exam_id}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted">
                  <span className="rounded bg-surface2 px-1 py-px uppercase tracking-wide">{c.split}</span>
                  {positives.length > 0 ? positives.map((l) => <span key={l} className="rounded border border-line px-1 py-px">{labelName(l)}</span>) : <span>no positive label</span>}
                  {c.missing_planes.length > 0 && <span className="text-warn">missing {c.missing_planes.join(", ")}</span>}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[10px] text-faint">{c.n_slices_total} sl</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
        <Button size="sm" variant="secondary" onClick={() => onPageChange(page - 1)} disabled={page <= 0 || loading} className="h-7 px-2 text-[11.5px]" aria-label="Previous page of cases">
          <ChevronLeft size={13} aria-hidden /> Prev
        </Button>
        <span className="text-[11px] text-muted">Synthetic cases only</span>
        <Button size="sm" variant="secondary" onClick={() => onPageChange(page + 1)} disabled={(page + 1) * pageSize >= total || loading} className="h-7 px-2 text-[11.5px]" aria-label="Next page of cases">
          Next <ChevronRight size={13} aria-hidden />
        </Button>
      </div>
      <div className="mt-2 rounded border border-line bg-surface2/60 px-2.5 py-2 text-[11px] leading-relaxed text-muted">
        This workspace shows simulated knee MRI only.{" "}
        <Link href="/reference" className="font-medium text-accent hover:underline">
          Open Reference images
        </Link>{" "}
        for normal X-rays of the arm, hand, leg, foot and chest, plus chest and abdomen/pelvis CT stacks.
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ workspace */

function WorkspaceInner() {
  usePageView("workspace");
  const [uiMode] = useUiMode();
  const technical = uiMode === "research";
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialCase = searchParams.get("case");
  const initialModel = searchParams.get("model");
  const initialVersion = searchParams.get("version");
  const initialLabel = searchParams.get("label");
  const initialPlaneParam = searchParams.get("plane");
  const initialViewParam = searchParams.get("view");
  const initialOverlayParam = searchParams.get("overlay") === "1";
  const initialTourParam = searchParams.get("tour") === "1";
  const initialSliceRaw = Number(searchParams.get("slice"));
  const initialSliceParam = Number.isFinite(initialSliceRaw) ? Math.max(0, Math.floor(initialSliceRaw)) : 0;
  // The share-URL effect drops ?slice=; keep the slice from the entry URL so view switches do not jump to slice 1.
  const initialSliceParamRef = useRef<number | null>(null);
  if (initialSliceParamRef.current === null && searchParams.get("slice") !== null) {
    initialSliceParamRef.current = initialSliceParam;
  }
  const stableInitialSliceParam = initialSliceParamRef.current ?? initialSliceParam;

  /* ---------------------------------------------------------- capabilities */
  const capabilitiesRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const capabilitiesRef = useRef<CapabilitiesResponse | null>(null);
  capabilitiesRef.current = capabilitiesRes.data;
  // ?tour=1 starts automatically when it targets the guided sample (or no case). Other direct links keep their case and offer the tour.
  const tourAutoRequested =
    initialTourParam &&
    !initialModel &&
    !initialOverlayParam &&
    !initialViewParam &&
    (!initialCase || initialCase === capabilitiesRes.data?.tour?.case_id);

  /* ---------------------------------------------------------- datasets & cases */
  const datasetsRes = useApi<DatasetsResponse>("/api/datasets");
  const availableDatasets = useMemo(() => {
    const all = datasetsRes.data?.datasets ?? [];
    return all.filter((d) => d.status === "available" && !d.restricted && d.modality.toLowerCase().includes("mri"));
  }, [datasetsRes.data]);
  const [datasetId, setDatasetId] = useState("");
  const datasetInit = useRef(false);
  useEffect(() => {
    if (datasetInit.current || availableDatasets.length === 0) return;
    datasetInit.current = true;
    const fromCase = datasetIdForCase(initialCase, availableDatasets);
    const fromCapability = capabilitiesRef.current?.tour?.dataset_id;
    const preferred = availableDatasets.find((d) => d.id === fromCapability) ?? availableDatasets.find((d) => d.id === "synthetic-mrnet") ?? availableDatasets[0];
    setDatasetId(fromCase ?? preferred.id);
  }, [availableDatasets, initialCase]);

  const [splitFilter, setSplitFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [page, setPage] = useState(0);

  const caseQuery = useMemo(
    () => ({ datasetId, page, pageSize: PAGE_SIZE, split: splitFilter, label: labelFilter, search: debouncedSearch }),
    [datasetId, page, splitFilter, labelFilter, debouncedSearch],
  );
  const casesPath = datasetId ? buildCasesPath(caseQuery) : null;
  const casesRes = useApi<ResearchCasesResponse>(casesPath);
  const pageMatches = pageMatchesQuery(casesRes.data, caseQuery, datasetId);
  const pageCases = pageMatches && casesRes.data ? casesRes.data.cases : [];
  const casesLoading = casesRes.loading || (Boolean(casesRes.data) && !pageMatches);
  const casesTotal = pageMatches && casesRes.data ? casesRes.data.total : 0;

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [caseCache, setCaseCache] = useState<Record<string, ResearchCase>>({});
  const [overrideCase, setOverrideCase] = useState<ResearchCase | null>(null);
  const [browserOpen, setBrowserOpen] = useState(false);
  const browserCloseRef = useRef<HTMLButtonElement>(null);
  const caseButtonRef = useRef<HTMLButtonElement>(null);
  const initialCaseDatasetApplied = useRef(false);
  const initialCaseSelected = useRef(false);

  // A shared case id names its dataset (for example a quick-profile case); switch there once.
  useEffect(() => {
    if (initialCaseDatasetApplied.current || !initialCase || availableDatasets.length === 0) return;
    initialCaseDatasetApplied.current = true;
    const owner = datasetIdForCase(initialCase, availableDatasets);
    if (owner) setDatasetId(owner);
  }, [initialCase, availableDatasets]);

  // Look up a selected case that is not on the current page (shared deep links, guided sample, capability example).
  const lookupPath = useMemo(() => {
    if (!datasetId || !selectedCaseId) return null;
    if (caseCache[selectedCaseId]) return null;
    if (overrideCase && overrideCase.case_id === selectedCaseId) return null;
    return `/api/research-cases?dataset_id=${encodeURIComponent(datasetId)}&q=${encodeURIComponent(examFromCaseId(selectedCaseId))}&limit=20`;
  }, [datasetId, selectedCaseId, caseCache, overrideCase]);
  const lookupRes = useApi<ResearchCasesResponse>(lookupPath);

  useEffect(() => {
    const updates: Record<string, ResearchCase> = {};
    if (casesRes.data && pageMatches) {
      for (const c of casesRes.data.cases) updates[c.case_id] = c;
    }
    if (lookupRes.data) {
      for (const c of lookupRes.data.cases) updates[c.case_id] = c;
    }
    if (overrideCase) updates[overrideCase.case_id] = overrideCase;
    if (Object.keys(updates).length === 0) return;
    setCaseCache((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [id, c] of Object.entries(updates)) {
        if (next[id] !== c) {
          next[id] = c;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [casesRes.data, pageMatches, lookupRes.data, overrideCase]);

  const selectedCase = selectedCaseId ? caseCache[selectedCaseId] ?? null : null;

  // Default selection once a page of cases arrives.
  useEffect(() => {
    if (!datasetId || !casesRes.data || !pageMatches || casesLoading) return;
    if (selectedCaseId) return;
    if (!initialCaseSelected.current && initialCase && initialCase.startsWith(`${datasetId}:`)) {
      initialCaseSelected.current = true;
      setSelectedCaseId(initialCase);
      return;
    }
    const picked = pickDefaultCase(casesRes.data.cases);
    if (picked) setSelectedCaseId(picked.case_id);
  }, [datasetId, casesRes.data, pageMatches, casesLoading, selectedCaseId, initialCase]);

  /* ---------------------------------------------------------- models */
  const modelsRes = useApi<ModelsResponse>("/api/models");
  const explainModelsAll = useMemo(
    () => (modelsRes.data?.models ?? []).filter((m) => m.has_explanations && !m.restricted),
    [modelsRes.data],
  );
  const datasetExplainModels = useMemo(() => {
    if (!selectedCase) return [];
    const ds = selectedCase.dataset_id;
    return explainModelsAll.filter((m) => m.dataset?.id === ds);
  }, [explainModelsAll, selectedCase]);

  /* ---------------------------------------------------------- viewer state */
  const [planeA, setPlaneA] = useState("sagittal");
  const planeARef = useRef(planeA);
  planeARef.current = planeA;
  const [planeB, setPlaneB] = useState("coronal");
  const [viewMode, setViewMode] = useState<"raw" | "preprocessed" | "model">("raw");
  const [overlayOn, setOverlayOn] = useState(false);
  const [showB, setShowB] = useState(false);
  const [overlaySel, setOverlaySel] = useState("");
  const [modelLabel, setModelLabel] = useState(initialLabel && (LABELS as readonly string[]).includes(initialLabel) ? initialLabel : DEFAULT_LABEL);
  const [overlayOpacity, setOverlayOpacity] = useState(0.45);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [tourPrepError, setTourPrepError] = useState<string | null>(null);

  const [ovModelId, ovVersion] = useMemo(() => {
    if (!overlaySel) return ["", ""];
    const idx = overlaySel.lastIndexOf("@");
    return idx > 0 ? [overlaySel.slice(0, idx), overlaySel.slice(idx + 1)] : [overlaySel, ""];
  }, [overlaySel]);

  const availablePlanes = selectedCase?.planes_available ?? [];
  const planeAvailability = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const p of ALL_PLANES) map[p] = availablePlanes.includes(p);
    return map;
  }, [availablePlanes]);

  const modelAvailableForCase = datasetExplainModels.length > 0;

  // Keep the selected case's plane valid; apply the shared-link plane once.
  const prevCaseIdRef = useRef<string | null>(null);
  const appliedInitialPlane = useRef(false);
  useEffect(() => {
    if (!selectedCase) return;
    if (prevCaseIdRef.current === selectedCase.case_id) return;
    prevCaseIdRef.current = selectedCase.case_id;
    const avail = selectedCase.planes_available;
    const requested = !appliedInitialPlane.current && initialPlaneParam && avail.includes(initialPlaneParam) ? initialPlaneParam : null;
    if (appliedInitialPlane.current === false) appliedInitialPlane.current = true;
    let nextPlane = planeARef.current;
    if (requested) nextPlane = requested;
    else if (!avail.includes(nextPlane)) nextPlane = defaultPlane(avail);
    if (nextPlane !== planeARef.current) setPlaneA(nextPlane);
    if (!avail.includes(planeB) || planeB === nextPlane) setPlaneB(otherPlane(avail, nextPlane));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCase?.case_id]);

  // Model selector: keep the exact version while it is available; otherwise offer the first compatible model.
  useEffect(() => {
    if (modelsRes.loading || !selectedCase) return;
    const list = datasetExplainModels;
    if (list.length === 0) return;
    setOverlaySel((prev) => {
      if (prev && list.some((m) => `${m.model_id}@${m.version}` === prev)) return prev;
      return `${list[0].model_id}@${list[0].version}`;
    });
  }, [modelsRes.loading, selectedCase, datasetExplainModels]);

  /* ---------------------------------------------------------- shared link / example state */
  const appliedInitialModel = useRef(false);
  const appliedInitialView = useRef(false);
  const appliedInitialOverlayCase = useRef(false);
  const appliedCapabilityExample = useRef(false);

  const openCompatibleExample = useCallback(
    (announce: boolean) => {
      const ex = capabilitiesRef.current?.explanations?.example;
      if (!ex) return false;
      const exDataset = datasetIdForCase(ex.case_id, availableDatasets) ?? (ex.case_id.startsWith("synthetic-mrnet-quick:") ? "synthetic-mrnet-quick" : datasetId);
      appliedCapabilityExample.current = true;
      appliedInitialModel.current = true;
      appliedInitialView.current = true;
      appliedInitialOverlayCase.current = true;
      appliedInitialPlane.current = true;
      if (exDataset) setDatasetId(exDataset);
      setOverrideCase(null);
      setSelectedCaseId(ex.case_id);
      setPlaneA(ex.plane);
      setPlaneB(otherPlane(availablePlanesFromCapability(ex.case_id), ex.plane));
      setOverlaySel(`${ex.model_id}@${ex.version}`);
      setModelLabel(ex.label);
      setOverlayOn(true);
      setViewMode("model");
      setShowB(false);
      setDeepLinkNotice(null);
      if (announce) {
        setAutoNotice(
          `Opened exam ${ex.exam_id}, which has a verified explanation for ${ex.model_id} ${ex.version} (${labelName(ex.label)}, ${planeName(ex.plane)}). Pick another case from the browser if you prefer.`,
        );
      }
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [availableDatasets, datasetId],
  );

  function availablePlanesFromCapability(caseId: string): string[] {
    const t = capabilitiesRef.current?.tour;
    if (t && t.case_id === caseId && t.planes_available) return t.planes_available;
    const cached = caseCache[caseId];
    if (cached) return cached.planes_available;
    return ["axial", "coronal", "sagittal"];
  }

  // Opening /workspace?overlay=1 with no explicit case may open one verified capability example once.
  useEffect(() => {
    if (!initialOverlayParam || initialCase || initialModel || appliedCapabilityExample.current) return;
    if (tourAutoRequested) return;
    if (capabilitiesRes.loading || datasetsRes.loading) return;
    if (!capabilitiesRes.data?.explanations?.example) return;
    if (openCompatibleExample(true)) track("demo_interaction", "workspace", { action: "initial_compatible_example" });
  }, [initialOverlayParam, initialCase, initialModel, tourAutoRequested, capabilitiesRes.loading, capabilitiesRes.data, datasetsRes.loading, openCompatibleExample]);

  // Apply an explicit shared-link model/version once. If it is unavailable, explain and never silently swap versions.
  useEffect(() => {
    if (!initialModel || appliedInitialModel.current) return;
    if (!selectedCase || modelsRes.loading) return;
    appliedInitialModel.current = true;
    const requested = resolveExactModel(explainModelsAll, initialModel, initialVersion);
    if (!requested) {
      setDeepLinkNotice(unavailableModelLinkMessage(initialModel, initialVersion));
      setOverlayOn(false);
      return;
    }
    if (requested.dataset?.id !== selectedCase.dataset_id) {
      setDeepLinkNotice(`The requested model ${requested.model_id} ${requested.version} is not available for this examination. Choose an available model and version below.`);
      setOverlayOn(false);
      return;
    }
    setOverlaySel(`${requested.model_id}@${requested.version}`);
    if (initialLabel && (LABELS as readonly string[]).includes(initialLabel)) setModelLabel(initialLabel);
    setViewMode("model");
    setOverlayOn(true);
    setShowB(false);
  }, [initialModel, initialVersion, initialLabel, selectedCase, modelsRes.loading, explainModelsAll]);

  // Apply ?overlay=1 with an explicit case but no model: open the compatible model's overlay once models are ready.
  useEffect(() => {
    if (!initialOverlayParam || !initialCase || initialModel || appliedInitialOverlayCase.current) return;
    if (!selectedCase || modelsRes.loading || datasetExplainModels.length === 0) return;
    appliedInitialOverlayCase.current = true;
    const first = datasetExplainModels[0];
    setOverlaySel(`${first.model_id}@${first.version}`);
    if (initialLabel && (LABELS as readonly string[]).includes(initialLabel)) setModelLabel(initialLabel);
    setViewMode("model");
    setOverlayOn(true);
    setShowB(false);
  }, [initialOverlayParam, initialCase, initialModel, initialLabel, selectedCase, modelsRes.loading, datasetExplainModels]);

  // Apply ?view= once models are known; if Model input is unavailable, keep Original and say so.
  useEffect(() => {
    if (appliedInitialView.current || !selectedCase || modelsRes.loading) return;
    if (!initialViewParam) {
      appliedInitialView.current = true;
      return;
    }
    appliedInitialView.current = true;
    if (initialViewParam === "preprocessed") {
      setViewMode("preprocessed");
    } else if (initialViewParam === "model") {
      if (datasetExplainModels.length > 0) {
        setViewMode("model");
      } else {
        setViewMode("raw");
        setDeepLinkNotice((prev) => prev ?? "Model input is not available for this examination. Showing the original scan instead.");
      }
    }
  }, [initialViewParam, selectedCase, modelsRes.loading, datasetExplainModels]);

  /* ---------------------------------------------------------- slices & model input */
  const rawView = viewMode === "raw" || viewMode === "preprocessed" ? viewMode : null;
  const slicesPath =
    selectedCase && rawView
      ? `/api/research-cases/${encodeURIComponent(selectedCase.case_id)}/slices?plane=${encodeURIComponent(planeA)}&view=${rawView}`
      : null;
  const genericRes = useApi<SlicesResponse>(slicesPath);
  const slicesData = useMemo(() => {
    if (!rawView || !selectedCase || !genericRes.data) return null;
    const d = genericRes.data;
    if (d.case_id !== selectedCase.case_id || d.plane !== planeA || d.view !== rawView) return null;
    return d;
  }, [rawView, selectedCase, genericRes.data, planeA]);

  /* ---------------------------------------------------------- overlay & explanations */
  const overlayActive = overlayOn && viewMode === "model" && Boolean(selectedCase) && Boolean(ovModelId);
  const explainPath =
    overlayActive && selectedCase && ovModelId
      ? `/api/models/${encodeURIComponent(ovModelId)}/explanations?version=${encodeURIComponent(ovVersion)}&case_id=${encodeURIComponent(selectedCase.case_id)}&label=${encodeURIComponent(modelLabel)}&plane=${encodeURIComponent(planeA)}`
      : null;
  const explainRes = useApi<ExplanationsResponse>(explainPath);
  const overlayEntryAny = useMemo<ExplanationEntry | null>(() => {
    if (!explainRes.data || !selectedCase) return null;
    return (
      explainRes.data.entries.find((e) => e.case_id === selectedCase.case_id && e.label === modelLabel && e.plane === planeA) ?? null
    );
  }, [explainRes.data, selectedCase, modelLabel, planeA]);
  const overlayEntry = overlayEntryAny && overlayEntryAny.verified === true ? overlayEntryAny : null;
  const explainDataCurrent = Boolean(
    explainRes.data &&
      selectedCase &&
      explainRes.data.model_id === ovModelId &&
      explainRes.data.version === ovVersion &&
      explainPath !== null,
  );

  const modelInputPath =
    viewMode === "model" && selectedCase && ovModelId && ovVersion && modelAvailableForCase
      ? overlayActive && overlayEntry
        ? `/api/models/${encodeURIComponent(ovModelId)}/explanations/${encodeURIComponent(overlayEntry.explain_id)}/input?version=${encodeURIComponent(ovVersion)}`
        : `/api/models/${encodeURIComponent(ovModelId)}/input?version=${encodeURIComponent(ovVersion)}&case_id=${encodeURIComponent(selectedCase.case_id)}&plane=${encodeURIComponent(planeA)}`
      : null;
  const modelInputRes = useApi<ModelInputResponse>(modelInputPath);
  const modelInputData = useMemo(() => {
    if (viewMode !== "model" || !selectedCase || !modelInputRes.data) return null;
    const d = modelInputRes.data;
    if (
      d.case_id !== selectedCase.case_id ||
      d.plane !== planeA ||
      d.view !== "model" ||
      d.model_id !== ovModelId ||
      d.version !== ovVersion
    ) {
      return null;
    }
    return d;
  }, [viewMode, selectedCase, modelInputRes.data, planeA, ovModelId, ovVersion]);

  const sliceDataA: SlicesResponse | ModelInputResponse | null = viewMode === "model" ? modelInputData : slicesData;
  const activeLoading = viewMode === "model" ? modelInputRes.loading || (Boolean(modelInputRes.data) && !modelInputData) : genericRes.loading || (Boolean(genericRes.data) && !slicesData);
  const activeError = viewMode === "model" ? modelInputRes.error : genericRes.error;

  const overlayPath =
    overlayActive && overlayEntry && ovModelId && ovVersion
      ? `/api/models/${encodeURIComponent(ovModelId)}/explanations/${encodeURIComponent(overlayEntry.explain_id)}/overlay?version=${encodeURIComponent(ovVersion)}`
      : null;
  const overlayRes = useApi<OverlayResponse>(overlayPath);
  const reloadActive = () => {
    if (viewMode === "model") modelInputRes.reload();
    else genericRes.reload();
    if (overlayOn) {
      explainRes.reload();
      if (overlayEntry) overlayRes.reload();
    }
  };

  const matchingOverlayData = useMemo(() => {
    if (!overlayActive || !overlayEntry || !overlayRes.data) return null;
    const d = overlayRes.data;
    if (
      d.explain_id !== overlayEntry.explain_id ||
      d.case_id !== selectedCase?.case_id ||
      d.plane !== planeA ||
      d.model_id !== ovModelId ||
      d.version !== ovVersion
    ) {
      return null;
    }
    return d;
  }, [overlayActive, overlayEntry, overlayRes.data, selectedCase, planeA, ovModelId, ovVersion]);

  const pairCheck = useMemo(
    () =>
      verifyPair(sliceDataA, matchingOverlayData, {
        caseId: selectedCase?.case_id,
        plane: planeA,
        explainId: overlayEntry?.explain_id,
        modelId: ovModelId,
        version: ovVersion,
      }),
    [sliceDataA, matchingOverlayData, selectedCase, planeA, overlayEntry, ovModelId, ovVersion],
  );

  const decodedOverlay = useMemo<DecodedOverlay | null>(() => {
    if (!matchingOverlayData || !pairCheck.ok) return null;
    try {
      return decodeOverlay(matchingOverlayData);
    } catch {
      return null;
    }
  }, [matchingOverlayData, pairCheck.ok]);
  const overlayDecodeFailed = Boolean(matchingOverlayData && pairCheck.ok && !decodedOverlay);
  const overlayLayer = useMemo(
    () => (decodedOverlay && pairCheck.ok ? { overlay: decodedOverlay, opacity: overlayOpacity } : null),
    [decodedOverlay, pairCheck.ok, overlayOpacity],
  );

  const overlayStatus = useMemo<React.ReactNode>(() => {
    if (!overlayOn || viewMode !== "model") return null;
    if (!ovModelId) return "Choose a model to see its heatmap.";
    if (explainRes.loading) return "Checking for a verified heatmap on this plane…";
    if (explainRes.error) return `Heatmap unavailable: ${explainRes.error.message}`;
    if (explainRes.data && !explainDataCurrent) return "Heatmap hidden: the explanation list did not match the selected model, version and case.";
    if (explainRes.data && !overlayEntryAny) return "No stored heatmap exists for this model, label and plane. Try another plane, label or model.";
    if (overlayEntryAny && overlayEntryAny.verified !== true) {
      return `Heatmap hidden: ${overlayEntryAny.alignment_reason ?? "the stored map is not verified for this image."}`;
    }
    if (!overlayEntry) return "Heatmap unavailable for this selection.";
    if (overlayRes.loading) return "Loading the verified heatmap…";
    if (overlayRes.error) return `Heatmap hidden: ${overlayRes.error.message}`;
    if (!matchingOverlayData) return "Heatmap hidden: the map response did not match the selected image.";
    if (!pairCheck.ok) return `Heatmap hidden: ${pairCheck.reason}`;
    if (overlayDecodeFailed) return "Heatmap hidden: the map data could not be decoded.";
    return "Verified: heatmap, model input and slice mapping match.";
  }, [overlayOn, viewMode, ovModelId, explainRes.loading, explainRes.data, explainRes.error, explainDataCurrent, overlayEntryAny, overlayEntry, overlayRes.loading, overlayRes.data, overlayRes.error, matchingOverlayData, pairCheck.ok, pairCheck.reason, overlayDecodeFailed]);

  /* ---------------------------------------------------------- side-by-side */
  const secondPlaneB = planeB && planeB !== planeA ? planeB : otherPlane(availablePlanes, planeA);
  const slicesBPath =
    showB && !overlayOn && selectedCase && rawView && secondPlaneB && secondPlaneB !== planeA
      ? `/api/research-cases/${encodeURIComponent(selectedCase.case_id)}/slices?plane=${encodeURIComponent(secondPlaneB)}&view=${rawView}`
      : null;
  const genericBRes = useApi<SlicesResponse>(slicesBPath);
  const slicesDataB = useMemo(() => {
    if (!showB || overlayOn || !rawView || !selectedCase || !genericBRes.data) return null;
    const d = genericBRes.data;
    if (d.case_id !== selectedCase.case_id || d.plane !== secondPlaneB || d.view !== rawView) return null;
    return d;
  }, [showB, overlayOn, rawView, selectedCase, genericBRes.data, secondPlaneB]);

  /* ---------------------------------------------------------- guided tour */
  const [storageReady, setStorageReady] = useState(false);
  const [tourStored, setTourStored] = useState<TourStored | null>(null);
  const [tour, setTour] = useState<TourState>(INITIAL_TOUR_STATE);
  const tourRef = useRef(tour);
  const [tourEndVisible, setTourEndVisible] = useState(false);
  const [tourPreparing, setTourPreparing] = useState(false);
  const [tourScene, setTourScene] = useState<TourScene | null>(null);
  const tourSceneRef = useRef<TourScene | null>(null);
  tourSceneRef.current = tourScene;
  const sceneGenRef = useRef(0);
  const pendingRef = useRef<PendingConfirm | null>(null);
  const pendingStartRef = useRef<PendingStart | null>(null);
  const focusReturnRef = useRef<HTMLElement | null>(null);
  const tourAutoStarted = useRef(false);
  const [lastPaint, setLastPaint] = useState<{ frame: PaintedFrame; seq: number } | null>(null);
  // Original-slice anchor shared by Original, Processed preview and Model input views.
  const rawAnchorRef = useRef(stableInitialSliceParam);
  const [rawSliceAnchor, setRawSliceAnchorState] = useState(stableInitialSliceParam);
  const setRawSliceAnchor = useCallback((next: number) => {
    if (!Number.isFinite(next)) return;
    const n = Math.max(0, Math.floor(next));
    if (rawAnchorRef.current === n) return;
    rawAnchorRef.current = n;
    setRawSliceAnchorState(n);
  }, []);
  const tourLive = tour.phase === "active";
  const tourLiveRef = useRef(tourLive);
  tourLiveRef.current = tourLive;
  const endCardVisible = tour.phase === "completed" && tourEndVisible;
  const showTourPanel = tourLive || endCardVisible;

  useEffect(() => {
    setTourStored(loadTourStatus());
    setStorageReady(true);
  }, []);

  const compareUrl = useMemo(() => {
    const mc = capabilitiesRes.data?.matched_comparison;
    if (!mc || !mc.available || mc.matched === false || !mc.url) return null;
    return mc.url;
  }, [capabilitiesRes.data]);

  const dispatchTour = useCallback((action: TourAction): TourState => {
    const prev = tourRef.current;
    const next = tourReducer(prev, action);
    if (next === prev) return next;
    const telemetry = tourTelemetry(prev, next);
    for (const ev of telemetry) {
      track(ev.event, "workspace", ev.meta);
    }
    if (next.phase === "active") saveTourStatus("in_progress", next.steps[next.index]?.id ?? null);
    else if (next.phase === "exited") saveTourStatus("exited", next.steps[next.index]?.id ?? null);
    else if (next.phase === "completed") saveTourStatus("completed", null);
    tourRef.current = next;
    setTour(next);
    setTourStored(loadTourStatus());
    if (next.phase === "completed" && prev.phase === "active") setTourEndVisible(true);
    if (next.phase !== "active" && prev.phase === "active") pendingRef.current = null;
    return next;
  }, []);

  const buildStepsForTour = useCallback(
    (t: NonNullable<CapabilitiesResponse["tour"]>, tourCasePlanes: string[]): TourStep[] => {
      const modelList = modelsRes.data?.models ?? [];
      const hasModel = Boolean(
        t.model_id &&
          t.version &&
          modelList.some((m) => m.model_id === t.model_id && m.version === t.version && m.has_explanations && !m.restricted),
      );
      const hasVerifiedOverlay = Boolean(hasModel && t.explain_id && t.second_explain_id && t.label);
      const hasProcessedPreview = Boolean(capabilitiesRes.data?.supported_views?.includes("preprocessed") ?? true);
      const planeSlices = t.slices ?? {};
      const availableSlices = t.plane ? planeSlices[t.plane] ?? 0 : 0;
      return buildTourSteps({
        availableSlices,
        planesAvailable: t.planes_available ?? tourCasePlanes,
        startPlane: t.plane ?? null,
        secondPlane: t.second_plane ?? null,
        hasModel,
        hasVerifiedOverlay,
        hasProcessedPreview,
      });
    },
    [modelsRes.data, capabilitiesRes.data],
  );

  const startTour = useCallback(
    (mode: "fresh" | "resume") => {
      const t = capabilitiesRef.current?.tour;
      if (!t || !t.available || !t.case_id) {
        setTourPrepError(t?.reason ?? "No guided example is available in this deployment.");
        return;
      }
      const casePlanes = t.planes_available ?? Object.keys(t.slices ?? {});
      const steps = buildStepsForTour(t, casePlanes);
      if (steps.length === 0) {
        setTourPrepError("The guided walkthrough has no available steps in this deployment.");
        return;
      }
      const stored = loadTourStatus();
      const resumeIndex = mode === "resume" ? resolveResumeIndex(stored, steps) : null;
      const resumeStepId = resumeIndex !== null ? steps[resumeIndex]?.id ?? null : null;
      const startSlice = typeof t.start_slice === "number" ? t.start_slice : 0;
      const secondStartSlice = typeof t.second_start_slice === "number" ? t.second_start_slice : 0;
      const startModelSlice = typeof t.start_model_slice === "number" ? t.start_model_slice : 0;
      const secondStartModelSlice = typeof t.second_start_model_slice === "number" ? t.second_start_model_slice : 0;
      const modelIndex = steps.findIndex((s) => s.id === "model-input");
      const resumedBeyondModel = resumeIndex !== null && modelIndex >= 0 && resumeIndex > modelIndex;
      const initialView: "raw" | "model" = resumedBeyondModel ? "model" : "raw";
      const plane = t.plane ?? defaultPlane(casePlanes);
      const secondPlane = t.second_plane && t.second_plane !== plane ? t.second_plane : otherPlane(casePlanes, plane);
      sceneGenRef.current += 1;
      const scene: TourScene = {
        caseId: t.case_id,
        datasetId: t.dataset_id ?? datasetIdForCase(t.case_id, availableDatasets) ?? datasetId,
        plane,
        secondPlane,
        startSlice,
        secondStartSlice,
        startModelSlice,
        secondStartModelSlice,
        modelId: t.model_id ?? "",
        version: t.version ?? "",
        label: t.label ?? DEFAULT_LABEL,
        explainId: t.explain_id ?? null,
        secondExplainId: t.second_explain_id ?? null,
        steps,
        compareUrl,
        resetKey: `tour-${sceneGenRef.current}`,
      };
      // Replay/restart during an active run: stop the old run before preparing the new scene.
      if (tourRef.current.phase === "active") {
        pendingRef.current = null;
        const resetState: TourState = { ...INITIAL_TOUR_STATE, runId: tourRef.current.runId };
        tourRef.current = resetState;
        setTour(resetState);
        setTourEndVisible(false);
      }
      focusReturnRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setTourPrepError(null);
      setTourPreparing(true);
      setTourEndVisible(false);
      pendingRef.current = null;
      pendingStartRef.current = {
        steps,
        resumeStepId,
        caseId: scene.caseId,
        plane,
        view: initialView,
        modelId: initialView === "model" ? scene.modelId : undefined,
        version: initialView === "model" ? scene.version : undefined,
      };
      tourSceneRef.current = scene;
      setTourScene(scene);
      const tourCase: ResearchCase = {
        case_id: scene.caseId,
        dataset_id: scene.datasetId,
        exam_id: t.exam_id ?? examFromCaseId(scene.caseId),
        split: t.split ?? "test",
        labels: null,
        planes_available: casePlanes,
        missing_planes: ALL_PLANES.filter((p) => !casePlanes.includes(p)),
        slices: t.slices ?? {},
        synthetic: true,
        public_demo: true,
        n_slices_total: Object.values(t.slices ?? {}).reduce((a, b) => a + b, 0),
        status: "available",
      };
      setOverrideCase(tourCase);
      if (scene.datasetId) setDatasetId(scene.datasetId);
      setSelectedCaseId(scene.caseId);
      setPlaneA(plane);
      setPlaneB(secondPlane);
      setViewMode(initialView);
      setOverlayOn(false);
      setShowB(false);
      setModelLabel(scene.label);
      setOverlaySel(scene.modelId && scene.version ? `${scene.modelId}@${scene.version}` : "");
      setAutoNotice(null);
      setDeepLinkNotice(null);
      // A deliberate tour start owns the scene; URL deep-link parameters for the old scene no longer apply.
      appliedInitialModel.current = true;
      appliedInitialView.current = true;
      appliedInitialOverlayCase.current = true;
      appliedInitialPlane.current = true;
      appliedCapabilityExample.current = true;
    },
    [availableDatasets, buildStepsForTour, compareUrl, datasetId],
  );

  // Auto-start from ?tour=1 when no explicit content was requested; otherwise the invitation never replaces content.
  useEffect(() => {
    if (!tourAutoRequested || tourAutoStarted.current) return;
    if (!storageReady || capabilitiesRes.loading || modelsRes.loading || datasetsRes.loading) return;
    tourAutoStarted.current = true;
    const t = capabilitiesRes.data?.tour;
    if (!t?.available || !t.case_id) {
      setTourPrepError(t?.reason ?? "No guided example is available in this deployment.");
      return;
    }
    const stored = loadTourStatus();
    const resumable = Boolean(stored && (stored.status === "in_progress" || stored.status === "exited"));
    startTour(resumable ? "resume" : "fresh");
  }, [tourAutoRequested, storageReady, capabilitiesRes.loading, capabilitiesRes.data, modelsRes.loading, datasetsRes.loading, startTour]);

  const closeCompletedTour = useCallback(() => {
    setTourEndVisible(false);
    pendingRef.current = null;
    pendingStartRef.current = null;
    tourRef.current = INITIAL_TOUR_STATE;
    setTour(INITIAL_TOUR_STATE);
  }, []);

  const exitTour = useCallback(
    (reason: string) => {
      const prev = tourRef.current;
      if (prev.phase === "active") {
        dispatchTour({ type: "exit", reason });
        window.setTimeout(() => {
          const target = focusReturnRef.current;
          if (target && target.isConnected) target.focus({ preventScroll: true });
          else document.querySelector<HTMLElement>('[data-tour="help-button"]')?.focus({ preventScroll: true });
        }, 0);
      } else if (tourEndVisible) {
        closeCompletedTour();
      }
    },
    [dispatchTour, tourEndVisible, closeCompletedTour],
  );

  // Escape exits the guided tour or closes the completion card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (tourRef.current.phase === "active" || tourEndVisible) {
        e.preventDefault();
        exitTour("escape");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exitTour, tourEndVisible]);

  // Focus the real control the current step asks for; restore on exit.
  useEffect(() => {
    if (tour.phase !== "active") return;
    const step = currentTourStep(tourRef.current);
    if (!step) return;
    const timer = window.setTimeout(() => {
      const selector = step.kind === "quiz" ? '[data-tour="tour-quiz"] button' : `[data-tour="${step.target}"]`;
      let el = document.querySelector<HTMLElement>(selector);
      if (el && (el as HTMLButtonElement).disabled) el = null;
      if (!el) el = document.querySelector<HTMLElement>('[data-tour="tour-instruction"]');
      el?.focus({ preventScroll: true });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [tour.phase, tour.index, tour.runId]);

  const finishStartIfReady = useCallback(
    (frame: PaintedFrame) => {
      const ps = pendingStartRef.current;
      if (!ps || tourRef.current.phase === "active") return;
      if (frame.caseId !== ps.caseId || frame.plane !== ps.plane || frame.view !== ps.view) return;
      if (ps.view === "model" && (frame.modelId !== ps.modelId || frame.version !== ps.version)) return;
      pendingStartRef.current = null;
      setTourPreparing(false);
      dispatchTour({ type: "start", steps: ps.steps, resumeStepId: ps.resumeStepId });
    },
    [dispatchTour],
  );

  const drawnKeysRef = useRef<Set<string>>(new Set());
  const handleFramePainted = useCallback(
    (frame: PaintedFrame) => {
      finishStartIfReady(frame);
      setLastPaint((prev) => ({ frame, seq: (prev?.seq ?? 0) + 1 }));
      if (!frame.caseId) return;
      if (!(tourSceneRef.current && (tourLiveRef.current || pendingStartRef.current))) {
        if (frame.view === "raw") {
          setRawSliceAnchor(frame.slice);
        } else if (frame.view === "model") {
          const retained = modelInputData?.retained_indices ?? modelInputRes.data?.retained_indices ?? null;
          const mapped = retained?.[frame.slice];
          if (typeof mapped === "number") setRawSliceAnchor(mapped);
        } else if (frame.view === "preprocessed") {
          const rawTotal = selectedCase?.slices?.[frame.plane] ?? (slicesData?.view === "raw" ? slicesData.shape[0] : 0);
          const maxSlices = Number(sliceDataA?.preprocessing?.max_slices) || 9;
          const mapped = sourceSliceForSampledIndex(rawTotal, maxSlices, frame.slice);
          if (mapped !== null) setRawSliceAnchor(mapped);
        }
      }
      const ds = frame.caseId.split(":")[0] || undefined;
      trackOnce("first_image", "first_image_rendered", "workspace", { plane: frame.plane, view: frame.view }, { dataset_id: ds, case_key: frame.caseId });
      const drawKey = `${frame.caseId}|${frame.plane}|${frame.view}|${frame.modelId ?? ""}|${frame.version ?? ""}|${frame.explainId ?? ""}|${frame.overlay ? "overlay" : "plain"}`;
      if (!drawnKeysRef.current.has(drawKey)) {
        drawnKeysRef.current.add(drawKey);
        if (frame.overlay) {
          trackOnce("verified_overlay", "verified_overlay_viewed", "workspace", { plane: frame.plane, view: frame.view }, { dataset_id: ds, case_key: frame.caseId });
          track("overlay_rendered", "workspace", { plane: frame.plane }, { case_key: frame.caseId });
        } else {
          track("image_rendered", "workspace", { plane: frame.plane, view: frame.view }, { case_key: frame.caseId });
        }
      }
    },
    [finishStartIfReady, modelInputData, modelInputRes.data, selectedCase, setRawSliceAnchor, sliceDataA, slicesData],
  );

  // Start-preparation failure: stop waiting and let the visitor retry or explore on their own.
  useEffect(() => {
    if (!tourPreparing) return;
    const ps = pendingStartRef.current;
    if (!ps) return;
    if (selectedCaseId !== ps.caseId || planeA !== ps.plane) return;
    const relevantError = ps.view === "raw" ? (viewMode === "raw" ? genericRes.error : null) : viewMode === "model" ? modelInputRes.error : null;
    if (relevantError) {
      pendingStartRef.current = null;
      setTourPreparing(false);
      setTourPrepError(`The guided scan could not be loaded: ${relevantError.message}`);
    }
  }, [tourPreparing, genericRes.error, modelInputRes.error, selectedCaseId, planeA, viewMode]);

  // Confirm a user action only when a matching frame has actually painted.
  useEffect(() => {
    if (!lastPaint) return;
    const p = pendingRef.current;
    if (!p) return;
    const st = tourRef.current;
    if (st.phase !== "active" || !st.awaiting) {
      pendingRef.current = null;
      return;
    }
    const step = currentTourStep(st);
    if (!step || step.id !== p.stepId) {
      pendingRef.current = null;
      return;
    }
    const f = lastPaint.frame;
    if (f.caseId !== p.caseId || f.caseId !== selectedCaseId) return;
    let ok = false;
    if (p.stepId === "slice") {
      ok = f.view === "raw" && f.plane === p.plane && f.slice === p.slice && p.slice !== p.fromSlice;
    } else if (p.stepId === "plane") {
      ok = f.plane === p.plane && p.plane !== p.fromPlane && (f.view === "raw" || f.view === "preprocessed");
    } else if (p.stepId === "model-input") {
      ok = p.processedFallback
        ? f.view === "preprocessed" && f.plane === p.plane
        : f.view === "model" && f.plane === p.plane && f.modelId === p.modelId && f.version === p.version;
    } else if (p.stepId === "heatmap") {
      ok = f.view === "model" && f.plane === p.plane && f.overlay === true && (!p.explainId || f.explainId === p.explainId);
    }
    if (ok) {
      pendingRef.current = null;
      dispatchTour({ type: "render_confirmed", stepId: p.stepId, runId: p.runId });
    }
  }, [lastPaint, selectedCaseId, dispatchTour]);

  const handleSkipStep = useCallback(() => {
    pendingRef.current = null;
    dispatchTour({ type: "skip", reason: "user_skip" });
  }, [dispatchTour]);

  const handleBackStep = useCallback(() => {
    pendingRef.current = null;
    dispatchTour({ type: "back" });
  }, [dispatchTour]);

  const handleQuizAnswer = useCallback(
    (optionId: string) => {
      const st = tourRef.current;
      if (st.phase !== "active" || st.quizCorrect) return;
      dispatchTour({ type: "quiz_answer", optionId });
      if (optionId === TOUR_QUIZ.correctId) dispatchTour({ type: "complete" });
    },
    [dispatchTour],
  );

  const handleReplay = useCallback(() => {
    startTour("fresh");
  }, [startTour]);

  /* ---------------------------------------------------------- user actions */
  const handlePlaneChange = useCallback(
    (p: string) => {
      if (!selectedCase || p === planeA || !availablePlanes.includes(p)) return;
      if (tourLiveRef.current) {
        const step = currentTourStep(tourRef.current);
        if (!step || step.kind !== "plane") return;
        const scene = tourSceneRef.current;
        const target = scene?.secondPlane;
        if (p !== target) return;
        const st = tourRef.current;
        pendingRef.current = { stepId: "plane", runId: st.runId, caseId: selectedCase.case_id, plane: p, fromPlane: planeA };
        dispatchTour({ type: "user_action", stepId: "plane" });
      }
      setPlaneA(p);
      setPlaneB(otherPlane(availablePlanes, p));
      track("view_changed", "workspace", { view: "plane" });
    },
    [selectedCase, planeA, availablePlanes, dispatchTour],
  );

  const handlePlaneBChange = useCallback(
    (p: string) => {
      if (!availablePlanes.includes(p)) return;
      if (p === planeA) {
        const oldB = secondPlaneB;
        setPlaneA(p);
        setPlaneB(oldB);
      } else {
        setPlaneB(p);
      }
    },
    [availablePlanes, planeA, secondPlaneB],
  );

  const handleViewChange = useCallback(
    (v: "raw" | "preprocessed" | "model") => {
      if (!selectedCase || v === viewMode) return;
      if (v === "model" && !modelAvailableForCase) return;
      if (tourLiveRef.current) {
        const step = currentTourStep(tourRef.current);
        if (!step || step.kind !== "model-input") return;
        const targetView = step.processedFallback ? "preprocessed" : "model";
        if (v !== targetView) return;
        const st = tourRef.current;
        const scene = tourSceneRef.current;
        pendingRef.current = {
          stepId: "model-input",
          runId: st.runId,
          caseId: selectedCase.case_id,
          plane: planeA,
          processedFallback: Boolean(step.processedFallback),
          modelId: scene?.modelId || ovModelId,
          version: scene?.version || ovVersion,
        };
        dispatchTour({ type: "user_action", stepId: "model-input" });
      }
      setViewMode(v);
      if (v !== "model" && overlayOn) setOverlayOn(false);
      if (v === "raw" || v === "preprocessed") track("view_changed", "workspace", { view: v });
    },
    [selectedCase, viewMode, modelAvailableForCase, planeA, ovModelId, ovVersion, overlayOn, dispatchTour],
  );

  const handleUserSliceChange = useCallback(
    (next: number) => {
      if (!selectedCase) return;
      trackOnce("first_slice", "first_slice_changed", "workspace");
      if (tourLiveRef.current) {
        const step = currentTourStep(tourRef.current);
        if (step && step.kind === "slice") {
          const st = tourRef.current;
          const scene = tourSceneRef.current;
          const fromSlice = scene?.plane === planeA ? scene.startSlice : -1;
          pendingRef.current = { stepId: "slice", runId: st.runId, caseId: selectedCase.case_id, plane: planeA, slice: next, fromSlice };
          dispatchTour({ type: "user_action", stepId: "slice" });
        }
      }
    },
    [selectedCase, planeA, dispatchTour],
  );

  const handleOverlayToggle = useCallback(
    (on: boolean) => {
      if (!selectedCase) return;
      if (on && !modelAvailableForCase) return;
      if (tourLiveRef.current) {
        const step = currentTourStep(tourRef.current);
        if (!step || step.kind !== "heatmap" || !on) return;
        if (viewMode !== "model") return;
        const st = tourRef.current;
        const scene = tourSceneRef.current;
        const explainId = scene ? (scene.plane === planeA ? scene.explainId : scene.secondExplainId) : null;
        pendingRef.current = { stepId: "heatmap", runId: st.runId, caseId: selectedCase.case_id, plane: planeA, explainId };
        dispatchTour({ type: "user_action", stepId: "heatmap" });
      }
      if (on) {
        setShowB(false);
        if (viewMode !== "model") setViewMode("model");
      }
      setOverlayOn(on);
      track("workspace_interaction", "workspace", { action: on ? "overlay_on" : "overlay_off" });
    },
    [selectedCase, modelAvailableForCase, viewMode, planeA, dispatchTour],
  );

  const handleSelectCase = useCallback(
    (caseId: string) => {
      if (tourLiveRef.current) return;
      setBrowserOpen(false);
      setOverrideCase(null);
      setSelectedCaseId(caseId);
      setDeepLinkNotice(null);
      setAutoNotice(null);
    },
    [],
  );

  const handleDatasetChange = useCallback(
    (id: string) => {
      if (id === datasetId) return;
      datasetInit.current = true;
      initialCaseDatasetApplied.current = true;
      setDatasetId(id);
      setSelectedCaseId(null);
      setOverrideCase(null);
      setPage(0);
      setSplitFilter("all");
      setLabelFilter("all");
      setSearch("");
      setShowB(false);
      setOverlayOn(false);
      setViewMode("raw");
      setDeepLinkNotice(null);
      setAutoNotice(null);
    },
    [datasetId],
  );

  const handleSplitChange = useCallback((v: string) => {
    setSplitFilter(v);
    setPage(0);
  }, []);
  const handleLabelFilterChange = useCallback((v: string) => {
    setLabelFilter(v);
    setPage(0);
  }, []);
  const handlePageChange = useCallback((p: number) => {
    if (p < 0) return;
    setPage(p);
  }, []);

  /* ---------------------------------------------------------- derived UI state */
  const visibleCases = useMemo(() => {
    const list = pageCases.slice();
    if (selectedCase && selectedCaseId && !list.some((c) => c.case_id === selectedCaseId)) list.unshift(selectedCase);
    return list;
  }, [pageCases, selectedCase, selectedCaseId]);

  const currentStep = currentTourStep(tour);
  const guided = tourLive;
  const stepTargetView = currentStep?.kind === "model-input" ? (currentStep.processedFallback ? "preprocessed" : "model") : null;
  const guidedPlanes: string[] | null = guided
    ? currentStep?.kind === "plane" && tourScene
      ? [tourScene.secondPlane]
      : []
    : null;
  const guidedControlsDisabled = guided && currentStep?.kind !== "slice";
  const guidedOverlayEnabled = Boolean(
    guided && currentStep?.kind === "heatmap" && viewMode === "model" && modelAvailableForCase && !tour.awaiting,
  );

  const placeholder = tourScene && (planeA === tourScene.plane || planeA === tourScene.secondPlane)
    ? {
        raw: planeA === tourScene.plane ? tourScene.startSlice : tourScene.secondStartSlice,
        model: planeA === tourScene.plane ? tourScene.startModelSlice : tourScene.secondStartModelSlice,
      }
    : { raw: 0, model: 0 };
  const rawTotalForPlane = selectedCase?.slices?.[planeA] ?? (slicesData?.view === "raw" ? slicesData.shape[0] : 0);
  const processedMaxSlices = Number(slicesData?.preprocessing?.max_slices) || 9;
  const modelRetained = modelInputData?.retained_indices ?? modelInputRes.data?.retained_indices ?? null;
  const mappedModelSlice = modelRetained && modelRetained.length > 0 ? nearestRetainedIndex(modelRetained, rawSliceAnchor) : 0;
  const mappedProcessedSlice =
    rawTotalForPlane > 0 ? sampledIndexForSource(rawTotalForPlane, processedMaxSlices, rawSliceAnchor) : null;
  const nonTourInitialSlice =
    viewMode === "model" ? mappedModelSlice : viewMode === "preprocessed" ? (mappedProcessedSlice ?? rawSliceAnchor) : rawSliceAnchor;
  const viewerInitialSlice = tourScene
    ? viewMode === "model"
      ? placeholder.model
      : placeholder.raw
    : nonTourInitialSlice;
  const viewerResetKey = tourScene?.resetKey ?? "";

  const invitationVisible = storageReady && !tourLive && !endCardVisible;
  const tourWaitingHint =
    currentStep?.kind === "heatmap"
      ? typeof overlayStatus === "string"
        ? overlayStatus
        : waitingHintForStep("heatmap")
      : waitingHintForStep(currentStep?.kind);

  // Keep the shareable URL in sync with content and the exact overlay model version; skip during guided mode.
  useEffect(() => {
    if (!selectedCase || tourPreparing || tourLive || deepLinkNotice) return;
    // Keep entry parameters until the one-shot deep-link effects have applied them.
    const waitingForInitialDeepLink =
      (initialTourParam && !tourAutoStarted.current) ||
      (initialOverlayParam &&
        !initialCase &&
        !initialModel &&
        !appliedCapabilityExample.current &&
        (capabilitiesRes.loading || Boolean(capabilitiesRes.data?.explanations?.example))) ||
      (initialOverlayParam &&
        Boolean(initialCase) &&
        !initialModel &&
        !appliedInitialOverlayCase.current &&
        (modelsRes.loading || datasetExplainModels.length > 0)) ||
      (Boolean(initialModel) && !appliedInitialModel.current && (modelsRes.loading || (!selectedCase && casesLoading))) ||
      (Boolean(initialViewParam) && !appliedInitialView.current && modelsRes.loading) ||
      (Boolean(initialCase) && selectedCase?.case_id !== initialCase && casesLoading);
    if (waitingForInitialDeepLink) return;
    const q = buildWorkspaceShareQuery({
      caseId: selectedCase.case_id,
      plane: planeA,
      viewMode,
      overlayOn: overlayOn && viewMode === "model",
      modelId: ovModelId,
      version: ovVersion,
      label: modelLabel,
      slice: rawSliceAnchor,
    });
    const timer = window.setTimeout(() => {
      const next = `${window.location.pathname}${q ? `?${q}` : ""}`;
      if (next !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, "", next);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [selectedCase, planeA, viewMode, overlayOn, ovModelId, ovVersion, modelLabel, rawSliceAnchor, tourPreparing, tourLive, deepLinkNotice, initialTourParam]);

  // Mobile case drawer: Escape closes and focus returns to the case selector.
  useEffect(() => {
    if (!browserOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setBrowserOpen(false);
        caseButtonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKey);
    window.setTimeout(() => browserCloseRef.current?.focus(), 30);
    return () => document.removeEventListener("keydown", onKey);
  }, [browserOpen]);

  function openCaseBrowser() {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches) {
      const sidebar = document.getElementById("case-browser-sidebar");
      sidebar?.scrollIntoView({ block: "nearest" });
      sidebar?.querySelector<HTMLElement>("[data-case-option]")?.focus({ preventScroll: true });
      return;
    }
    setBrowserOpen(true);
  }

  const handleTryAnother = useCallback(() => {
    setTourEndVisible(false);
    pendingRef.current = null;
    pendingStartRef.current = null;
    tourRef.current = INITIAL_TOUR_STATE;
    setTour(INITIAL_TOUR_STATE);
    setTourScene(null);
    tourSceneRef.current = null;
    const currentId = selectedCaseId;
    const candidates = pageCases.filter((c) => c.case_id !== currentId);
    const next = pickDefaultCase(candidates.length > 0 ? candidates : pageCases.filter((c) => c.case_id !== currentId));
    setOverrideCase(null);
    setOverlayOn(false);
    setViewMode("raw");
    setShowB(false);
    setDeepLinkNotice(null);
    setAutoNotice(null);
    if (next) {
      setSelectedCaseId(next.case_id);
      const avail = next.planes_available;
      const p = avail.includes(planeA) ? planeA : defaultPlane(avail);
      setPlaneA(p);
      setPlaneB(otherPlane(avail, p));
    } else {
      setSelectedCaseId(null);
    }
  }, [selectedCaseId, pageCases, planeA]);

  /* ---------------------------------------------------------- render */
  if (datasetsRes.loading && availableDatasets.length === 0 && !datasetsRes.error) {
    return (
      <div className="mx-auto max-w-[1500px]">
        <LoadingBlock label="Loading viewer workspace" rows={4} />
      </div>
    );
  }

  const browserProps = {
    datasets: availableDatasets,
    datasetId,
    onDatasetChange: handleDatasetChange,
    split: splitFilter,
    onSplitChange: handleSplitChange,
    labelFilter,
    onLabelChange: handleLabelFilterChange,
    search,
    onSearchChange: setSearch,
    cases: pageCases,
    loading: casesLoading,
    error: casesRes.error,
    onRetry: casesRes.reload,
    total: casesTotal,
    page,
    pageSize: PAGE_SIZE,
    onPageChange: handlePageChange,
    selectedCaseId,
    onSelect: handleSelectCase,
  };

  const topRow = guided ? (
    <div className="mb-2 flex min-w-0 items-center gap-1.5" data-tour="workspace-top-row">
      <span className="inline-flex h-8 min-w-0 max-w-[122px] shrink-0 items-center truncate rounded border border-line bg-surface px-2 text-[12px] font-medium text-ink">
        Guided sample · Exam {selectedCase?.exam_id ?? "…"}
      </span>
      <span className="inline-flex h-8 min-w-0 flex-1 items-center justify-center truncate rounded-full border border-line bg-surface2 px-2 text-[10px] font-medium leading-none text-muted">
        Simulated scan · education only
      </span>
      <div className="ml-auto shrink-0">
        <WorkspaceHelp onReplayWalkthrough={handleReplay} canReplay={Boolean(capabilitiesRes.data?.tour?.available && capabilitiesRes.data?.tour?.case_id)} />
      </div>
    </div>
  ) : (
    <div className="mb-2 flex min-w-0 items-center gap-1.5 sm:gap-2" data-tour="workspace-top-row">
      <button
        ref={caseButtonRef}
        type="button"
        onClick={openCaseBrowser}
        data-tour="case-selector"
        className="inline-flex h-8 min-w-0 max-w-[132px] shrink-0 items-center gap-1 rounded border border-line bg-surface px-2 text-[12px] font-medium text-ink hover:bg-surface2 sm:max-w-[180px]"
        aria-label="Choose examination (opens case browser)"
      >
        <span className="truncate">{selectedCase ? `Exam ${selectedCase.exam_id}` : "Choose case"}</span>
        <ChevronDown size={13} className="shrink-0 text-muted" aria-hidden />
      </button>
      <span className="inline-flex h-8 min-w-0 flex-1 items-center justify-center truncate rounded-full border border-line bg-surface2 px-2 text-[10px] font-medium leading-none text-muted sm:flex-none sm:justify-start">
        Simulated scan · education only
      </span>
      <div className="ml-auto shrink-0">
        <WorkspaceHelp onReplayWalkthrough={handleReplay} canReplay={Boolean(capabilitiesRes.data?.tour?.available && capabilitiesRes.data?.tour?.case_id)} />
      </div>
    </div>
  );

  const viewTabs = (
    <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5" data-tour="view-tabs">
      <div role="tablist" aria-label="Image view" className="inline-flex shrink-0 rounded border border-line bg-surface p-0.5">
        {(
          [
            { id: "raw", label: "Original", tourId: "view-raw", disabled: false, title: "Stored source slices for this plane" },
            { id: "preprocessed", label: "Processed", tourId: "view-preprocessed", disabled: false, title: "Generic preview of resizing and intensity scaling (not the exact model input)" },
            {
              id: "model",
              label: "Model input",
              tourId: "view-model",
              disabled: !modelAvailableForCase || (guided && stepTargetView !== "model"),
              title: modelAvailableForCase ? "Exact retained slices and transform applied for the selected model" : "No verified explanation model is available for this examination",
            },
          ] as const
        ).map((t) => {
          const active = viewMode === t.id;
          const tabDisabled = guided ? viewMode === t.id || (stepTargetView !== null && t.id !== stepTargetView) || stepTargetView === null : t.disabled;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-tour={t.tourId}
              disabled={tabDisabled}
              title={t.title}
              onClick={() => handleViewChange(t.id)}
              className={clsx(
                "h-7 rounded px-2 text-[11px] font-medium transition-colors",
                active ? "bg-ink text-bg" : "text-muted hover:text-ink disabled:pointer-events-none disabled:opacity-40",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {modelAvailableForCase && (
        <label
          className={clsx(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded border border-line bg-surface px-2 text-[11px] font-medium text-ink",
            (guided ? !guidedOverlayEnabled : false) && "opacity-50",
          )}
          title={guided && currentStep?.kind !== "heatmap" ? "Available in the heatmap step" : "Show the verified heatmap on the exact model input"}
        >
          <input
            type="checkbox"
            checked={overlayOn}
            disabled={guided ? !guidedOverlayEnabled : false}
            onChange={(e) => handleOverlayToggle(e.target.checked)}
            data-tour="overlay-toggle"
            className="h-3.5 w-3.5"
          />
          <span>Show heatmap</span>
        </label>
      )}
      {overlayOn && viewMode === "model" && ovModelId && (
        <span className="hidden min-w-0 truncate font-mono text-[10px] text-faint sm:inline">
          {technical ? `${ovModelId} ${ovVersion} · ` : ""}
          {labelName(modelLabel)}
        </span>
      )}
    </div>
  );

  const viewer = (
    <SliceViewer
      viewerId="main-viewer"
      heading={`Examination ${selectedCase?.exam_id ?? ""} ${planeName(planeA)} view`}
      slices={sliceDataA}
      loading={activeLoading}
      error={activeError}
      onRetry={reloadActive}
      planes={ALL_PLANES}
      plane={planeA}
      onPlaneChange={handlePlaneChange}
      planeAvailability={planeAvailability}
      overlay={overlayLayer}
      overlayStatus={overlayStatus}
      onInteract={(action) => track("workspace_interaction", "workspace", { action })}
      onFramePainted={handleFramePainted}
      onUserSliceChange={handleUserSliceChange}
      initialSlice={viewerInitialSlice}
      resetKey={viewerResetKey}
      compact={guided}
      controlsDisabled={guidedControlsDisabled}
      allowedPlanes={guidedPlanes}
    />
  );

  const labelsForSelect = Array.from(
    new Set([...(Array.isArray(explainRes.data?.available_labels) ? explainRes.data!.available_labels : []), ...LABELS, modelLabel].filter(Boolean)),
  );

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">Workspace · simulated knee MRI · education only</p>
          <h1 className="mt-0.5 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink sm:text-[25px]">
            Explore a scan slice by slice
          </h1>
        </div>
        <p className="text-[11.5px] text-muted">
          Mode: <span className="font-medium text-ink">{technical ? "Research" : "Explore"}</span>
          {technical ? " — model, preprocessing and dataset details are shown." : " — switch to Research mode for model versions, opacity and metadata."}
        </p>
      </div>
      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)] xl:items-start">
        {/* Desktop case browser sidebar; mobile uses the drawer. */}
        <aside
          id="case-browser-sidebar"
          aria-label="Case browser"
          aria-hidden={tourLive || undefined}
          inert={tourLive || undefined}
          className={`sticky top-4 hidden max-h-[calc(100vh-2rem)] overflow-y-auto rounded-md border border-line bg-surface p-3 xl:block ${tourLive ? "pointer-events-none select-none opacity-40" : ""}`}
        >
          <CaseBrowserPanel {...browserProps} />
        </aside>

        <div className="min-w-0">
          {topRow}
          {viewTabs}
          {viewer}

          {!technical && !tourLive && (
            <div className="mt-2 rounded-md border border-line bg-surface px-3 py-2 text-[12px] leading-relaxed text-muted">
              <span className="font-medium text-ink">How to read this:</span> <span className="font-medium text-ink">Original</span> shows the stored
              slices. <span className="font-medium text-ink">Processed</span> shows a resized preview. <span className="font-medium text-ink">Model input</span>{" "}
              shows the exact slices the model received. Choose a plane, then move the slice slider or use the arrow keys. Open Help for a guided tour.
            </div>
          )}

          {showTourPanel && (
            <div className="mt-3">
              <GuidedTourPanel
                state={tour}
                waitingHint={tourWaitingHint}
                canRetry={Boolean(activeError || (currentStep?.kind === "heatmap" && (explainRes.error || overlayRes.error || overlayEntryAny?.verified === false)))}
                onRetry={reloadActive}
                onExit={() => exitTour("user_exit")}
                onSkip={handleSkipStep}
                onBack={handleBackStep}
                onQuizAnswer={handleQuizAnswer}
                onTryAnother={handleTryAnother}
                onReplay={handleReplay}
                onCloseCompleted={closeCompletedTour}
                compareUrl={compareUrl}
              />
            </div>
          )}

          {invitationVisible && (
            <div className="mt-3">
              {capabilitiesRes.loading || modelsRes.loading ? null : (
                <TourInvitation
                  stored={tourStored}
                  canStart={Boolean(capabilitiesRes.data?.tour?.available && capabilitiesRes.data?.tour?.case_id)}
                  preparing={tourPreparing}
                  unavailableReason={
                    tourPrepError ??
                    capabilitiesRes.data?.tour?.reason ??
                    (capabilitiesRes.error ? "Guided example could not be loaded." : null)
                  }
                  onStart={() => startTour("fresh")}
                  onResume={() => startTour("resume")}
                  onRestart={() => startTour("fresh")}
                  onDismiss={() => {
                    saveTourStatus("dismissed", null);
                    setTourStored(loadTourStatus());
                  }}
                />
              )}
            </div>
          )}

          {tourPrepError && !tourLive && (
            <p className="mt-2 flex items-start gap-1.5 rounded border border-warn/40 bg-warn-soft/50 px-2.5 py-2 text-[11.5px] leading-snug text-ink" role="status">
              <TriangleAlert size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden /> {tourPrepError}
            </p>
          )}

          {deepLinkNotice && !tourLive && (
            <div className="mt-2 flex items-start justify-between gap-2 rounded border border-warn/40 bg-warn-soft/50 px-2.5 py-2 text-[11.5px] leading-snug text-ink" role="status">
              <span className="flex items-start gap-1.5">
                <Info size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden /> {deepLinkNotice}
              </span>
              <button type="button" onClick={() => setDeepLinkNotice(null)} aria-label="Dismiss notice" className="shrink-0 text-muted hover:text-ink">
                <X size={13} aria-hidden />
              </button>
            </div>
          )}
          {autoNotice && !tourLive && (
            <div className="mt-2 flex items-start justify-between gap-2 rounded border border-line bg-surface2/70 px-2.5 py-2 text-[11.5px] leading-snug text-muted" role="status">
              <span>{autoNotice}</span>
              <button type="button" onClick={() => setAutoNotice(null)} aria-label="Dismiss note" className="shrink-0 text-muted hover:text-ink">
                <X size={13} aria-hidden />
              </button>
            </div>
          )}

          {!tourLive && (
            <>
              <div className="mt-3 grid gap-2 lg:grid-cols-2">
                <details className={clsx("rounded-md border border-line bg-surface px-3 py-2 text-[12px]", !technical && "hidden")} data-tour="details">
                  <summary className="cursor-pointer select-none font-medium text-ink">Details</summary>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11.5px]">
                    <dt className="text-muted">Case</dt>
                    <dd className="break-all font-mono text-[10.5px] text-ink">{selectedCase?.case_id ?? "—"}</dd>
                    <dt className="text-muted">Split</dt>
                    <dd className="text-ink">{selectedCase?.split ?? "—"}</dd>
                    <dt className="text-muted">Labels</dt>
                    <dd className="text-ink">
                      {selectedCase?.labels
                        ? LABELS.filter((l) => selectedCase.labels?.[l] === 1).map((l) => labelName(l)).join(", ") || "No positive label"
                        : "Not shown in this edition"}
                    </dd>
                    <dt className="text-muted">Planes</dt>
                    <dd className="text-ink">
                      {availablePlanes.map((p) => `${planeName(p)} (${selectedCase?.slices?.[p] ?? "?"})`).join(" · ") || "—"}
                      {selectedCase && selectedCase.missing_planes.length > 0 ? ` · missing ${selectedCase.missing_planes.map(planeName).join(", ")}` : ""}
                    </dd>
                    <dt className="text-muted">Source</dt>
                    <dd className="text-ink">Synthetic knee MRI · simulated scan · education only</dd>
                  </dl>
                  <p className="mt-2 border-t border-line pt-1.5 text-[11px] leading-relaxed text-muted">
                    Original shows the stored slices. Processed is a generic preview, not the exact model input. Model input shows only the retained slices and transform used by the selected run.
                  </p>
                </details>

                <section aria-labelledby="model-panel-title" className="rounded-md border border-line bg-surface px-3 py-2 text-[12px]" data-tour="model-panel">
                  <h2 id="model-panel-title" className="font-display text-[14px] font-semibold text-ink">
                    Model and heatmap
                  </h2>
                  {!modelAvailableForCase ? (
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                      {modelsRes.loading ? "Loading models…" : "No verified explanation model is available for this examination."}
                    </p>
                  ) : (
                    <>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <label className={clsx("block", !technical && "hidden")}>
                          <span className="mb-0.5 block text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">Model version</span>
                          <select
                            value={overlaySel}
                            onChange={(e) => {
                              setOverlaySel(e.target.value);
                              setDeepLinkNotice(null);
                              if (viewMode !== "model" && overlayOn) setViewMode("model");
                            }}
                            className="h-8 w-full rounded border border-line bg-surface px-2 text-[11.5px] text-ink"
                            aria-label="Model and version"
                          >
                            {datasetExplainModels.map((m) => (
                              <option key={`${m.model_id}@${m.version}`} value={`${m.model_id}@${m.version}`}>
                                {m.model_id} · {m.version}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="mb-0.5 block text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">Explanation label</span>
                          <select
                            value={modelLabel}
                            onChange={(e) => setModelLabel(e.target.value)}
                            className="h-8 w-full rounded border border-line bg-surface px-2 text-[11.5px] text-ink"
                            aria-label="Explanation label"
                          >
                            {labelsForSelect.map((l) => (
                              <option key={l} value={l}>
                                {labelName(l)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      {overlayLayer && (
                        <div className="mt-2 flex items-center gap-2">
                          <label htmlFor="overlay-opacity" className="w-16 shrink-0 text-[11px] text-muted">
                            Heatmap opacity
                          </label>
                          <input
                            id="overlay-opacity"
                            type="range"
                            min={0.1}
                            max={0.9}
                            step={0.05}
                            value={overlayOpacity}
                            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                            className="h-1.5 min-w-0 flex-1"
                          />
                          <span className="tnum w-9 text-right font-mono text-[10.5px] text-muted">{Math.round(overlayOpacity * 100)}%</span>
                        </div>
                      )}
                      <p className="mt-2 text-[11px] leading-relaxed text-muted">
                        A heatmap shows which image regions most influenced this model&apos;s score for the chosen label. It does not locate an injury and is not a diagnosis.
                      </p>
                      {overlayOn && overlayEntry && pairCheck.ok && decodedOverlay && (
                        <div className="mt-2 rounded border border-teal/30 bg-teal-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                          <p className="font-medium">Verified overlay</p>
                          <p className="mt-0.5 font-mono text-[10px] text-muted">
                            {String(decodedOverlay.nSlices)} × {decodedOverlay.height} × {decodedOverlay.width} · {overlayEntry.method} · {overlayEntry.influence_source}
                          </p>
                          <p className="mt-0.5">
                            Model score for {labelName(overlayEntry.label)}: {(overlayEntry.prob * 100).toFixed(1)}% (threshold {(overlayEntry.threshold * 100).toFixed(1)}%) · {overlayEntry.outcome === "TP" || overlayEntry.outcome === "FP" ? "above" : "below"} threshold
                          </p>
                          {(overlayEntry.overlay_png_url || overlayEntry.overlay_svg_url) && (
                            <p className="mt-1 flex flex-wrap gap-2">
                              {overlayEntry.overlay_png_url && (
                                <a href={overlayEntry.overlay_png_url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                                  Stored overlay figure (PNG)
                                </a>
                              )}
                              {overlayEntry.overlay_svg_url && (
                                <a href={overlayEntry.overlay_svg_url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                                  Stored overlay figure (SVG)
                                </a>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                      {overlayOn && overlayStatus && !(overlayEntry && pairCheck.ok && decodedOverlay) && (
                        <div className="mt-2 rounded border border-warn/40 bg-warn-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                          <p>{typeof overlayStatus === "string" ? overlayStatus : null}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            {availablePlanes.filter((p) => p !== planeA).length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const p = availablePlanes.find((x) => x !== planeA);
                                  if (p) handlePlaneChange(p);
                                }}
                                className="font-medium text-accent hover:underline"
                              >
                                Try {planeName(availablePlanes.find((x) => x !== planeA) ?? "")}
                              </button>
                            )}
                            {capabilitiesRes.data?.explanations?.example &&
                              capabilitiesRes.data.explanations.example.case_id !== selectedCase?.case_id && (
                                <button type="button" onClick={() => openCompatibleExample(true)} className="font-medium text-accent hover:underline">
                                  Open a compatible verified example
                                </button>
                              )}
                          </div>
                        </div>
                      )}
                      {!overlayOn && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
                          Switch to Model input and tick <span className="font-medium text-muted">Show heatmap</span> above to check a stored explanation against the exact model stack.
                        </p>
                      )}
                    </>
                  )}
                </section>
              </div>

              {availablePlanes.length > 1 && !overlayOn && (
                <details className="mt-2 rounded-md border border-line bg-surface px-3 py-2 text-[12px]" data-tour="side-by-side">
                  <summary className="cursor-pointer select-none font-medium text-ink">Compare another plane side by side</summary>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[11.5px] text-ink">
                    <input type="checkbox" checked={showB} onChange={(e) => setShowB(e.target.checked)} className="h-3.5 w-3.5" />
                    Show {planeName(secondPlaneB)} next to {planeName(planeA)} ({viewMode === "preprocessed" ? "processed preview" : "original"})
                  </label>
                  {showB && (
                    <div className="mt-2 grid gap-2 lg:grid-cols-2">
                      <div className="min-w-0">
                        <SliceViewer
                          viewerId="side-b-viewer"
                          heading={`Side by side ${planeName(secondPlaneB)} view`}
                          slices={slicesDataB}
                          loading={genericBRes.loading || (Boolean(genericBRes.data) && !slicesDataB)}
                          error={genericBRes.error}
                          onRetry={genericBRes.reload}
                          planes={ALL_PLANES}
                          plane={secondPlaneB}
                          onPlaneChange={handlePlaneBChange}
                          planeAvailability={planeAvailability}
                          overlay={null}
                          compact
                          initialSlice={0}
                          resetKey={`b-${secondPlaneB}`}
                        />
                      </div>
                    </div>
                  )}
                </details>
              )}

              {!isStaticEducation() && (
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <Link href="/learn" className="font-medium text-accent hover:underline">
                    Guided lessons
                  </Link>
                  {capabilitiesRes.data?.matched_comparison?.available && capabilitiesRes.data.matched_comparison.url && (
                    <Link href={capabilitiesRes.data.matched_comparison.url} className="font-medium text-accent hover:underline">
                      Compare matched models
                    </Link>
                  )}
                  <Link href="/experiments" className="hover:text-ink hover:underline">
                    Experiments
                  </Link>
                  <Link href="/registry" className="hover:text-ink hover:underline">
                    Model registry
                  </Link>
                  <span className="text-faint">Synthetic data · education and research only</span>
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile / narrow-screen case browser drawer (desktop keeps the sticky sidebar). */}
      {browserOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 xl:hidden"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setBrowserOpen(false);
              caseButtonRef.current?.focus({ preventScroll: true });
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Browse examinations"
            className="fixed inset-y-0 left-0 flex w-[min(92vw,360px)] flex-col overflow-hidden bg-surface p-3 shadow-2xl"
          >
            <CaseBrowserPanel
              {...browserProps}
              onSelect={(caseId) => {
                handleSelectCase(caseId);
                caseButtonRef.current?.focus({ preventScroll: true });
              }}
              onClose={() => {
                setBrowserOpen(false);
                caseButtonRef.current?.focus({ preventScroll: true });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function waitingHintForStep(kind: TourStep["kind"] | undefined): string {
  switch (kind) {
    case "slice":
      return "Move the slider or use the arrow buttons. The step finishes when the new slice is on screen.";
    case "plane":
      return "Choose the named plane. The step finishes when that series is on screen.";
    case "model-input":
      return "Choose the view in the tab row above. The step finishes when the image is redrawn.";
    case "heatmap":
      return "Tick Show heatmap. The step finishes when the verified overlay is on screen.";
    case "quiz":
      return "Choose one answer.";
    default:
      return "Waiting for the image to update…";
  }
}

function resolveExactModel(models: ModelInfo[], modelId: string, version: string | null | undefined): ModelInfo | null {
  if (version) return models.find((m) => m.model_id === modelId && m.version === version) ?? null;
  return models.find((m) => m.model_id === modelId) ?? null;
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1500px]"><LoadingBlock label="Loading viewer workspace" rows={4} /></div>}>
      <WorkspaceInner />
    </Suspense>
  );
}
