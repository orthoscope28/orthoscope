"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Brain, Columns2, Info, Layers, Search, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Callout } from "@/components/ui/Callout";
import { LabelChip, OutcomeBadge, SplitBadge, SyntheticBadge } from "@/components/ui/DomainBadges";
import { Field, SelectInput, TextInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { SliceViewer } from "@/components/viewer/SliceViewer";
import { GuidedTour } from "@/components/workspace/GuidedTour";
import type { OverlayLayer } from "@/components/viewer/MriCanvas";
import { useApi, usePageView } from "@/lib/hooks";
import { track, createThrottledTracker } from "@/lib/analytics";
import { decodeOverlay } from "@/lib/decode";
import type {
  DatasetsResponse,
  ExplanationsResponse,
  ModelsResponse,
  OverlayResponse,
  ResearchCase,
  ResearchCasesResponse,
  SlicesResponse,
} from "@/lib/api";
import { fmtNum } from "@/lib/format";
import { LABELS, PLANES, labelName, planeName } from "@/lib/labels";

const ALL_PLANES: string[] = [...PLANES];

function defaultPlane(available: string[]): string {
  for (const p of ["sagittal", "coronal", "axial"]) if (available.includes(p)) return p;
  return available[0] ?? "sagittal";
}

function otherPlane(available: string[], first: string): string {
  for (const p of ["axial", "coronal", "sagittal"]) if (available.includes(p) && p !== first) return p;
  return first;
}

function pickDefaultCase(cases: ResearchCase[]): ResearchCase | null {
  if (cases.length === 0) return null;
  return cases.find((c) => c.split === "test") ?? cases[0];
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="p-2">
          <LoadingBlock rows={6} label="Loading workspace" />
        </div>
      }
    >
      <WorkspaceInner />
    </Suspense>
  );
}

