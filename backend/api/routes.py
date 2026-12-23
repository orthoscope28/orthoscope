"""All /api routes for OrthoScope Research."""
from __future__ import annotations

import time

from fastapi import APIRouter, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse

from backend.api.deps import is_research_access, require_research_access, services
from backend.schemas import AnalyticsEventCreate, ExperimentCreate, FeedbackCreate
from research.utils import utc_now

router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------- system
@router.get("/health")
def health(request: Request):
    svc = services(request)
    s = svc.settings
    started = getattr(request.app.state, "started_at", time.time())
    up = round(time.time() - started, 1)
    try:
        cards = svc.datasets.list_cards()
        datasets_available = sum(1 for c in cards if c.get("status") == "available")
    except Exception:
        datasets_available = 0
    try:
        experiments_completed = sum(1 for r in svc.experiments.records() if r.get("status") == "completed")
    except Exception:
        experiments_completed = 0
    access = is_research_access(request)
    return {
        "status": "ok",
        "service": "orthoscope-research-api",
        "version": "2.0.0",
        "mode": s.mode,
        "research_access": access,
        "research_access_configured": access or s.mode == "research" or bool(s.research_token),
        "time": utc_now(),
        "synthetic": True,
        "uptime_s": up,
        "uptime_seconds": up,
        "datasets_available": datasets_available,
        "experiments_completed": experiments_completed,
    }


@router.get("/overview")
def overview(request: Request):
    return services(request).overview.overview()


@router.get("/validation/summary")
def validation_summary(request: Request):
    return services(request).overview.validation_summary()


@router.get("/capabilities")
def capabilities(request: Request):
    """Server-side record of what a visitor can actually open right now (public assets only)."""
    return services(request).capabilities.build()


# ---------------------------------------------------------------------- datasets
@router.get("/datasets")
def datasets(request: Request):
    return {"datasets": services(request).datasets.list_cards()}


# ---------------------------------------------------------------------- registries
@router.get("/anatomy")
def anatomy(request: Request):
    return services(request).registry.anatomy()


@router.get("/anatomy/{structure_id}")
def anatomy_structure(structure_id: str, request: Request):
    return services(request).registry.anatomy_structure(structure_id)


@router.get("/dataset-registry")
def dataset_registry(request: Request):
    return services(request).registry.dataset_registry()


@router.get("/tasks")
def tasks(request: Request):
    return services(request).registry.tasks()


@router.get("/datasets/{dataset_id}/summary")
def dataset_summary(dataset_id: str, request: Request):
    return services(request).datasets.summary(dataset_id, research_access=is_research_access(request), include_exams=True)


@router.post("/datasets/{dataset_id}/refresh")
def dataset_refresh(dataset_id: str, request: Request):
    """Explicit re-scan after an authorized change to a local dataset (cache is otherwise kept by fingerprint)."""
    require_research_access(request)
    return services(request).datasets.refresh(dataset_id)


