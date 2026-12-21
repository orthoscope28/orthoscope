"""Model card generation (markdown + structured) from measured experiment records."""
from __future__ import annotations

from typing import Any

from research.config import DISCLAIMER, LABEL_DISPLAY
from research.utils import utc_now

AI_DISCLOSURE = (
    "AI assistance disclosure: this software was developed with AI coding assistance (Freebuff). "
    "All reported metrics are computed by the code in this repository from real training and evaluation runs; "
    "no performance values are hand-written. Humans remain responsible for the research design, data access "
    "compliance, interpretation and any publication."
)

EXPLAIN_DISCLAIMER = (
    "Explanation maps illustrate model sensitivity for a given output. They do not establish anatomical injury "
    "location, prove that the model identified a particular tissue abnormality, or support clinical decisions."
)


def _f(v: Any, digits: int = 3) -> str:
    if v is None:
        return "n/a"
    try:
        return f"{float(v):.{digits}f}"
    except (TypeError, ValueError):
        return str(v)


def _ci(ci: Any, digits: int = 3) -> str:
    if not ci or len(ci) != 2:
        return "n/a"
    return f"[{float(ci[0]):.{digits}f}, {float(ci[1]):.{digits}f}]"


def _label(name: str) -> str:
    return LABEL_DISPLAY.get(name, name)