function WorkspaceInner() {
  usePageView("workspace");
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialCase = searchParams.get("case");
  const initialModel = searchParams.get("model");
  const initialLabel = searchParams.get("label");
  const initialPlaneParam = searchParams.get("plane");

  const trackUi = useMemo(() => createThrottledTracker("workspace_interaction", "workspace", 3000), []);

  /* ----------------------------- datasets & cases ----------------------------- */
  const datasetsRes = useApi<DatasetsResponse>("/api/datasets");
  const datasetOptions = useMemo(() => {
    const all = datasetsRes.data?.datasets ?? [];
    const available = all.filter((d) => d.status === "available");
    const demo = available.filter((d) => d.public_demo);
    return demo.length > 0 ? demo : available;
  }, [datasetsRes.data]);
  const [datasetId, setDatasetId] = useState("");
  useEffect(() => {
    if (datasetOptions.length === 0) return;
    if (!datasetId || !datasetOptions.some((d) => d.id === datasetId)) setDatasetId(datasetOptions[0].id);
  }, [datasetOptions, datasetId]);
  const dataset = datasetOptions.find((d) => d.id === datasetId) ?? null;

  const casesRes = useApi<ResearchCasesResponse>(datasetId ? `/api/research-cases?dataset_id=${encodeURIComponent(datasetId)}&limit=500` : null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [splitFilter, setSplitFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [search, setSearch] = useState("");

  const allCases = casesRes.data?.cases ?? [];
  const splitCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allCases.length };
    for (const c of allCases) counts[c.split] = (counts[c.split] ?? 0) + 1;
    return counts;
  }, [allCases]);

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCases.filter((c) => {
      if (splitFilter !== "all" && c.split !== splitFilter) return false;
      if (labelFilter !== "all" && !(c.labels && c.labels[labelFilter] === 1)) return false;
      if (q && !c.exam_id.toLowerCase().includes(q) && !c.case_id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allCases, splitFilter, labelFilter, search]);

  // Initial / default case selection
  const initialisedCase = useRef(false);
  useEffect(() => {
    if (!casesRes.data) return;
    const cases = casesRes.data.cases;
    if (cases.length === 0) {
      setSelectedCaseId(null);
      return;
    }
    setSelectedCaseId((prev) => {
      if (prev && cases.some((c) => c.case_id === prev)) return prev;
      if (!initialisedCase.current && initialCase && cases.some((c) => c.case_id === initialCase)) {
        initialisedCase.current = true;
        return initialCase;
      }
      const picked = pickDefaultCase(cases);
      return picked ? picked.case_id : null;
    });
  }, [casesRes.data, initialCase]);

  const selectedCase = useMemo(() => allCases.find((c) => c.case_id === selectedCaseId) ?? null, [allCases, selectedCaseId]);
  const availablePlanes = selectedCase?.planes_available ?? [];

  /* ----------------------------- viewer state ----------------------------- */
  const [planeA, setPlaneA] = useState("sagittal");
  const [planeB, setPlaneB] = useState("axial");
  const [viewMode, setViewMode] = useState<"raw" | "preprocessed">("raw");
  const [showB, setShowB] = useState(false);
  const overlayOnRef = useRef(false);

  useEffect(() => {
    if (!selectedCase) return;
    const avail = selectedCase.planes_available;
    const a = initialPlaneParam && avail.includes(initialPlaneParam) ? initialPlaneParam : defaultPlane(avail);
    setPlaneA(a);
    setPlaneB(otherPlane(avail, a));
    // Keep the preprocessed view when an overlay stays active so heatmap slice indices stay aligned.
    setViewMode(overlayOnRef.current ? "preprocessed" : "raw");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCase?.case_id]);

  const planeAvailability = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const p of ALL_PLANES) map[p] = availablePlanes.includes(p);
    return map;
  }, [availablePlanes]);

  const slicesAPath = selectedCaseId && selectedCase ? `/api/research-cases/${encodeURIComponent(selectedCaseId)}/slices?plane=${planeA}&view=${viewMode}` : null;
  const slicesA = useApi<SlicesResponse>(slicesAPath);
  const slicesBPath = showB && selectedCaseId && selectedCase ? `/api/research-cases/${encodeURIComponent(selectedCaseId)}/slices?plane=${planeB}&view=${viewMode}` : null;
  const slicesB = useApi<SlicesResponse>(slicesBPath);

  /* ----------------------------- models & overlay ----------------------------- */
  const modelsRes = useApi<ModelsResponse>("/api/models");
  const explainModels = useMemo(() => (modelsRes.data?.models ?? []).filter((m) => m.has_explanations && !m.restricted), [modelsRes.data]);
  const [overlaySel, setOverlaySel] = useState("");
  const [overlayLabel, setOverlayLabel] = useState<string>("abnormal");
  const [overlayOn, setOverlayOn] = useState(false);
  const [opacity, setOpacity] = useState(0.5);
  const appliedInitialOverlay = useRef(false);
  overlayOnRef.current = overlayOn;

  useEffect(() => {
    if (overlaySel && explainModels.some((m) => `${m.model_id}@${m.version}` === overlaySel)) return;
    if (explainModels.length === 0) return;
    setOverlaySel(`${explainModels[0].model_id}@${explainModels[0].version}`);
  }, [explainModels, overlaySel]);

  // Apply deep-link parameters (?model=&label=) once cases + models are ready
  useEffect(() => {
    if (!initialModel || appliedInitialOverlay.current) return;
    if (!selectedCase || explainModels.length === 0) return;
    const m = explainModels.find((x) => x.model_id === initialModel) ?? explainModels[0];
    appliedInitialOverlay.current = true;
    setOverlaySel(`${m.model_id}@${m.version}`);
    if (initialLabel && (LABELS as readonly string[]).includes(initialLabel)) setOverlayLabel(initialLabel);
    setOverlayOn(true);
    setViewMode("preprocessed");
  }, [initialModel, initialLabel, selectedCase, explainModels]);

  const [ovModelId, ovVersion] = useMemo(() => {
    if (!overlaySel) return ["", ""];
    const idx = overlaySel.lastIndexOf("@");
    return idx > 0 ? [overlaySel.slice(0, idx), overlaySel.slice(idx + 1)] : [overlaySel, ""];
  }, [overlaySel]);

  const explainPath =
    overlayOn && ovModelId && selectedCase
      ? `/api/models/${encodeURIComponent(ovModelId)}/explanations?version=${encodeURIComponent(ovVersion)}&case_id=${encodeURIComponent(selectedCase.case_id)}&label=${encodeURIComponent(overlayLabel)}&plane=${encodeURIComponent(planeA)}`
      : null;
  const explainRes = useApi<ExplanationsResponse>(explainPath);

  const overlayEntry = useMemo(() => {
    if (!explainRes.data || !selectedCase) return null;
    return explainRes.data.entries.find((e) => e.case_id === selectedCase.case_id && e.label === overlayLabel && e.plane === planeA) ?? null;
  }, [explainRes.data, selectedCase, overlayLabel, planeA]);

  const overlayPath =
    overlayOn && overlayEntry && ovModelId && viewMode === "preprocessed"
      ? `/api/models/${encodeURIComponent(ovModelId)}/explanations/${encodeURIComponent(overlayEntry.explain_id)}/overlay?version=${encodeURIComponent(ovVersion)}`
      : null;
  const overlayRes = useApi<OverlayResponse>(overlayPath);
  const decodedOverlay = useMemo(() => {
    // Guard against a previous response that is still stored while a new overlay loads.
    if (!overlayRes.data || !overlayEntry || overlayRes.data.explain_id !== overlayEntry.explain_id) return null;
    try {
      return decodeOverlay(overlayRes.data);
    } catch {
      return null;
    }
  }, [overlayRes.data, overlayEntry]);

  const overlayLayer = useMemo<OverlayLayer | null>(() => {
    if (!overlayOn || viewMode !== "preprocessed" || !decodedOverlay) return null;
    return { overlay: decodedOverlay, opacity };
  }, [overlayOn, viewMode, decodedOverlay, opacity]);

  // Count demonstration interaction once each time an overlay is actually shown
  useEffect(() => {
    if (overlayOn && overlayEntry && decodedOverlay) {
      track("demo_interaction", "workspace", { action: "show_overlay", label: overlayEntry.label });
    }
  }, [overlayOn, overlayEntry, decodedOverlay]);

  const overlaySuggestions = useMemo(() => {
    if (!explainRes.data) return [];
    const seen = new Set<string>();
    return explainRes.data.available_cases
      .filter((c) => c.label === overlayLabel)
      .filter((c) => (seen.has(c.case_id) ? false : (seen.add(c.case_id), true)))
      .slice(0, 8);
  }, [explainRes.data, overlayLabel]);

  const topSlices = useMemo(() => {
    if (!overlayEntry) return [];
    return [...overlayEntry.slice_influence].sort((a, b) => b.influence - a.influence).slice(0, 5);
  }, [overlayEntry]);
  const maxInfluence = topSlices.length > 0 ? Math.max(...topSlices.map((s) => s.influence), 1e-6) : 1;

  /* ----------------------------- handlers ----------------------------- */
  const selectCase = useCallback(
    (caseId: string) => {
      setSelectedCaseId(caseId);
      trackUi({ action: "select_case" });
      router.replace(`/workspace?case=${encodeURIComponent(caseId)}`, { scroll: false });
    },
    [router, trackUi],
  );

  const handlePlaneA = (p: string) => {
    setPlaneA(p);
    if (planeB === p) setPlaneB(otherPlane(availablePlanes, p));
    trackUi({ action: "plane_a", plane: p });
  };
  const handleViewMode = (v: "raw" | "preprocessed") => {
    setViewMode(v);
    trackUi({ action: "view_mode", view: v });
  };
  const handleOverlayToggle = (on: boolean) => {
    setOverlayOn(on);
    if (on && viewMode !== "preprocessed") setViewMode("preprocessed");
    trackUi({ action: on ? "overlay_on" : "overlay_off" });
  };

  const overlayStatus = useMemo(() => {
    if (!selectedCase || !overlayOn) return null;
    if (viewMode !== "preprocessed") return "Switch to the Preprocessed view to align slice indices with the explanation heatmaps (the maps were computed on the preprocessed, capped slice stack).";
    if (explainRes.loading) return "Loading explanation entry…";
    if (explainRes.error) return "Explanation entry unavailable — see the Explainable AI panel.";
    if (!overlayEntry) return "No explanation map exists for this case, label and plane — see the Explainable AI panel for available cases.";
    if (overlayRes.loading) return "Loading heatmap overlay…";
    if (overlayRes.error) return "Heatmap overlay unavailable — see the Explainable AI panel.";
    return `Overlay: ${labelName(overlayLabel)} · ${overlayEntry.method} · ${overlayEntry.outcome} (p = ${fmtNum(overlayEntry.prob, 3)}, threshold ${fmtNum(overlayEntry.threshold, 3)}) · map covers up to ${overlayEntry.n_slices} preprocessed slices`;
  }, [selectedCase, overlayOn, viewMode, explainRes.loading, explainRes.error, overlayEntry, overlayRes.loading, overlayRes.error, overlayLabel]);

  /* ----------------------------- render ----------------------------- */
  const datasetsLoading = datasetsRes.loading;
  const noDataset = !datasetsLoading && !datasetsRes.error && datasetOptions.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Interactive MRI viewer"
        title="Imaging Workspace"
        subtitle="Inspect research MRI series slice by slice, compare planes side by side and overlay Grad-CAM explanations. Research visualization only — not for diagnosis or clinical decision-making."
      />

      <GuidedTour />

      {datasetsLoading && <LoadingBlock rows={4} label="Loading datasets" />}
      {!datasetsLoading && datasetsRes.error && <ErrorPanel error={datasetsRes.error} onRetry={datasetsRes.reload} title="Datasets could not be loaded" />}
      {noDataset && (
        <EmptyState
          icon={<Layers size={22} aria-hidden />}
          title="No viewable research dataset is available"
          description="The public demonstration shows only public-demo datasets (the synthetic MRNet-format fixture). Generate it with python -m research.data.synthetic, or use the authorized local research environment for restricted datasets. Real patient scans cannot be uploaded to this platform."
        />
      )}

      {!datasetsLoading && !datasetsRes.error && datasetOptions.length > 0 && (
        <div className="grid gap-5 xl:grid-cols-[310px_minmax(0,1fr)]">
          {/* ------------------------- case browser ------------------------- */}
          <Panel title="Research cases" subtitle="Select an authorized examination." padded={false} className="self-start xl:sticky xl:top-6">
            <div className="space-y-3 border-b border-line px-4 py-3.5">
              {datasetOptions.length > 1 && (
                <Field label="Dataset" htmlFor="ws-dataset">
                  <SelectInput
                    id="ws-dataset"
                    value={datasetId}
                    onChange={(e) => {
                      setDatasetId(e.target.value);
                      setSelectedCaseId(null);
                      initialisedCase.current = false;
                    }}
                  >
                    {datasetOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.synthetic ? "synthetic" : "real"})
                      </option>
                    ))}
                  </SelectInput>
                </Field>
              )}
              {dataset && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <SyntheticBadge synthetic={dataset.synthetic} />
                  <Badge tone="neutral">v{dataset.version}</Badge>
                  <Badge tone={dataset.public_demo ? "blue" : "amber"}>{dataset.public_demo ? "Public demo cases" : "Restricted local data"}</Badge>
                </div>
              )}
              <SegmentedTabs
                ariaLabel="Filter cases by split"
                size="sm"
                value={splitFilter}
                onChange={setSplitFilter}
                tabs={[
                  { id: "all", label: "All", count: splitCounts.all ?? 0 },
                  { id: "test", label: "Test", count: splitCounts.test ?? 0 },
                  { id: "val", label: "Val", count: splitCounts.val ?? 0 },
                  { id: "train", label: "Train", count: splitCounts.train ?? 0 },
                ]}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ws-label-filter" className="mb-1 block text-[11px] font-semibold text-muted">
                    Label
                  </label>
                  <SelectInput id="ws-label-filter" value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)} className="h-8 text-xs">
                    <option value="all">Any label</option>
                    {LABELS.map((l) => (
                      <option key={l} value={l}>
                        {labelName(l)} positive
                      </option>
                    ))}
                  </SelectInput>
                </div>
                <div>
                  <label htmlFor="ws-search" className="mb-1 block text-[11px] font-semibold text-muted">
                    Exam ID
                  </label>
                  <div className="relative">
                    <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
                    <TextInput id="ws-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="h-8 pl-7 text-xs" inputMode="search" />
                  </div>
                </div>
              </div>
            </div>

            <div className="scroll-thin max-h-[420px] overflow-y-auto px-2 py-2 xl:max-h-[560px]">
              {casesRes.loading && (
                <div className="px-2 py-1">
                  <LoadingBlock rows={4} label="Loading research cases" />
                </div>
              )}
              {!casesRes.loading && casesRes.error && <ErrorPanel error={casesRes.error} onRetry={casesRes.reload} className="m-1" title="Cases could not be loaded" />}
              {!casesRes.loading && !casesRes.error && filteredCases.length === 0 && (
                <p className="px-2 py-6 text-center text-xs text-muted">No research cases match the current filters.</p>
              )}
              {!casesRes.loading && !casesRes.error && filteredCases.length > 0 && (
                <ul className="space-y-1">
                  {filteredCases.map((c) => {
                    const active = c.case_id === selectedCaseId;
                    return (
                      <li key={c.case_id}>
                        <button
                          type="button"
                          onClick={() => selectCase(c.case_id)}
                          aria-pressed={active}
                          className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${active ? "border-accent bg-accent-soft" : "border-transparent hover:border-line hover:bg-surface2"}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-semibold text-ink">Exam {c.exam_id}</span>
                            <SplitBadge split={c.split} />
                            <span className="tnum ml-auto text-[11px] text-muted">{c.n_slices_total} slices</span>
                            {c.missing_planes.length > 0 && (
                              <span title={`Missing plane(s): ${c.missing_planes.map(planeName).join(", ")}`} className="text-warn">
                                <TriangleAlert size={13} aria-label={`Missing plane(s): ${c.missing_planes.map(planeName).join(", ")}`} />
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {c.labels ? (
                              LABELS.map((l) => <LabelChip key={l} label={l} positive={c.labels?.[l] === 1} />)
                            ) : (
                              <span className="text-[11px] text-muted">No labels stored</span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="border-t border-line px-4 py-2 text-[11px] text-muted">
              Showing {filteredCases.length} of {allCases.length} case{allCases.length === 1 ? "" : "s"}
              {casesRes.data?.access_note ? ` · ${casesRes.data.access_note}` : ""}
            </div>
          </Panel>

          {/* ------------------------- viewer column ------------------------- */}
          <div className="min-w-0 space-y-4">
            {!selectedCase && !casesRes.loading && !casesRes.error && (
              <EmptyState title="Select a research case" description="Choose a case from the list to load its MRI series." />
            )}
            {selectedCase && (
              <div className="rounded-xl border border-line bg-surface px-4 py-3 card-shadow">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="font-mono text-sm font-semibold text-ink">Exam {selectedCase.exam_id}</span>
                  <span className="font-mono text-[11px] text-faint">{selectedCase.case_id}</span>
                  <SplitBadge split={selectedCase.split} />
                  <SyntheticBadge synthetic={selectedCase.synthetic} />
                  <Badge tone={selectedCase.public_demo ? "blue" : "amber"}>{selectedCase.public_demo ? "Public demo" : "Restricted"}</Badge>
                  <span className="ml-auto flex flex-wrap items-center gap-1.5">
                    {LABELS.map((l) => (
                      <LabelChip key={l} label={l} positive={selectedCase.labels?.[l] === 1} showNegative />
                    ))}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                  <span>
                    Planes:{" "}
                    {ALL_PLANES.map((p) => (
                      <span key={p} className="mr-2 inline-flex items-center gap-1">
                        {planeName(p)}{" "}
                        {selectedCase.planes_available.includes(p) ? (
                          <span className="tnum font-mono text-ink">{selectedCase.slices[p] ?? "?"} sl</span>
                        ) : (
                          <span className="font-medium text-warn">missing</span>
                        )}
                      </span>
                    ))}
                  </span>
                  <span>{selectedCase.n_slices_total} slices total</span>
                  {slicesA.data?.note && <span className="w-full text-faint">{slicesA.data.note}</span>}
                </div>
              </div>
            )}

            {selectedCase && (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <SegmentedTabs
                    ariaLabel="Image view: raw or preprocessed"
                    value={viewMode}
                    onChange={(v) => handleViewMode(v as "raw" | "preprocessed")}
                    tabs={[
                      { id: "raw", label: "Raw stored slices" },
                      { id: "preprocessed", label: "Preprocessed" },
                    ]}
                  />
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
                    <input type="checkbox" checked={showB} onChange={(e) => { setShowB(e.target.checked); if (e.target.checked) trackUi({ action: "side_by_side_on" }); }} className="h-3.5 w-3.5" />
                    <Columns2 size={14} className="text-muted" aria-hidden />
                    Side-by-side comparison
                  </label>
                  <span className="text-[11px] text-muted">Viewer A uses {planeName(planeA)}{showB ? ` · viewer B uses ${planeName(planeB)}` : ""}</span>
                </div>

                <div className={`grid gap-4 ${showB ? "lg:grid-cols-2" : "grid-cols-1"}`}>
                  <SliceViewer
                    viewerId="viewer-a"
                    heading="Series A"
                    slices={slicesA.data}
                    loading={slicesA.loading}
                    error={slicesA.error}
                    onRetry={slicesA.reload}
                    planes={ALL_PLANES}
                    plane={planeA}
                    onPlaneChange={handlePlaneA}
                    planeAvailability={planeAvailability}
                    overlay={overlayLayer}
                    overlayStatus={overlayStatus}
                    onInteract={(action) => trackUi({ action: `viewer_a_${action}` })}
                  />
                  {showB && (
                    <SliceViewer
                      viewerId="viewer-b"
                      heading="Series B"
                      slices={slicesB.data}
                      loading={slicesB.loading}
                      error={slicesB.error}
                      onRetry={slicesB.reload}
                      planes={ALL_PLANES}
                      plane={planeB}
                      onPlaneChange={(p) => {
                        setPlaneB(p);
                        trackUi({ action: "plane_b", plane: p });
                      }}
                      planeAvailability={planeAvailability}
                      onInteract={(action) => trackUi({ action: `viewer_b_${action}` })}
                      compact
                    />
                  )}
                </div>
                {showB && (
                  <Callout tone="neutral" icon={<Info size={15} aria-hidden />}>
                    Each series has independent controls (plane, slice, zoom, pan, brightness, contrast, invert). Navigation is not synchronized because spatial alignment between series is not verified.
                  </Callout>
                )}

                <div className="grid gap-5 lg:grid-cols-2">
                  {/* ------------------------- Explainable AI panel ------------------------- */}
                  <Panel
                    title="Explainable AI overlay"
                    subtitle="Grad-CAM heatmaps and slice-influence rankings show which regions and slices influenced a model's experimental output for one label. They illustrate model sensitivity only; they do not establish injury location or prove that a specific tissue abnormality was detected."
                  >
                    {modelsRes.loading && <LoadingBlock rows={2} label="Loading registered models" />}
                    {!modelsRes.loading && modelsRes.error && <ErrorPanel error={modelsRes.error} onRetry={modelsRes.reload} title="Models could not be loaded" />}
                    {!modelsRes.loading && !modelsRes.error && explainModels.length === 0 && (
                      <EmptyState icon={<Brain size={22} aria-hidden />} title="No explanation gallery is available" description="Explanation maps are generated for registered models during training. Train a model first, or open the Explanations section on an experiment page." />
                    )}
                    {explainModels.length > 0 && (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Registered model" htmlFor="ov-model">
                            <SelectInput
                              id="ov-model"
                              value={overlaySel}
                              onChange={(e) => {
                                setOverlaySel(e.target.value);
                                trackUi({ action: "overlay_model" });
                              }}
                            >
                              {explainModels.map((m) => (
                                <option key={`${m.model_id}@${m.version}`} value={`${m.model_id}@${m.version}`}>
                                  {m.model_id} {m.version} — {m.aggregation ?? "model"} aggregation
                                </option>
                              ))}
                            </SelectInput>
                          </Field>
                          <Field label="Output label" htmlFor="ov-label">
                            <SelectInput
                              id="ov-label"
                              value={overlayLabel}
                              onChange={(e) => {
                                setOverlayLabel(e.target.value);
                                trackUi({ action: "overlay_label" });
                              }}
                            >
                              {LABELS.map((l) => (
                                <option key={l} value={l}>
                                  {labelName(l)}
                                </option>
                              ))}
                            </SelectInput>
                          </Field>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-ink">
                            <input type="checkbox" checked={overlayOn} onChange={(e) => handleOverlayToggle(e.target.checked)} disabled={!selectedCase} className="h-4 w-4" />
                            Show overlay
                          </label>
                          <div className="flex min-w-[190px] flex-1 items-center gap-2.5">
                            <label htmlFor="ov-opacity" className="text-[11px] font-semibold text-muted">
                              Opacity
                            </label>
                            <input
                              id="ov-opacity"
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={Math.round(opacity * 100)}
                              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                              disabled={!overlayOn}
                              className="h-1.5 flex-1"
                            />
                            <span className="tnum w-10 shrink-0 text-right font-mono text-[11px] text-muted">{Math.round(opacity * 100)}%</span>
                          </div>
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-muted">
                          The overlay is drawn on the <strong className="font-medium text-ink">Preprocessed</strong> view of Series A so slice indices match the explanation maps (computed on the capped, preprocessed slice stack). Enabling the overlay switches the view automatically.
                        </p>

                        {overlayOn && !selectedCase && <p className="mt-2 text-xs text-muted">Select a case to enable the overlay.</p>}

                        {overlayOn && selectedCase && (
                          <div className="mt-4 space-y-3">
                            {explainRes.loading && <LoadingBlock rows={2} label="Loading explanation entries" />}
                            {!explainRes.loading && explainRes.error && <ErrorPanel error={explainRes.error} onRetry={explainRes.reload} title="Explanations could not be loaded" />}
                            {!explainRes.loading && !explainRes.error && explainRes.data && !overlayEntry && (
                              <Callout tone="neutral" title="No explanation entry for this selection">
                                <p>
                                  Model <code className="font-mono">{ovModelId} {ovVersion}</code> has no stored explanation for exam {selectedCase.exam_id}, label {labelName(overlayLabel)}, plane {planeName(planeA)}.
                                </p>
                                {overlaySuggestions.length > 0 && (
                                  <div className="mt-2">
                                    <div className="mb-1.5 text-[11px] font-semibold text-muted">Available cases for {labelName(overlayLabel)}:</div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {overlaySuggestions.map((c) => (
                                        <button
                                          key={c.case_id}
                                          type="button"
                                          onClick={() => selectCase(c.case_id)}
                                          className="rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent"
                                        >
                                          exam {c.exam_id} · {c.outcome} · p={fmtNum(c.prob, 2)}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </Callout>
                            )}
                            {overlayEntry && (
                              <div className="rounded-lg border border-line bg-surface2 p-3.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <OutcomeBadge outcome={overlayEntry.outcome} long />
                                  <Badge tone="violet">p = {fmtNum(overlayEntry.prob, 3)}</Badge>
                                  <Badge tone="neutral">threshold {fmtNum(overlayEntry.threshold, 3)}</Badge>
                                  <span className="ml-auto font-mono text-[11px] text-muted">{overlayEntry.explain_id}</span>
                                </div>
                                <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
                                  <div>
                                    <dt className="text-faint">Method</dt>
                                    <dd className="font-medium text-ink">{overlayEntry.method}</dd>
                                  </div>
                                  <div>
                                    <dt className="text-faint">Slice influence source</dt>
                                    <dd className="font-medium text-ink">{overlayEntry.influence_source === "attention_weight" ? "Gated-attention weights" : "Grad-CAM energy"}</dd>
                                  </div>
                                  <div>
                                    <dt className="text-faint">Most influential slice</dt>
                                    <dd className="tnum font-medium text-ink">
                                      {overlayEntry.target_slice + 1} of {overlayEntry.n_slices}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-faint">Research label (ground truth)</dt>
                                    <dd className="font-medium text-ink">{overlayEntry.y_true === 1 ? "Positive" : "Negative"}</dd>
                                  </div>
                                </dl>
                                <div className="mt-3">
                                  <div className="mb-1.5 text-[11px] font-semibold text-muted">Top influential slices</div>
                                  <ul className="space-y-1">
                                    {topSlices.map((s) => (
                                      <li key={s.slice} className="flex items-center gap-2 text-[11px]">
                                        <span className="w-14 shrink-0 font-mono text-muted">slice {s.slice + 1}</span>
                                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface3">
                                          <span className="block h-full rounded-full bg-teal" style={{ width: `${Math.max(3, Math.round((s.influence / maxInfluence) * 100))}%` }} />
                                        </span>
                                        <span className="tnum w-14 text-right font-mono text-ink">{fmtNum(s.influence, 3)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                                  {overlayRes.loading && <span className="text-muted">Loading heatmap overlay…</span>}
                                  {!overlayRes.loading && !overlayRes.error && decodedOverlay && (
                                    <span className="text-muted">
                                      Heatmap loaded: {decodedOverlay.nSlices} slices × {decodedOverlay.height}×{decodedOverlay.width} · opacity {Math.round(opacity * 100)}%
                                    </span>
                                  )}
                                  {overlayEntry.overlay_png_url && (
                                    <span className="ml-auto flex gap-3">
                                      <a className="font-medium text-accent hover:underline" href={overlayEntry.overlay_png_url} target="_blank" rel="noreferrer">
                                        Overlay figure (PNG)
                                      </a>
                                      {overlayEntry.overlay_svg_url && (
                                        <a className="font-medium text-accent hover:underline" href={overlayEntry.overlay_svg_url} target="_blank" rel="noreferrer">
                                          SVG
                                        </a>
                                      )}
                                    </span>
                                  )}
                                </div>
                                {overlayRes.error && <ErrorPanel error={overlayRes.error} onRetry={overlayRes.reload} title="Overlay heatmap could not be loaded" className="mt-3" />}
                                <p className="mt-3 border-t border-line pt-2.5 text-[11px] leading-relaxed text-muted">
                                  {explainRes.data?.disclaimer ?? "Explanation maps illustrate model sensitivity for a given output. They do not establish anatomical injury location and are not for clinical decision-making."}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </Panel>

                  {/* ------------------------- Preprocessing panel ------------------------- */}
                  <Panel title="Preprocessing comparison" subtitle="Compare raw stored slices with the deterministic preprocessing pipeline that models receive. Toggling the view resets slice position and zoom.">
                    <div className="flex flex-wrap items-center gap-3">
                      <SegmentedTabs
                        ariaLabel="Preprocessing view toggle"
                        value={viewMode}
                        onChange={(v) => handleViewMode(v as "raw" | "preprocessed")}
                        tabs={[
                          { id: "raw", label: "Raw" },
                          { id: "preprocessed", label: "Preprocessed" },
                        ]}
                      />
                      {viewMode === "preprocessed" ? <Badge tone="teal">Showing preprocessed view</Badge> : <Badge tone="neutral">Showing raw view</Badge>}
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-line bg-surface2 p-3 text-xs leading-relaxed">
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Series currently loaded</div>
                        {slicesA.loading && <span className="text-muted">Loading…</span>}
                        {slicesA.error && <span className="text-danger">Plane not available for this exam.</span>}
                        {slicesA.data && (
                          <dl className="space-y-1">
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">Plane</dt>
                              <dd className="font-medium text-ink">{planeName(slicesA.data.plane)}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">View</dt>
                              <dd className="font-medium text-ink">{slicesA.data.view === "raw" ? "Raw stored slices" : "Preprocessed (model input)"}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">Shape</dt>
                              <dd className="tnum font-mono text-ink">
                                {slicesA.data.shape[0]}×{slicesA.data.shape[1]}×{slicesA.data.shape[2]}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">Stored dtype</dt>
                              <dd className="font-mono text-ink">{slicesA.data.dtype}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">Intensity min / max</dt>
                              <dd className="tnum font-mono text-ink">
                                {fmtNum(slicesA.data.scale.data_min, 3)} / {fmtNum(slicesA.data.scale.data_max, 3)}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">Intensity mean ± std</dt>
                              <dd className="tnum font-mono text-ink">
                                {fmtNum(slicesA.data.intensity.mean, 3)} ± {fmtNum(slicesA.data.intensity.std, 3)}
                              </dd>
                            </div>
                          </dl>
                        )}
                      </div>

                      <div className="rounded-lg border border-line bg-surface2 p-3 text-xs leading-relaxed">
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Model input pipeline</div>
                        {viewMode === "preprocessed" && slicesA.data?.preprocessing ? (
                          <div>
                            <dl className="space-y-1">
                              {slicesA.data.preprocessing.intensity && (
                                <div className="flex justify-between gap-3">
                                  <dt className="text-muted">Intensity normalization</dt>
                                  <dd className="font-medium text-ink">{String(slicesA.data.preprocessing.intensity)}</dd>
                                </div>
                              )}
                              {slicesA.data.preprocessing.percentile && (
                                <div className="flex justify-between gap-3">
                                  <dt className="text-muted">Percentiles (per slice)</dt>
                                  <dd className="tnum font-mono text-ink">{slicesA.data.preprocessing.percentile.join(" – ")}</dd>
                                </div>
                              )}
                              {slicesA.data.preprocessing.max_slices !== undefined && slicesA.data.preprocessing.max_slices !== null && (
                                <div className="flex justify-between gap-3">
                                  <dt className="text-muted">Slice cap</dt>
                                  <dd className="tnum font-mono text-ink">≤ {String(slicesA.data.preprocessing.max_slices)} slices (even)</dd>
                                </div>
                              )}
                              {(slicesA.data.preprocessing.applied_input_size ?? slicesA.data.preprocessing.input_size) !== undefined &&
                                (slicesA.data.preprocessing.applied_input_size ?? slicesA.data.preprocessing.input_size) !== null && (
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted">Resize (bilinear)</dt>
                                    <dd className="tnum font-mono text-ink">
                                      {String(slicesA.data.preprocessing.applied_input_size ?? slicesA.data.preprocessing.input_size)}×{String(slicesA.data.preprocessing.applied_input_size ?? slicesA.data.preprocessing.input_size)}
                                    </dd>
                                  </div>
                                )}
                            </dl>
                            {slicesA.data.preprocessing.description && <p className="mt-2 text-[11px] text-muted">{slicesA.data.preprocessing.description}</p>}
                          </div>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-muted">
                            <li>Per-slice percentile intensity normalization (default 0.5–99.5) → scale to [0, 1].</li>
                            <li>Optional even subsampling of slices to a fixed cap.</li>
                            <li>Bilinear resize of each slice to the configured square input size.</li>
                            <li>Missing planes are masked, never imputed with synthetic pixels.</li>
                            <li>Training-only augmentation (rotation, translation, scale, gamma, noise) is not applied to this view.</li>
                          </ul>
                        )}
                        {viewMode === "raw" && <p className="mt-2 text-[11px] text-muted">Switch to <strong className="font-medium text-ink">Preprocessed</strong> to see the exact parameters and processed slices a model receives.</p>}
                      </div>
                    </div>
                    <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                      Preprocessing is deterministic and identical for training and evaluation within an experiment; each experiment logs the exact values it used in its configuration and model card. The stored dataset is never modified by this view.
                    </p>
                  </Panel>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