# ---------------------------------------------------------------------- research cases
@router.get("/research-cases")
def research_cases(
    request: Request,
    dataset_id: str | None = None,
    split: str | None = None,
    label: str | None = None,
    plane: str | None = None,
    q: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    return services(request).cases.list_cases(
        dataset_id=dataset_id,
        split=split,
        label=label,
        plane=plane,
        q=q,
        limit=limit,
        offset=offset,
        research_access=is_research_access(request),
    )


@router.get("/research-cases/{case_id}/slices")
def research_case_slices(case_id: str, request: Request, plane: str | None = None, view: str = "raw"):
    return services(request).cases.get_slices(case_id, plane=plane, view=view, research_access=is_research_access(request))


@router.get("/research-cases/{case_id}/images")
def research_case_images(case_id: str, request: Request):
    """Multi-view radiograph study: image list with original-resolution URLs (no slice stack)."""
    return services(request).cases.list_images(case_id, research_access=is_research_access(request))


@router.get("/research-cases/{case_id}/images/{image_index}")
def research_case_image_file(case_id: str, image_index: int, request: Request):
    path, media_type = services(request).cases.image_file(case_id, image_index, research_access=is_research_access(request))
    return FileResponse(path, media_type=media_type)


# ---------------------------------------------------------------------- models
@router.get("/models")
def models(request: Request):
    return {"models": services(request).models.list_models()}


@router.get("/models/{model_id}/card")
def model_card(model_id: str, request: Request, version: str | None = None):
    return services(request).models.card(model_id, version=version)


@router.get("/models/{model_id}/explanations")
def model_explanations(
    model_id: str,
    request: Request,
    version: str | None = None,
    split: str | None = None,
    label: str | None = None,
    case_id: str | None = None,
    plane: str | None = None,
    exam_id: str | None = None,
):
    return services(request).models.explanations(
        model_id,
        version=version,
        split=split,
        label=label,
        case_id=case_id,
        plane=plane,
        exam_id=exam_id,
        research_access=is_research_access(request),
    )


@router.get("/models/{model_id}/input")
def model_input(model_id: str, request: Request, case_id: str = Query(...), plane: str = Query(...), version: str | None = None):
    """Exact run-specific model input stack for one case and plane (verified evaluation transform)."""
    return services(request).models.model_input(
        model_id, case_id=case_id, plane=plane, version=version, research_access=is_research_access(request)
    )


@router.get("/models/{model_id}/explanations/{explain_id}/input")
def model_explanation_input(model_id: str, explain_id: str, request: Request, version: str | None = None):
    """Model-input stack paired with one verified explanation map."""
    return services(request).models.explanation_input(model_id, explain_id, version=version, research_access=is_research_access(request))


@router.get("/models/{model_id}/explanations/{explain_id}/overlay")
def model_explanation_overlay(model_id: str, explain_id: str, request: Request, version: str | None = None):
    return services(request).models.explanation_overlay(model_id, explain_id, version=version, research_access=is_research_access(request))


@router.get("/models/{model_id}/explanations/{explain_id}/figure")
def model_explanation_figure(model_id: str, explain_id: str, request: Request, version: str | None = None, format: str = "png"):
    path, media_type = services(request).models.explanation_figure(model_id, explain_id, fmt=format, version=version, research_access=is_research_access(request))
    return FileResponse(path, media_type=media_type)


# ---------------------------------------------------------------------- experiments (presets before {exp_id})
@router.get("/experiments/presets")
def experiment_presets(request: Request):
    return services(request).experiments.presets()


@router.get("/experiments")
def experiments(
    request: Request,
    status: str | None = None,
    tag: str | None = None,
    dataset_id: str | None = None,
    synthetic: bool | None = None,
    limit: int = Query(default=200, ge=1, le=500),
):
    return {"experiments": services(request).experiments.list(status=status, tag=tag, dataset_id=dataset_id, synthetic=synthetic, limit=limit)}


@router.post("/experiments", status_code=201)
def queue_experiment(body: ExperimentCreate, request: Request):
    require_research_access(request)
    result = services(request).experiments.create(body, research_access=True)
    return JSONResponse(status_code=201, content=result)


@router.get("/experiments/{exp_id}")
def experiment_detail(exp_id: str, request: Request):
    return services(request).experiments.get(exp_id)


@router.get("/experiments/{exp_id}/metrics")
def experiment_metrics(exp_id: str, request: Request):
    return services(request).experiments.metrics(exp_id)


@router.get("/experiments/{exp_id}/figures")
def experiment_figures(exp_id: str, request: Request):
    return services(request).experiments.figures(exp_id)


@router.get("/experiments/{exp_id}/figures/{filename}")
def experiment_figure_file(exp_id: str, filename: str, request: Request):
    path, media_type = services(request).experiments.figure_file(exp_id, filename)
    return FileResponse(path, media_type=media_type)


@router.get("/experiments/{exp_id}/export")
def experiment_export(exp_id: str, request: Request, format: str = "csv"):
    path, media_type, filename = services(request).experiments.export_file(exp_id, format, research_access=is_research_access(request))
    return FileResponse(path, media_type=media_type, filename=filename)


@router.get("/experiments/{exp_id}/errors")
def experiment_errors(exp_id: str, request: Request, split: str | None = None):
    return services(request).experiments.errors(exp_id, split=split, research_access=is_research_access(request))


@router.get("/experiments/{exp_id}/repro-package")
def experiment_repro_package(exp_id: str, request: Request):
    """Sanitised reproducibility package built from stored artifacts (no weights, no private paths)."""
    return services(request).experiments.repro_package(exp_id, research_access=is_research_access(request))


# ---------------------------------------------------------------------- comparison
@router.get("/comparison")
def comparison(request: Request, ids: str = Query(..., description="Comma-separated completed experiment IDs"), split: str | None = None, n_boot: int = Query(default=400, ge=50, le=1000)):
    id_list = [i.strip() for i in ids.split(",") if i.strip()]
    return services(request).experiments.comparison(id_list, split=split, n_boot=n_boot)


@router.get("/comparison/plan")
def comparison_plan(request: Request, ids: str = Query(...), split: str | None = None):
    id_list = [i.strip() for i in ids.split(",") if i.strip()]
    return services(request).experiments.comparison_plan(id_list, split=split, research_access=is_research_access(request))


@router.get("/comparison/disagreement")
def comparison_disagreement(
    request: Request,
    ids: str = Query(..., description="Two completed experiment IDs"),
    label: str = "acl",
    split: str | None = None,
):
    id_list = [i.strip() for i in ids.split(",") if i.strip()]
    return services(request).experiments.disagreement(id_list, label=label, split=split, research_access=is_research_access(request))


@router.get("/comparison/export")
def comparison_export(request: Request, ids: str = Query(...), split: str | None = None, format: str = "csv"):
    id_list = [i.strip() for i in ids.split(",") if i.strip()]
    text, filename, media_type = services(request).experiments.comparison_export(id_list, split=split, fmt=format)
    return Response(content=text, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


# ---------------------------------------------------------------------- feedback & analytics
@router.post("/feedback", status_code=201)
def feedback(body: FeedbackCreate, request: Request):
    return services(request).analytics.submit_feedback(body, request=request)


@router.post("/analytics/events", status_code=202)
def analytics_event(body: AnalyticsEventCreate, request: Request):
    return services(request).analytics.record_event(body, request=request)


@router.get("/analytics/summary")
def analytics_summary(request: Request):
    return services(request).analytics.summary()


# ---------------------------------------------------------------------- docs
@router.get("/docs")
def docs(request: Request):
    return {"docs": services(request).docs.list_docs()}


@router.get("/docs/{slug}")
def doc_detail(slug: str, request: Request):
    return services(request).docs.get_doc(slug)
