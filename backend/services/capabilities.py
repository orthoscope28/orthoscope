"""Server-side capability record computed from verified local assets.

One source of truth for the homepage, navigation, tour, About, registry, workspace
and deep links: what a visitor can open right now. In every mode only public-demo
assets are counted; restricted dataset availability is never revealed here.
"""
from __future__ import annotations

from pathlib import Path
from urllib.parse import quote

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from backend.services.datasets import DatasetService
from backend.services.experiments import ExperimentService
from backend.services.models import ModelService
from research.config import DISCLAIMER, LABELS
from research.data.adapters import dataset_adapter
from research.utils import utc_now

SPLIT_ORDER = ["test", "val", "train"]
SIX_PLANES = ["axial", "coronal", "sagittal"]

LESSONS = [
    {"id": "mri_basics", "title": "What is an MRI?", "url": "/learn#mri_basics", "minutes": 4},
    {"id": "planes", "title": "Understanding anatomical planes", "url": "/learn#planes", "minutes": 5},
    {"id": "slices", "title": "What changes between slices?", "url": "/learn#slices", "minutes": 5},
    {"id": "modalities", "title": "CT, MRI and X-ray: what is different?", "url": "/learn#modalities", "minutes": 5},
    {"id": "anatomy_basics", "title": "Identifying anatomical structures", "url": "/learn#anatomy_basics", "minutes": 6},
    {"id": "joints", "title": "Understanding joints and surrounding tissues", "url": "/learn#joints", "minutes": 6},
    {"id": "perspectives", "title": "Comparing imaging perspectives", "url": "/learn#perspectives", "minutes": 5},
    {"id": "preprocessing", "title": "What did preprocessing change?", "url": "/learn#preprocessing", "minutes": 6},
    {"id": "model_basics", "title": "How imaging classification models work", "url": "/learn#model_basics", "minutes": 6},
    {"id": "aggregation", "title": "Understanding attention and aggregation", "url": "/learn#aggregation", "minutes": 6},
    {"id": "overlay", "title": "What does the overlay tell you?", "url": "/learn#overlay", "minutes": 6},
    {"id": "validation", "title": "Understanding validation, bias and limitations", "url": "/learn#validation", "minutes": 6},
]

AUTHENTIC_NOTE = (
    "No authentic clinical images are cleared for public display. The synthetic fixture is computer-generated. "
    "Authentic imaging (for example FracAtlas) needs a licence review, privacy check and human review before any file is published."
)


