"""Overview dashboard, validation summary and announcements (all values computed from stored data)."""
from __future__ import annotations

from backend.config import Settings
from backend.services.datasets import DatasetService
from backend.services.experiments import ExperimentService, _exp_num
from backend.services.models import ModelService
from research.config import DISCLAIMER, LABELS
from research.utils import read_json, utc_now

SUBGROUPS_NOTE = (
    "The dataset labels contain no demographic attributes (age, sex, ethnicity, scanner or site). Performance variation across "
    "demographic subgroups therefore cannot be estimated from this data, and no fairness claim is made."
)
SYNTHETIC_LIMITATION = (
    "Results currently available are measured on the SYNTHETIC development fixture (computer-generated phantoms), not patient images. "
    "They validate the software pipeline and are not evidence about real knee MRI or clinical performance."
)


class OverviewService:
    def __init__(self, settings: Settings, datasets: DatasetService, models: ModelService, experiments: ExperimentService):
        self.settings = settings
        self.datasets = datasets
        self.models = models
        self.experiments = experiments

    # ------------------------------------------------------------------ announcements
    def announcements(self) -> list[dict]:
        path = self.settings.resolve_announcements()
        if not path.exists():
            return []
        try:
            doc = read_json(path)
            items = doc.get("announcements", []) if isinstance(doc, dict) else doc
            out = []
            for a in items or []:
                if isinstance(a, dict) and a.get("title"):
                    out.append({"id": a.get("id", ""), "date": a.get("date", ""), "title": a.get("title", ""), "body": a.get("body", ""), "tag": a.get("tag", "")})
            return out
        except Exception:
            return []

    # ------------------------------------------------------------------ overview
    def overview(self) -> dict:
        cards = self.datasets.list_cards()
        records = self.experiments.records()
        models = self.models.list_models()
        available_cards = [c for c in cards if c["status"] == "available"]
        completed = [r for r in records if r.get("status") == "completed"]
        running = [r for r in records if r.get("status") == "running"]
        queued = [r for r in records if r.get("status") == "queued"]
        failed = [r for r in records if r.get("status") == "failed"]
        has_real = any(not c["synthetic"] for c in available_cards)
        has_synth = any(c["synthetic"] for c in available_cards)

        messages: list[str] = []
        if not available_cards:
            messages.append(
                "No research dataset is available in this environment yet. Generate the synthetic development fixture "
                "(python -m research.data.synthetic) or place an authorized copy of a configured dataset under data/. "
                "Until then, no cases or dataset statistics are shown."
            )
        if has_synth and not has_real:
            messages.append(
                "Only the SYNTHETIC development fixture is available. All cases, experiments and figures currently come from "
                "computer-generated phantoms, not patient images. Results validate the software pipeline and are not evidence about "
                "real knee MRI or clinical performance. Real MRNet data has not been loaded; see Research Documentation, Dataset setup."
            )
        if has_real and has_synth:
            messages.append(
                "Real research data is available locally. The public demonstration exposes only synthetic example cases; "
                "real patient-derived images and derived explanations stay behind research access."
            )
        if not completed:
            messages.append("No completed experiments yet. Metrics appear only after a training run finishes (python -m research.train --config configs/runs/baseline.yaml).")
        elif not models:
            messages.append("Completed experiments exist, but no registered model checkpoints were found in models/registry.json.")

        # latest completed experiment = most recently completed (not a ranking)
        latest = None
        if completed:
            latest_rec = max(completed, key=lambda r: (str(r.get("completed_at") or ""), _exp_num(r.get("id", ""))))
            summary = latest_rec.get("summary") or {}
            primary = summary.get("primary_split")
            m = (latest_rec.get("metrics") or {}).get(primary) or {}
            per_label = {}
            for label in LABELS:
                e = (m.get("per_label") or {}).get(label) or {}
                per_label[label] = {
                    "auroc": e.get("auroc"),
                    "auroc_ci": e.get("auroc_ci"),
                    "auprc": e.get("auprc"),
                    "brier": e.get("brier"),
                    "ece": e.get("ece"),
                }
            latest = {
                "experiment_id": latest_rec.get("id"),
                "name": latest_rec.get("name"),
                "model_id": (latest_rec.get("model") or {}).get("id"),
                "version": (latest_rec.get("model") or {}).get("version"),
                "split": primary,
                "split_note": summary.get("primary_split_note"),
                "completed_at": latest_rec.get("completed_at"),
                "n_eval_exams": m.get("n_exams"),
                "synthetic": bool((latest_rec.get("dataset") or {}).get("synthetic")),
                "macro": m.get("macro") or {},
                "per_label": per_label,
            }

        training_status = []
        for r in records[:8]:
            s = r.get("summary") or {}
            training_status.append(
                {
                    "experiment_id": r.get("id"),
                    "name": r.get("name"),
                    "status": r.get("status"),
                    "model_id": (r.get("model") or {}).get("id"),
                    "architecture": (r.get("model") or {}).get("architecture"),
                    "started_at": r.get("started_at"),
                    "completed_at": r.get("completed_at"),
                    "primary_split": s.get("primary_split"),
                    "macro_auroc": (s.get("macro") or {}).get("auroc"),
                    "error": r.get("error"),
                }
            )

        activity: list[dict] = []
        for r in records:
            status = r.get("status")
            at = r.get("completed_at") or r.get("started_at") or r.get("created_at")
            s = r.get("summary") or {}
            macro = (s.get("macro") or {}).get("auroc")
            if status == "completed":
                typ = "experiment_completed"
                msg = f"Completed — macro AUROC {macro} on {s.get('primary_split')} split" if macro is not None else "Completed"
            elif status == "running":
                typ, msg = "experiment_started", "Training started"
            elif status == "queued":
                typ, msg = "experiment_queued", "Queued for training (run python -m research.experiments.queue)"
            else:
                typ, msg = "experiment_failed", f"Failed — {str(r.get('error') or 'unknown error')[:140]}"
            activity.append({"at": at, "type": typ, "experiment_id": r.get("id"), "name": r.get("name"), "message": msg})
        activity.sort(key=lambda a: (str(a.get("at") or ""), _exp_num(str(a.get("experiment_id") or ""))), reverse=True)

        distribution = []
        for c in available_cards:
            try:
                s = self.datasets.summary(c["id"], research_access=True, include_exams=False)
            except Exception:
                continue
            if not s.get("available"):
                continue
            distribution.append(
                {
                    "dataset_id": s["dataset_id"],
                    "name": s["name"],
                    "version": s.get("version"),
                    "synthetic": bool(s.get("synthetic")),
                    "splits": {
                        split: {"n_exams": info.get("n_exams"), "n_labeled": info.get("n_labeled"), "label_counts": info.get("label_counts")}
                        for split, info in (s.get("splits") or {}).items()
                    },
                }
            )

        return {
            "disclaimer": DISCLAIMER,
            "stats": {
                "authorized_research_examinations": int(sum((c.get("counts") or {}).get("total_exams") or 0 for c in available_cards)),
                "datasets_available": len(available_cards),
                "datasets_configured": len(cards),
                "synthetic_datasets": sum(1 for c in available_cards if c["synthetic"]),
                "experiments_completed": len(completed),
                "experiments_running": len(running),
                "experiments_queued": len(queued),
                "experiments_failed": len(failed),
                "models_available": len(models),
            },
            "data_status": {
                "has_real_dataset": has_real,
                "has_synthetic_dataset": has_synth,
                "has_trained_models": bool(models),
                "has_completed_experiments": bool(completed),
                "messages": messages,
            },
            "latest_evaluation": latest,
            "latest_evaluation_note": "Most recently completed experiment (by completion time). It is not a ranking of models.",
            "training_status": training_status,
            "recent_activity": activity[:10],
            "dataset_distribution": distribution,
            "announcements": self.announcements(),
        }

    # ------------------------------------------------------------------ validation summary
    def validation_summary(self) -> dict:
        cards = self.datasets.list_cards()
        records = self.experiments.records()
        completed = [r for r in records if r.get("status") == "completed"]
        available_cards = [c for c in cards if c["status"] == "available"]
        has_completed = bool(completed)
        synthetic_only = has_completed and all(bool((r.get("dataset") or {}).get("synthetic")) for r in completed)
        has_real = any(not c["synthetic"] for c in available_cards)

        items: list[dict] = []

        def add(item_id: str, item: str, status: str, evidence: str) -> None:
            items.append({"id": item_id, "item": item, "status": status, "evidence": evidence})

        add("T1", "Identify the study as the development and/or validation of a prediction model using AI", "addressed",
            "Every page and export carries the research-only disclaimer; model outputs are labelled experimental research classifications, not diagnoses.")
        if available_cards:
            ev = "; ".join(f"{c['name']} v{c['version']} ({'synthetic fixture' if c['synthetic'] else 'real research data'})" for c in available_cards)
            add("T2", "Describe data sources, eligibility criteria, dataset version, provenance and licensing", "addressed",
                f"Available dataset(s): {ev}. Provenance, license, access notes and integrity findings are listed in the Dataset Explorer.")
        else:
            add("T2", "Describe data sources, eligibility criteria, dataset version, provenance and licensing", "missing",
                "No dataset is available in this environment yet.")
        if has_completed:
            disjoint_ok = all(bool((r.get("dataset") or {}).get("disjoint")) for r in completed)
            add("T3", "Use separate development (train), tuning (validation) and evaluation splits and check for overlap",
                "addressed" if disjoint_ok else "partial",
                "The dataset loader verifies exam-ID and patient-ID disjointness between splits and records the result per experiment."
                if disjoint_ok else "At least one experiment did not confirm split disjointness; review its limitations.")
            add("T4", "Specify preprocessing, augmentation and missing-plane handling so they can be reproduced", "addressed",
                "Each experiment stores its resolved configuration and preprocessing parameters; the Imaging Workspace shows raw and preprocessed slices side by side.")
            add("T5", "Report model architecture, hyperparameters and training procedure (model cards)", "addressed",
                "A model card is generated for every trained model with architecture, training data, measured performance, intended use, prohibited uses and limitations.")
            add("T6", "Report discrimination (AUROC, AUPRC), calibration (Brier, ECE) and operating-point metrics", "addressed",
                f"Measured from stored predictions for {len(completed)} completed experiment(s), per label and split.")
            add("T7", "Quantify uncertainty with confidence intervals", "addressed",
                "Examination-level percentile bootstrap confidence intervals are reported; with small evaluation sets these intervals are wide and should be interpreted cautiously.")
            add("T8", "Select thresholds on development data only", "addressed",
                "Thresholds are selected on the validation split (Youden's J) and applied unchanged to the evaluation split; the prespecified 0.5 threshold is also stored.")
            add("T11", "Evidence from real patient data", "partial",
                "All completed experiments use the SYNTHETIC development fixture (computer phantoms). They validate the software and do not estimate real clinical performance."
                if synthetic_only else
                "Some completed experiments use real research data (MRNet), but labels come from clinical reports and no external validation has been performed.")
            add("T13", "Make code, configurations and results available for reproduction", "addressed",
                "Resolved YAML configs, checkpoints, predictions, figures and CSV/JSON/PDF exports are stored for every completed experiment.")
        else:
            for item_id, title in [
                ("T3", "Use separate development (train), tuning (validation) and evaluation splits and check for overlap"),
                ("T4", "Specify preprocessing, augmentation and missing-plane handling so they can be reproduced"),
                ("T5", "Report model architecture, hyperparameters and training procedure (model cards)"),
                ("T6", "Report discrimination (AUROC, AUPRC), calibration (Brier, ECE) and operating-point metrics"),
                ("T7", "Quantify uncertainty with confidence intervals"),
                ("T8", "Select thresholds on development data only"),
                ("T11", "Evidence from real patient data"),
                ("T13", "Make code, configurations and results available for reproduction"),
            ]:
                add(item_id, title, "missing", "No completed experiment yet.")
        add("T9", "Evaluate performance across demographic subgroups (fairness)", "missing", SUBGROUPS_NOTE)
        add("T10", "External validation on independent data", "missing", "Not performed. No independent institution, scanner or external dataset has been evaluated.")
        add("T12", "Document intended use, prohibited uses and limitations", "addressed",
            "Model cards and experiment records list intended use, prohibited uses and limitations.")
        add("T14", "Interpret explanation maps cautiously", "addressed",
            "Grad-CAM and slice-influence maps are labelled as model sensitivity only; they do not localise injury or prove tissue abnormality detection.")

        calibration_summary = []
        robustness_summary = []
        error_experiments = []
        for r in completed:
            summary = r.get("summary") or {}
            split = summary.get("primary_split") or "test"
            m = (r.get("metrics") or {}).get(split) or {}
            dataset = r.get("dataset") or {}
            per_label = {}
            for label in LABELS:
                e = (m.get("per_label") or {}).get(label) or {}
                per_label[label] = {
                    "brier": e.get("brier"),
                    "ece": e.get("ece"),
                    "calibration_slope": e.get("calibration_slope"),
                    "calibration_intercept": e.get("calibration_intercept"),
                    "auroc": e.get("auroc"),
                    "auroc_ci": e.get("auroc_ci"),
                }
            calibration_summary.append(
                {
                    "experiment_id": r.get("id"),
                    "name": r.get("name"),
                    "model_id": (r.get("model") or {}).get("id"),
                    "version": (r.get("model") or {}).get("version"),
                    "split": split,
                    "n_eval_exams": m.get("n_exams"),
                    "synthetic": bool(dataset.get("synthetic")),
                    "macro_brier": (m.get("macro") or {}).get("brier"),
                    "macro_ece": (m.get("macro") or {}).get("ece"),
                    "per_label": per_label,
                }
            )
            conds = []
            for cond in (r.get("robustness") or {}).get("conditions", []):
                if cond.get("id") == "clean":
                    continue
                cm = cond.get("metrics") or {}
                conds.append(
                    {
                        "id": cond.get("id"),
                        "label": cond.get("label"),
                        "macro_auroc": (cm.get("macro") or {}).get("auroc"),
                        "per_label": {label: ((cm.get("per_label") or {}).get(label) or {}).get("auroc") for label in LABELS},
                    }
                )
            if conds:
                robustness_summary.append(
                    {
                        "experiment_id": r.get("id"),
                        "name": r.get("name"),
                        "model_id": (r.get("model") or {}).get("id"),
                        "split": (r.get("robustness") or {}).get("base_split") or split,
                        "conditions": conds,
                    }
                )
            error_experiments.append({"experiment_id": r.get("id"), "name": r.get("name"), "primary_split": split})

        limitations: list[str] = []
        if synthetic_only:
            limitations.append(SYNTHETIC_LIMITATION)
        limitations.append("No external validation on an independent dataset, scanner or institution has been performed.")
        limitations.append(SUBGROUPS_NOTE)
        limitations.append("Explanation maps show model sensitivity only and do not establish anatomical injury location.")
        if has_completed:
            limitations.append("Evaluation sets are small, so confidence intervals are wide and single-run comparisons can change with the random seed; see the seed-replicate experiments.")
        if not has_completed:
            limitations.append("No completed experiments yet: the validation summary will fill in after the first training run.")

        if has_completed and synthetic_only:
            msg = "Completed experiments currently use only the SYNTHETIC development fixture. No real-data or clinical performance claim can be made yet."
        elif has_completed:
            msg = "Completed experiments include real research data, but no external validation has been performed."
        elif available_cards:
            msg = "A dataset is available, but no experiment has completed yet."
        else:
            msg = "No dataset and no completed experiment are available yet."

        return {
            "generated_at": utc_now(),
            "data_status": {
                "has_completed_experiments": has_completed,
                "has_real_dataset": has_real,
                "synthetic_only": bool(synthetic_only),
                "message": msg,
            },
            "tripod_ai": items,
            "external_validation": {"performed": False, "note": "No external dataset, scanner or institution has been evaluated yet. External validation is required before any claim of generalisability."},
            "calibration_summary": calibration_summary,
            "robustness_summary": robustness_summary,
            "subgroups": {"available": False, "note": SUBGROUPS_NOTE},
            "limitations_overview": limitations,
            "error_analysis": {"endpoint": "/api/experiments/{id}/errors", "experiments": error_experiments},
        }