def _perf_table(split: str, m: dict) -> list[str]:
    lines = [
        f"**{split}** (n = {m.get('n_exams')} examinations; thresholds selected on the validation split, Youden's J; metrics at that threshold unless noted)",
        "",
        "| Label | n (pos/neg) | AUROC (95% CI) | AUPRC | Sensitivity | Specificity | F1 | Brier | ECE |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for label, e in m.get("per_label", {}).items():
        op = (e.get("operating_points") or {}).get("tuned", {})
        lines.append(
            f"| {_label(label)} | {e.get('n')} ({e.get('positives')}/{e.get('negatives')}) | "
            f"{_f(e.get('auroc'))} {_ci(e.get('auroc_ci'))} | {_f(e.get('auprc'))} | {_f(op.get('sensitivity'))} | "
            f"{_f(op.get('specificity'))} | {_f(op.get('f1'))} | {_f(e.get('brier'))} | {_f(e.get('ece'))} |"
        )
    macro = m.get("macro", {})
    lines.append(
        f"| Macro average | — | {_f(macro.get('auroc'))} | {_f(macro.get('auprc'))} | {_f(macro.get('sensitivity'))} | "
        f"{_f(macro.get('specificity'))} | {_f(macro.get('f1'))} | {_f(macro.get('brier'))} | {_f(macro.get('ece'))} |"
    )
    return lines


def build_model_card(run: dict, version: str | None = None) -> dict:
    """Return ``{"markdown": str, "structured": dict}`` for a completed experiment record."""
    model = run.get("model", {})
    ds = run.get("dataset", {})
    cfg = run.get("config", {})
    metrics: dict = run.get("metrics") or {}
    robustness: dict = run.get("robustness") or {}
    runtime: dict = run.get("runtime") or {}
    training: dict = run.get("training") or {}
    version = version or model.get("version") or "v1"
    model_id = model.get("id", "model")
    synthetic = bool(ds.get("synthetic"))
    primary = (run.get("summary") or {}).get("primary_split")
    split_note = (run.get("summary") or {}).get("primary_split_note", "")

    md: list[str] = []
    md.append(f"# Model Card — `{model_id}` {version}")
    md.append("")
    md.append(f"> **{DISCLAIMER}**")
    md.append("")
    md.append(f"- **Run:** `{run.get('id')}` — {run.get('name', '')}")
    md.append(f"- **Generated:** {utc_now()}")
    md.append(f"- **Model version:** {version}")
    md.append("")
    md.append("## 1. Model purpose")
    md.append("")
    md.append("Research classifier that estimates three examination-level labels from knee MRI series in the MRNet format: "
              "abnormality, ACL tear and meniscal tear. Trained to study and compare deep-learning architectures and "
              "slice-aggregation strategies under controlled experimental conditions.")
    md.append("")
    if run.get("research_question"):
        md.append(f"**Research question for this run:** {run['research_question']}")
        md.append("")
    md.append("## 2. Model details")
    md.append("")
    md.append("| Property | Value |")
    md.append("|---|---|")
    md.append(f"| Model ID | `{model_id}` |")
    md.append(f"| Version | `{version}` |")
    md.append(f"| Architecture | `{model.get('architecture')}` ({model.get('family')}) |")
    md.append(f"| Trainable parameters | {model.get('params'):,} |" if isinstance(model.get("params"), int) else "| Trainable parameters | n/a |")
    md.append(f"| Planes used | {', '.join(model.get('planes') or [])} |")
    md.append(f"| Slice aggregation | {model.get('aggregation')} |")
    md.append(f"| Plane fusion | {model.get('fusion')} |")
    md.append(f"| Input | 1 × {model.get('input_size')} × {model.get('input_size')} per slice (single channel) |")
    md.append(f"| Random seed | {run.get('seed')} |")
    md.append(f"| Checkpoint | `{run.get('artifacts', {}).get('checkpoint', 'n/a')}` |")
    md.append("")
    md.append("## 3. Intended use")
    md.append("")
    md.append("- Educational and methodological research on medical image classification, benchmarking and explainability.")
    md.append("- Comparing architectures, preprocessing choices and aggregation strategies under identical data splits.")
    md.append("- Studying reliability, calibration and failure modes of research models.")
    md.append("")
    md.append("## 4. Out-of-scope and prohibited uses")
    md.append("")
    md.append("- **Not a medical device.** No regulatory clearance or clinical validation (for example FDA, CE or MDR).")
    md.append("- Do not use for diagnosis, triage, treatment planning, surgical decisions or any clinical decision-making.")
    md.append("- Do not input personal patient scans into the public demonstration; the platform provides no upload or diagnostic service.")
    md.append("- Do not present outputs, metrics or explanation maps as clinical evidence, nor redistribute restricted data or weights derived from restricted data without permission.")
    md.append("")
    md.append("## 5. Training data")
    md.append("")
    md.append(f"- **Dataset:** {ds.get('name', ds.get('id'))} (`{ds.get('id')}` v{ds.get('version')})")
    md.append(f"- **Data type:** {'**SYNTHETIC development fixture (computer phantoms, not patient data)**' if synthetic else 'Real research dataset (restricted access)'}")
    splits = ds.get("splits") or {}
    md.append("- **Splits:** " + ", ".join(f"{k} = {v} examinations" for k, v in splits.items()))
    md.append(f"- **Labels:** {', '.join(cfg.get('dataset', {}).get('labels', ['abnormal', 'acl', 'meniscus']))} (independent binary labels; labels may coexist)")
    md.append(f"- **Split disjointness check:** {'passed (no exam-ID or patient-ID overlap)' if ds.get('disjoint') else 'NOT verified'}")
    lic = ds.get("license") or {}
    if lic.get("name"):
        md.append(f"- **License / restrictions:** {lic.get('name')}. {lic.get('redistribution', '')}")
    if synthetic:
        md.append("- **Interpretation:** planted synthetic signals are learnable by construction. Metrics describe the software pipeline on the fixture and carry no evidence about real knee MRI or clinical populations.")
    else:
        md.append("- **Label provenance:** labels were extracted from clinical radiology reports, not from a prospective reference standard; report-derived labels can contain noise.")
    if split_note:
        md.append(f"- **Evaluation split role:** {split_note}")
    md.append("")
    md.append("## 6. Architecture and preprocessing")
    md.append("")
    md.append(f"- **Model:** {model.get('family')}. " + _architecture_note(model.get("architecture")))
    pp = cfg.get("preprocessing", {})
    aug = pp.get("augment", {})
    md.append(
        f"- **Preprocessing (fixed for all splits):** {pp.get('intensity', 'percentile')} intensity normalization per slice "
        f"(percentiles {pp.get('percentile', [0.5, 99.5])}), "
        + (f"even subsampling to at most {pp.get('max_slices')} slices per plane, " if pp.get("max_slices") else "")
        + f"bilinear resize to {model.get('input_size')}×{model.get('input_size')}; missing planes are masked, never imputed."
    )
    md.append(
        f"- **Training-only augmentation:** enabled={bool(aug.get('enabled'))}, rotation ±{aug.get('rotation_deg', 0)}°, "
        f"translation ±{aug.get('translate_frac', 0)} of image size, scale {aug.get('scale')}, gamma {aug.get('gamma')}, "
        f"Gaussian noise std {aug.get('noise_std')}, horizontal flip={bool(aug.get('hflip', False))} (off by default: laterality is not anatomically neutral)."
    )
    md.append("")
    md.append("## 7. Training procedure")
    md.append("")
    md.append(f"- Optimizer: {training.get('optimizer')} (lr={training.get('lr')}, weight decay={training.get('weight_decay')}); scheduler: {training.get('scheduler')}")
    md.append(f"- Loss: binary cross-entropy with logits, independent outputs; class weighting: {training.get('class_weighting')}")
    md.append(f"- Epochs configured: {training.get('epochs_configured')}; epochs run: {training.get('epochs_run')}; best epoch (by {training.get('monitor')}): {training.get('best_epoch')}; early stopping patience: {training.get('patience')}")
    md.append(f"- Model selection and threshold selection used the **validation split only**. The evaluation split was not used for any tuning decision.")
    md.append(f"- Runtime: device {runtime.get('device')}, training {runtime.get('train_duration_s')} s, inference {runtime.get('inference_ms_per_exam')} ms/exam (batch size 1), peak RSS {runtime.get('peak_rss_mb')} MB.")
    md.append("")
    md.append("## 8. Experimental performance")
    md.append("")
    md.append("All values below are computed from measured predictions. AUROC and AUPRC are threshold-free; sensitivity, specificity and F1 use thresholds selected on the validation split (Youden's J). Confidence intervals are examination-level percentile bootstrap intervals.")
    md.append("")
    for split, m in metrics.items():
        md.extend(_perf_table(split, m))
        md.append("")
    if robustness.get("conditions"):
        md.append("### Robustness checks (evaluation-time corruptions, no retraining)")
        md.append("")
        conds = robustness["conditions"]
        labels = robustness.get("labels") or []
        md.append("| Condition | " + " | ".join(f"{_label(l)} AUROC" for l in labels) + " |")
        md.append("|---|" + "---|" * len(labels))
        for c in conds:
            vals = []
            for l in labels:
                e = (c.get("metrics") or {}).get("per_label", {}).get(l, {})
                vals.append(_f(e.get("auroc")))
            md.append(f"| {c.get('label')} | " + " | ".join(vals) + " |")
        md.append("")
        md.append("Robustness conditions are perturbations applied at test time only. They probe sensitivity to distribution shift; they are not a substitute for external validation.")
        md.append("")
    md.append("## 9. Uncertainty and calibration")
    md.append("")
    if primary and primary in metrics:
        m = metrics[primary]
        md.append(f"- Macro AUROC: {_f(m.get('macro', {}).get('auroc'))}; macro Brier score: {_f(m.get('macro', {}).get('brier'))}; macro ECE: {_f(m.get('macro', {}).get('ece'))}.")
        md.append(f"- Bootstrap: {m.get('bootstrap', {}).get('n_boot')} exam-level resamples, percentile {int(100 * m.get('bootstrap', {}).get('level', 0.95))}% intervals.")
        warns = m.get("warnings") or []
        if warns:
            md.append("- Evaluation warnings: " + "; ".join(warns[:6]))
    md.append("- No uncertainty estimate from repeated training seeds is included in this single run; see the seed-variant experiments for run-to-run variation.")
    md.append("")
    md.append("## 10. Explainability")
    md.append("")
    md.append("- Grad-CAM maps and slice-influence rankings for selected evaluation examinations are stored in the run's `explainability/` folder and shown in the web workspace.")
    md.append(f"- {EXPLAIN_DISCLAIMER}")
    md.append("")
    md.append("## 11. Known limitations")
    md.append("")
    for lim in run.get("limitations") or []:
        md.append(f"- {lim}")
    md.append("")
    md.append("## 12. External validation status")
    md.append("")
    md.append("- **Not performed.** No independent institution, scanner or external dataset has been evaluated. External validation is required before any claim of generalisability.")
    md.append("")
    md.append("## 13. Version history")
    md.append("")
    md.append(f"- `{version}` — run `{run.get('id')}`, seed {run.get('seed')}, trained {run.get('completed_at')}.")
    md.append("")
    md.append("## 14. Citation and references")
    md.append("")
    md.append("- Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging: Development and retrospective validation of MRNet. *PLoS Med.* 2018;15(11):e1002699. doi:10.1371/journal.pmed.1002699")
    md.append("- Selvaraju RR, Cogswell M, Das A, Vedantam R, Parikh D, Batra D. Grad-CAM: Visual explanations from deep networks via gradient-based localization. *ICCV* 2017.")
    md.append("- Ilse M, Tomczak J, Welling M. Attention-based deep multiple instance learning. *ICML* 2018.")
    md.append("- Collins GS, Moons KGM, Dhiman P, et al. TRIPOD+AI statement. *BMJ* 2024;385:e078378.")
    md.append("")
    md.append("## 15. Disclaimer and AI assistance disclosure")
    md.append("")
    md.append(f"> {DISCLAIMER}")
    md.append("")
    md.append(AI_DISCLOSURE)
    md.append("")

    structured = {
        "model_id": model_id,
        "version": version,
        "run_id": run.get("id"),
        "name": run.get("name"),
        "purpose": "Research classifier for examination-level knee MRI labels (abnormality, ACL tear, meniscal tear). Not a medical device.",
        "research_question": run.get("research_question", ""),
        "architecture": {
            "architecture": model.get("architecture"),
            "family": model.get("family"),
            "params": model.get("params"),
            "planes": model.get("planes"),
            "aggregation": model.get("aggregation"),
            "fusion": model.get("fusion"),
            "input_size": model.get("input_size"),
        },
        "training_data": {
            "dataset_id": ds.get("id"),
            "dataset_name": ds.get("name"),
            "version": ds.get("version"),
            "synthetic": synthetic,
            "splits": splits,
            "labels": cfg.get("dataset", {}).get("labels", ["abnormal", "acl", "meniscus"]),
            "split_role_note": split_note,
        },
        "dataset_restrictions": lic,
        "performance": {
            split: {
                "per_label": {
                    label: {
                        "auroc": e.get("auroc"),
                        "auroc_ci": e.get("auroc_ci"),
                        "auprc": e.get("auprc"),
                        "brier": e.get("brier"),
                        "ece": e.get("ece"),
                        "operating_point": e.get("operating_points", {}).get("tuned"),
                    }
                    for label, e in m.get("per_label", {}).items()
                },
                "macro": m.get("macro"),
                "thresholds": m.get("thresholds"),
            }
            for split, m in metrics.items()
        },
        "robustness": robustness,
        "intended_use": [
            "Education and methods research on medical image classification, benchmarking and explainability.",
            "Controlled comparison of architectures, preprocessing and aggregation strategies on identical splits.",
        ],
        "prohibited_uses": [
            "Clinical diagnosis, triage, treatment or surgical decision-making of any kind.",
            "Public upload or processing of personal patient scans.",
            "Presenting outputs, metrics or explanation maps as clinical evidence or validated performance.",
            "Redistributing restricted datasets or weights derived from them without permission.",
        ],
        "limitations": list(run.get("limitations") or []),
        "uncertainty": {
            "bootstrap": "examination-level percentile bootstrap for AUROC/AUPRC/Brier/operating-point metrics",
            "repeated_seed_variance_in_this_run": False,
            "note": "No external validation. Wide intervals are expected with small evaluation sets.",
        },
        "explainability": {
            "available": bool(run.get("artifacts", {}).get("explainability")),
            "method": "Grad-CAM + attention or Grad-CAM-energy slice influence",
            "disclaimer": EXPLAIN_DISCLAIMER,
        },
        "external_validation": {"performed": False, "note": "No external dataset or institution has been evaluated."},
        "version_history": [{"version": version, "run_id": run.get("id"), "trained_at": run.get("completed_at"), "seed": run.get("seed")}],
        "citations": [
            "Bien N et al. PLoS Med. 2018;15(11):e1002699. doi:10.1371/journal.pmed.1002699",
            "Selvaraju RR et al. Grad-CAM. ICCV 2017.",
            "Ilse M et al. Attention-based deep multiple instance learning. ICML 2018.",
            "Collins GS et al. TRIPOD+AI statement. BMJ 2024;385:e078378.",
        ],
        "disclaimer": DISCLAIMER,
        "ai_disclosure": AI_DISCLOSURE,
        "generated_at": utc_now(),
    }
    return {"markdown": "\n".join(md), "structured": structured}


def _architecture_note(arch: str | None) -> str:
    if arch == "baseline_cnn":
        return "Shared 2D slice CNN; slice embeddings pooled per plane (masked mean/max), planes averaged, linear multi-label head. Serves as the baseline classifier."
    if arch == "mrnet_style":
        return ("Inspired by MRNet: per-slice CNN features, spatial pooling per slice, max pooling across slices per plane and plane fusion. "
                "Original modifications vs the published method: small randomly initialised backbone instead of ImageNet AlexNet, single network with learned fusion instead of three separately trained models combined by logistic regression, and multi-label sigmoid outputs.")
    if arch == "attention_resnet":
        return ("Residual slice encoder with configurable slice aggregation (gated attention multiple-instance learning by default; mean/max/logsumexp available for controlled ablations) and configurable plane fusion. "
                "The attention module follows Ilse et al. (2018); its use here is an empirical choice under test, not a novel scientific claim.")
    return ""