class CapabilitiesService:
    def __init__(self, settings: Settings, datasets: DatasetService, models: ModelService, experiments: ExperimentService):
        self.settings = settings
        self.datasets = datasets
        self.models = models
        self.experiments = experiments
        self._disagreement_cache: dict[tuple, dict] = {}
        self._tour_cache: dict | None = None

    # ------------------------------------------------------------------ helpers
    def _public_cards(self) -> list[dict]:
        cards = self.datasets.list_cards()
        return [c for c in cards if c.get("status") == "available" and c.get("public_demo") and c.get("synthetic")]

    def _sample_case(self, card: dict | None) -> tuple[dict | None, dict | None]:
        """Return (sample_case, adapter_dict) for the first public series dataset."""
        if card is None:
            return None, None
        cfg = self.datasets.get_config(card["id"])
        adapter = dataset_adapter(cfg)
        if not adapter.supports_slice_series:
            return None, adapter.as_dict()
        try:
            index, _ = self.datasets.get_index(card["id"])
        except Exception:
            return None, adapter.as_dict()
        if index is None or not hasattr(index, "splits"):
            return None, adapter.as_dict()
        options = []
        for split in SPLIT_ORDER:
            for exam in index.splits.get(split, []):
                avail = list(getattr(exam, "available_planes", []) or [])
                missing = list(getattr(exam, "missing_planes", []) or [])
                if not avail:
                    continue
                options.append((len(missing), split, exam, avail, missing))
        if not options:
            return None, adapter.as_dict()
        # Prefer a complete study (no missing plane), then the first split in test/val/train order.
        options.sort(key=lambda o: (o[0], SPLIT_ORDER.index(o[1]) if o[1] in SPLIT_ORDER else 99, str(o[2].exam_id)))
        _, split, exam, avail, missing = options[0]
        case_id = f"{card['id']}:{split}:{exam.exam_id}"
        sample = {
            "case_id": case_id,
            "dataset_id": card["id"],
            "dataset_name": card["name"],
            "exam_id": exam.exam_id,
            "split": split,
            "labels": exam.labels,
            "planes_available": avail,
            "missing_planes": missing,
            "n_slices_total": int(sum((getattr(exam.planes.get(p), "slices", 0) or 0) for p in avail)),
            "synthetic": True,
            "public_demo": True,
            "url": f"/workspace?case={quote(case_id, safe='')}",
        }
        return sample, adapter.as_dict()

    def _explanations(self, sample_case: dict | None) -> dict:
        models = self.models.list_models()
        public_explain = [m for m in models if m.get("has_explanations") and not m.get("restricted")]
        total_entries = 0
        labels: list[str] = []
        planes: list[str] = []
        example = None
        verified_entries = 0
        for m in public_explain:
            try:
                gal = self.models.explanations(str(m["model_id"]), version=str(m["version"]), research_access=False)
            except Exception:
                continue
            # Only entries whose source image, run transform and stored map agree may advertise an overlay.
            entries = [e for e in (gal.get("entries") or []) if e.get("verified") and e.get("overlay_available")]
            verified_entries += len(entries)
            total_entries += len(entries)
            for lab in gal.get("available_labels") or []:
                if lab not in labels:
                    labels.append(lab)
            for p in gal.get("available_planes") or []:
                if p not in planes:
                    planes.append(p)
            if example is None and entries:
                pick = entries[0]
                if sample_case is not None:
                    same = [e for e in entries if e.get("case_id") == sample_case.get("case_id")]
                    if same:
                        pick = same[0]
                example = {
                    "model_id": gal.get("model_id"),
                    "version": gal.get("version"),
                    "run_id": gal.get("run_id"),
                    "explain_id": pick.get("explain_id"),
                    "case_id": pick.get("case_id"),
                    "exam_id": pick.get("exam_id"),
                    "label": pick.get("label"),
                    "plane": pick.get("plane"),
                    "prob": pick.get("prob"),
                    "threshold": pick.get("threshold"),
                    "outcome": pick.get("outcome"),
                    "split": gal.get("split"),
                }
        return {
            "available": bool(total_entries),
            "models": len(public_explain),
            "entries": total_entries,
            "verified_entries": verified_entries,
            "labels": labels,
            "planes": planes,
            "example": example,
            "url": "/workspace?overlay=1",
            "note": "Only verified overlays are offered. Each map is drawn on the exact run-specific model-input slice that produced it. They show model sensitivity (Grad-CAM), not a verified injury location.",
        }

    def _pair_validation(self, mean: dict, attn: dict, split: str) -> tuple[list[str], list[str]]:
        """Return (differences, missing_required_fields) for a controlled pooling comparison."""
        reasons: list[str] = []
        missing: list[str] = []

        def cmp(factor: str, a, b) -> None:
            if a is None or b is None:
                missing.append(factor)
                return
            if a != b:
                reasons.append(f"{factor} differs ({a!r} vs {b!r})")

        m1, m2 = mean.get("model") or {}, attn.get("model") or {}
        c1, c2 = mean.get("config") or {}, attn.get("config") or {}
        d1, d2 = mean.get("dataset") or {}, attn.get("dataset") or {}
        cmp("dataset id", d1.get("id"), d2.get("id"))
        cmp("dataset version", d1.get("version"), d2.get("version"))
        cmp("dataset split membership", d1.get("splits"), d2.get("splits"))
        cmp("dataset generation", d1.get("source"), d2.get("source"))
        cmp("random seed", mean.get("seed"), attn.get("seed"))
        for factor in ("architecture", "fusion", "labels"):
            cmp(f"model {factor}", m1.get(factor), m2.get(factor))
        cmp("model planes", sorted(m1.get("planes") or []), sorted(m2.get("planes") or []))
        if sorted(m1.get("planes") or []) != SIX_PLANES:
            missing.append("three-plane model configuration")
        for factor in ("input_size", "width", "embed_dim", "dropout", "attention_dim"):
            cmp(f"model {factor}", m1.get(factor), m2.get(factor))
        cmp("aggregation control", m1.get("aggregation"), "mean")
        cmp("aggregation experiment", m2.get("aggregation"), "attention")
        if m1.get("architecture") != "attention_resnet":
            missing.append("attention_resnet encoder")
        p1, p2 = c1.get("preprocessing"), c2.get("preprocessing")
        cmp("preprocessing configuration", p1, p2)
        if not isinstance(p1, dict) or not isinstance(p2, dict):
            missing.append("preprocessing configuration")
        else:
            for key in ("intensity", "percentile", "max_slices", "augment"):
                if key not in p1 or key not in p2:
                    missing.append(f"preprocessing.{key}")
            if bool((p1.get("augment") or {}).get("enabled", True)) != True:
                missing.append("training augmentation setting")
        t1, t2 = c1.get("training") or {}, c2.get("training") or {}
        for key in ("epochs", "batch_size", "optimizer", "lr", "weight_decay", "class_weighting", "scheduler", "early_stopping"):
            if key not in t1 or key not in t2:
                missing.append(f"training.{key}")
            else:
                cmp(f"training.{key}", t1.get(key), t2.get(key))
        # Resolved split membership and case order must match exactly for a paired evaluation.
        for run in (mean, attn):
            p = Path(self.settings.experiments_dir) / str(run.get("id")) / f"predictions_{split}.npz"
            if not p.is_file():
                missing.append(f"predictions_{split}.npz for {run.get('id')}")
        if not any("predictions_" in m for m in missing):
            try:
                with np.load(Path(self.settings.experiments_dir) / str(mean["id"]) / f"predictions_{split}.npz") as a, np.load(
                    Path(self.settings.experiments_dir) / str(attn["id"]) / f"predictions_{split}.npz"
                ) as b:
                    ids_a = [str(x) for x in a["exam_ids"].tolist()]
                    ids_b = [str(x) for x in b["exam_ids"].tolist()]
                    if ids_a != ids_b:
                        reasons.append("evaluation case alignment differs (exam order or membership)")
                    elif "labels" in a.files and "labels" in b.files and not np.array_equal(a["labels"], b["labels"]):
                        reasons.append("evaluation label alignment differs")
                    elif len(ids_a) != int((mean.get("summary") or {}).get("n_eval_exams") or len(ids_a)):
                        missing.append("matching evaluation exam count")
            except Exception:
                missing.append("readable stored predictions for case alignment")
        return reasons, sorted(set(missing))

    def _matched_comparison(self) -> dict:
        records = [r for r in self.experiments.records() if r.get("status") == "completed"]
        public = [r for r in records if (r.get("dataset") or {}).get("public_demo")]

        def is_primary(r: dict, agg: str) -> bool:
            m = r.get("model") or {}
            return (
                m.get("architecture") == "attention_resnet"
                and m.get("aggregation") == agg
                and m.get("fusion") == "mean"
                and sorted(m.get("planes") or []) == SIX_PLANES
            )

        groups: dict[tuple, dict[str, list[dict]]] = {}
        for r in public:
            ds = r.get("dataset") or {}
            key = (str(ds.get("id") or ""), r.get("seed"))
            g = groups.setdefault(key, {})
            if is_primary(r, "mean"):
                g.setdefault("mean", []).append(r)
            elif is_primary(r, "attention"):
                g.setdefault("attention", []).append(r)

        def role_rank(r: dict, role: str):
            tags = set(r.get("tags") or [])
            wanted = "primary" if role == "attention" else "control"
            return ("seed-replicate" in tags, wanted not in tags, str(r.get("id")))

        def pick(role: str, candidates: list[dict]) -> dict:
            return min(candidates, key=lambda r: role_rank(r, role))

        def score(item):
            (ds_id, seed), g = item
            mean, attn = g["mean"], g["attention"]
            tags = set(mean.get("tags") or []) | set(attn.get("tags") or [])
            quick = 1 if "quick-profile" in tags or str(ds_id).endswith("-quick") else 0
            official = 0 if ds_id == "synthetic-mrnet" else 1
            seed_rank = 0 if seed == 42 else 1
            return (quick, official, seed_rank, str(ds_id), int(seed or 0))

        complete = []
        for key, g in groups.items():
            if g.get("mean") and g.get("attention"):
                complete.append((key, {"mean": pick("mean", g["mean"]), "attention": pick("attention", g["attention"])}))
        if not complete:
            return {
                "available": False,
                "matched": False,
                "reason": "No matched attention-vs-mean pair of completed public experiments exists yet. Run python scripts/bootstrap_demo.py --profile quick or the full suite.",
                "url": None,
                "experiment_ids": [],
            }
        ordered = sorted(complete, key=score)
        chosen = None
        fallback = None
        for item in ordered:
            (ds_id, seed), g = item
            mean, attn = g["mean"], g["attention"]
            split = (mean.get("summary") or {}).get("primary_split") or "test"
            reasons, missing = self._pair_validation(mean, attn, split)
            info = (item, mean, attn, split, reasons, missing)
            if fallback is None:
                fallback = info
            if not reasons and not missing:
                chosen = info
                break
        if chosen is None:
            (ds_id, seed), g = fallback[0]
            mean, attn, split, reasons, missing = fallback[1], fallback[2], fallback[3], fallback[4], fallback[5]
            tags = set(mean.get("tags") or []) | set(attn.get("tags") or [])
            profile = "quick" if ("quick-profile" in tags or str(ds_id).endswith("-quick")) else "full"
            problems = reasons + [f"missing required field: {m}" for m in missing]
            return {
                "available": True,
                "matched": False,
                "profile": profile,
                "experiment_ids": [mean["id"], attn["id"]],
                "control_experiment_id": mean["id"],
                "experiment_experiment_id": attn["id"],
                "seed": seed,
                "split": split,
                "dataset_id": ds_id,
                "dataset_version": (mean.get("dataset") or {}).get("version"),
                "synthetic": bool((mean.get("dataset") or {}).get("synthetic")),
                "labels": list((mean.get("model") or {}).get("labels") or LABELS),
                "primary_label": None,
                "n_eval_exams": (mean.get("summary") or {}).get("n_eval_exams"),
                "url": None,
                "disagreement_url": None,
                "validation_reasons": problems,
                "reason": "Controlled-comparison wording disabled because required matching checks did not pass: " + "; ".join(problems[:4]),
                "note": "These two runs are not a verified controlled pair. Any comparison is descriptive only.",
            }
        (ds_id, seed), g = chosen[0]
        mean, attn, split = chosen[1], chosen[2], chosen[3]
        tags = set(mean.get("tags") or []) | set(attn.get("tags") or [])
        profile = "quick" if ("quick-profile" in tags or str(ds_id).endswith("-quick")) else "full"
        n_eval = (mean.get("summary") or {}).get("n_eval_exams")
        ids = [mean["id"], attn["id"]]
        labels = list((mean.get("model") or {}).get("labels") or LABELS)
        return {
            "available": True,
            "matched": True,
            "profile": profile,
            "experiment_ids": ids,
            "control_experiment_id": mean["id"],
            "experiment_experiment_id": attn["id"],
            "model_ids": {"mean": (mean.get("model") or {}).get("id"), "attention": (attn.get("model") or {}).get("id")},
            "seed": seed,
            "split": split,
            "dataset_id": ds_id,
            "dataset_version": (mean.get("dataset") or {}).get("version"),
            "synthetic": bool((mean.get("dataset") or {}).get("synthetic")),
            "labels": labels,
            "primary_label": "acl" if "acl" in labels else (labels[0] if labels else None),
            "n_eval_exams": n_eval,
            "validation_reasons": [],
            "validation_checks": [
                "resolved split membership", "dataset version", "preprocessing configuration", "training budget",
                "architecture and fusion", "random seed", "evaluation case alignment",
            ],
            "url": f"/compare?ids={','.join(ids)}&reproduce=1",
            "disagreement_url": f"/compare?ids={','.join(ids)}&reproduce=1#disagreement",
            "note": (
                "Matched pair verified: same encoder and labels, dataset version and split membership, preprocessing, training budget, "
                "random seed and evaluation case alignment; only slice pooling differs. Results on the synthetic fixture test the software, not clinical performance."
            ),
        }

    def _disagreement_example(self) -> dict:
        """First deterministic pair of full-suite public runs (sorted ids) that disagrees at thresholds for ACL."""
        records = [r for r in self.experiments.records() if r.get("status") == "completed"]
        pool = [r for r in records if (r.get("dataset") or {}).get("public_demo") and (r.get("dataset") or {}).get("synthetic")]
        full = [r for r in pool if "quick-profile" not in (r.get("tags") or []) and not str((r.get("dataset") or {}).get("id") or "").endswith("-quick")]
        pool = full or pool
        cache_key = tuple(sorted((str(r.get("id")), str(r.get("completed_at"))) for r in pool))
        if cache_key in self._disagreement_cache:
            return self._disagreement_cache[cache_key]
        groups: dict[tuple, list[dict]] = {}
        for r in pool:
            split = str((r.get("summary") or {}).get("primary_split") or "test")
            groups.setdefault((str((r.get("dataset") or {}).get("id")), split), []).append(r)
        result = {
            "available": False,
            "experiment_ids": [],
            "label": "acl",
            "url": None,
            "note": "No pair of completed public runs disagrees at its validation-tuned thresholds for ACL yet.",
        }
        for key in sorted(groups):
            group = sorted(groups[key], key=lambda r: str(r.get("id")))
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    a, b = group[i], group[j]
                    # Reuse the public disagreement rule so the capability link and the compare page always agree.
                    try:
                        d = self.experiments.disagreement([str(a["id"]), str(b["id"])], label="acl", split=key[1])
                    except APIError:
                        continue
                    if d.get("found"):
                        result = {
                            "available": True,
                            "experiment_ids": [a["id"], b["id"]],
                            "label": "acl",
                            "split": key[1],
                            "dataset_id": key[0],
                            "n_disagreements": d.get("n_disagreements"),
                            "n_common_exams": d.get("n_common_exams"),
                            "exam_id": d.get("exam_id"),
                            "url": f"/compare?ids={a['id']},{b['id']}&reproduce=1#disagreement",
                            "note": "Deterministic rule: among common evaluation examinations with a stored label, ascending exam_id order, first where thresholded decisions differ. Both models can be wrong.",
                        }
                        self._disagreement_cache[cache_key] = result
                        return result
        self._disagreement_cache[cache_key] = result
        return result

    def _tour_example(self) -> dict:
        """Choose a verified, non-hard-coded guided-tour sample from actual availability."""
        if self._tour_cache is not None:
            return self._tour_cache
        unavailable = {"available": False, "reason": "No verified multi-plane sample with a stored overlay is available.", "url": None}
        candidates: list[dict] = []
        ds_cache: dict[str, tuple[dict | None, object | None]] = {}

        def lookup(ds_id: str):
            if ds_id not in ds_cache:
                cfg = self.datasets.get_config(ds_id)
                index = None
                if cfg is not None:
                    try:
                        index, cfg = self.datasets.get_index(ds_id)
                    except Exception:
                        index = None
                ds_cache[ds_id] = (cfg, index)
            return ds_cache[ds_id]

        public_explain = [m for m in self.models.list_models() if m.get("has_explanations") and not m.get("restricted")]
        for m in public_explain:
            try:
                gal = self.models.explanations(str(m["model_id"]), version=str(m["version"]), research_access=False)
            except Exception:
                continue
            # Group verified maps by (case, label) so the tour can switch plane AND still show a verified map there.
            grouped: dict[tuple[str, str], dict[str, dict]] = {}
            for e in gal.get("entries") or []:
                if not e.get("verified") or not e.get("overlay_available"):
                    continue
                case_id = str(e.get("case_id") or "")
                plane = str(e.get("plane") or "").lower()
                if not case_id or not plane:
                    continue
                grouped.setdefault((case_id, str(e.get("label") or "")), {})[plane] = e
            for (case_id, label), planes_map in grouped.items():
                if len(planes_map) < 2:
                    continue
                parts = case_id.split(":")
                if len(parts) < 3:
                    continue
                ds_id, split_raw = parts[0], parts[1]
                if ds_id != str((m.get("dataset") or {}).get("id") or ""):
                    continue
                cfg, index = lookup(ds_id)
                if cfg is None or not cfg.get("public_demo") or not cfg.get("synthetic") or index is None:
                    continue
                split = split_raw
                first_entry = next(iter(planes_map.values()))
                exam = next((x for x in (getattr(index, "splits", {}) or {}).get(split, []) or [] if str(getattr(x, "exam_id", "")) == str(first_entry.get("exam_id"))), None)
                if exam is None:
                    continue
                avail = [p for p in ["axial", "coronal", "sagittal"] if p in (getattr(exam, "available_planes", []) or [])]
                slices = {p: int(getattr((getattr(exam, "planes", {}) or {}).get(p), "slices", 0) or 0) for p in avail}
                good = [p for p in avail if slices.get(p, 0) >= 3]
                for plane in ["axial", "coronal", "sagittal"]:
                    if plane not in planes_map or plane not in good:
                        continue
                    others = [p for p in ["axial", "coronal", "sagittal"] if p != plane and p in good and p in planes_map]
                    if not others:
                        continue
                    e = planes_map[plane]
                    second_plane = others[0]
                    manifest = e.get("alignment") or {}
                    retained = [int(x) for x in (manifest.get("original_retained_indices") or [])]
                    second_manifest = (planes_map[second_plane].get("alignment") or {})
                    second_retained = [int(x) for x in (second_manifest.get("original_retained_indices") or [])]
                    if len(retained) < 3 or len(second_retained) < 3:
                        continue
                    mid = len(retained) // 2
                    second_mid = len(second_retained) // 2
                    candidates.append(
                        {
                            "available": True,
                            "case_id": case_id,
                            "exam_id": str(e.get("exam_id")),
                            "dataset_id": ds_id,
                            "split": split,
                            "plane": plane,
                            "second_plane": second_plane,
                            "model_id": m.get("model_id"),
                            "version": m.get("version"),
                            "run_id": m.get("run_id"),
                            "explain_id": e.get("explain_id"),
                            "second_explain_id": planes_map[second_plane].get("explain_id"),
                            "label": label,
                            "retained_indices": retained,
                            "second_retained_indices": second_retained,
                            "start_slice": retained[mid],
                            "start_model_slice": mid,
                            "second_start_slice": second_retained[second_mid],
                            "second_start_model_slice": second_mid,
                            "planes_available": avail,
                            "slices": slices,
                            "url": f"/workspace?tour=1&case={quote(case_id, safe='')}",
                            "note": "Sample selected from stored verified overlays on two planes, not a hard-coded exam id.",
                        }
                    )
        if not candidates:
            self._tour_cache = unavailable
            return unavailable
        # Prefer test split, more usable planes, and slices near the middle of the stack.
        candidates.sort(
            key=lambda c: (
                0 if c["split"] == "test" else 1,
                -len([p for p, n in c["slices"].items() if n >= 3]),
                -sorted(c["slices"].values())[len(c["slices"]) // 2] if c["slices"] else 0,
                str(c["dataset_id"]), str(c["model_id"]), str(c["version"]), c["case_id"], c["plane"],
            )
        )
        self._tour_cache = candidates[0]
        return self._tour_cache

    # ------------------------------------------------------------------ build
    def build(self) -> dict:
        public_cards = self._public_cards()
        series_card = None
        radio_public = 0
        cfg_by_id = {c["id"]: c for c in self.datasets.configs()}
        for card in public_cards:
            adapter = dataset_adapter(cfg_by_id.get(card["id"], card))
            if series_card is None and adapter.supports_slice_series and (card.get("counts") or {}).get("total_exams", 0) > 0:
                series_card = card
            if adapter.supports_study_images:
                radio_public += int((card.get("counts") or {}).get("total_exams") or 0)
        sample_case, adapter_dict = self._sample_case(series_card)
        explanations = self._explanations(sample_case)
        comparison = self._matched_comparison()
        viewable = int(sum((c.get("counts") or {}).get("total_exams") or 0 for c in public_cards))
        modalities = sorted({str(c.get("modality") or "") for c in public_cards if c.get("modality")})
        has_series = sample_case is not None
        return {
            "generated_at": utc_now(),
            "disclaimer": DISCLAIMER,
            "mode": self.settings.mode,
            "public_demo": True,
            "viewable_studies": viewable,
            "datasets": {
                "public": [
                    {
                        "id": c["id"],
                        "name": c["name"],
                        "version": c.get("version"),
                        "modality": c.get("modality"),
                        "anatomy": c.get("anatomy"),
                        "total_exams": int((c.get("counts") or {}).get("total_exams") or 0),
                        "synthetic": bool(c.get("synthetic")),
                        "adapter": dataset_adapter(cfg_by_id.get(c["id"], c)).as_dict(),
                    }
                    for c in public_cards
                ],
            },
            "modalities": modalities,
            "series_viewer": has_series,
            "supported_views": ["raw", "preprocessed"] if has_series else [],
            "sample_case": sample_case,
            "explorations": {
                "sample_scan_label": "Explore a simulated knee MRI" if has_series else None,
                "sample_scan_url": sample_case["url"] if sample_case else None,
                "sample_scan_hint": "Move through slices and see what changes before a model reads them." if has_series else None,
                "compare_label": "See how the models compare" if comparison.get("matched") else None,
                "compare_url": comparison.get("url") if comparison.get("matched") else None,
                "lesson_url": LESSONS[0]["url"],
                "learn_url": "/learn",
            },
            "explanations": explanations,
            "tour": self._tour_example(),
            "matched_comparison": comparison,
            "disagreement_example": self._disagreement_example(),
            "radiographs": {
                "available": radio_public > 0,
                "public_studies": radio_public,
                "public_demo": radio_public > 0,
                "note": (
                    "No public radiograph example is installed. The radiograph adapter reads an authorized local MURA copy only; "
                    "the public demo uses the synthetic MRI fixture."
                ),
            },
            "authentic_images": {
                "available": False,
                "cleared": 0,
                "note": AUTHENTIC_NOTE,
            },
            "lessons": {
                "available": True,
                "count": len(LESSONS),
                "items": LESSONS,
                "url": "/learn",
                "note": "Learning progress stays in this browser (localStorage) and can be reset. No answers or scores are collected.",
            },
            "adapter": adapter_dict,
        }
