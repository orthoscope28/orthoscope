"""Export measured research results to CSV, JSON, PDF, YAML and figure archives.

Every exported report is a research report, not a patient-facing medical
report. Values come from stored experiment artifacts.
"""
from __future__ import annotations

import csv
import zipfile
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from research.config import DISCLAIMER, LABEL_DISPLAY
from research.model_card import AI_DISCLOSURE
from research.utils import read_json, utc_now, write_json

CSV_COLUMNS = [
    "split", "label", "n", "positives", "negatives", "prevalence",
    "auroc", "auroc_ci_low", "auroc_ci_high", "auprc", "auprc_ci_low", "auprc_ci_high",
    "brier", "brier_ci_low", "brier_ci_high", "ece", "mce",
    "threshold_tuned", "threshold_default", "accuracy", "balanced_accuracy",
    "sensitivity", "specificity", "precision", "recall", "f1", "tp", "tn", "fp", "fn",
]


def _pair(ci: Any) -> tuple[Any, Any]:
    if ci and isinstance(ci, (list, tuple)) and len(ci) == 2:
        return ci[0], ci[1]
    return None, None


def _row(split: str, label: str, m: dict) -> dict:
    op = (m.get("operating_points") or {}).get("tuned", {})
    cm = op.get("confusion", {})
    a_lo, a_hi = _pair(m.get("auroc_ci"))
    p_lo, p_hi = _pair(m.get("auprc_ci"))
    b_lo, b_hi = _pair(m.get("brier_ci"))
    return {
        "split": split,
        "label": label,
        "n": m.get("n"),
        "positives": m.get("positives"),
        "negatives": m.get("negatives"),
        "prevalence": m.get("prevalence"),
        "auroc": m.get("auroc"),
        "auroc_ci_low": a_lo,
        "auroc_ci_high": a_hi,
        "auprc": m.get("auprc"),
        "auprc_ci_low": p_lo,
        "auprc_ci_high": p_hi,
        "brier": m.get("brier"),
        "brier_ci_low": b_lo,
        "brier_ci_high": b_hi,
        "ece": m.get("ece"),
        "mce": m.get("mce"),
        "threshold_tuned": m.get("thresholds", {}).get("tuned"),
        "threshold_default": m.get("thresholds", {}).get("default"),
        "accuracy": op.get("accuracy"),
        "balanced_accuracy": op.get("balanced_accuracy"),
        "sensitivity": op.get("sensitivity"),
        "specificity": op.get("specificity"),
        "precision": op.get("precision"),
        "recall": op.get("recall"),
        "f1": op.get("f1"),
        "tp": cm.get("tp"),
        "tn": cm.get("tn"),
        "fp": cm.get("fp"),
        "fn": cm.get("fn"),
    }


def metrics_rows(metrics_by_split: dict[str, dict], robustness: dict | None = None) -> list[dict]:
    rows: list[dict] = []
    for split, metrics in metrics_by_split.items():
        for label, m in metrics.get("per_label", {}).items():
            rows.append(_row(split, label, m))
    if robustness:
        base = robustness.get("base_split", "test")
        for cond in robustness.get("conditions", []):
            if cond.get("id") == "clean":
                continue
            for label, m in (cond.get("metrics") or {}).get("per_label", {}).items():
                rows.append(_row(f"{base}|{cond.get('id')}", label, m))
    return rows


def _csv_safe(value):
    """Neutralise spreadsheet formula prefixes in text cells; numbers stay numbers."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return value
    s = str(value)
    stripped = s.lstrip()
    if stripped and stripped[0] in ("=", "+", "-", "@", "\t", "\r"):
        try:
            float(stripped.rstrip("%"))
        except ValueError:
            return "'" + s
    return s


def write_metrics_csv(path: str | Path, rows: list[dict]) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=CSV_COLUMNS)
        writer.writeheader()
        for r in rows:
            writer.writerow({k: _csv_safe(r.get(k)) for k in CSV_COLUMNS})
    return path


def load_metrics_csv(path: str | Path) -> list[dict]:
    with open(path, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _zip_files(zip_path: Path, files: list[Path], arc_prefix: str = "") -> Path | None:
    files = [f for f in files if f.exists()]
    if not files:
        return None
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for f in files:
            zf.write(f, arcname=f"{arc_prefix}{f.name}")
    return zip_path


def write_pdf_summary(path: str | Path, run: dict, exp_dir: Path) -> Path:
    """Render a short research summary PDF with reportlab (tables + ROC figure)."""
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Image as RLImage
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    styles = getSampleStyleSheet()
    navy = colors.HexColor("#0f2540")
    teal = colors.HexColor("#0d9488")
    h1 = ParagraphStyle("h1x", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=16, leading=20, alignment=TA_LEFT, textColor=navy, spaceAfter=2)
    h2 = ParagraphStyle("h2x", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=10.5, leading=13, spaceBefore=9, spaceAfter=3, textColor=navy)
    body = ParagraphStyle("bodyx", parent=styles["BodyText"], fontName="Helvetica", fontSize=8.6, leading=11.4, textColor=colors.HexColor("#1e293b"))
    small = ParagraphStyle("smallx", parent=body, fontSize=7.6, leading=9.8, textColor=colors.HexColor("#475569"))
    disc = ParagraphStyle("discx", parent=body, fontSize=8.6, leading=11.4, textColor=colors.HexColor("#7c2d12"), backColor=colors.HexColor("#fff7ed"), borderColor=colors.HexColor("#fdba74"), borderWidth=0.6, borderPadding=5)
    cell = ParagraphStyle("cellx", parent=body, fontSize=7.4, leading=9.2, textColor=colors.HexColor("#0f172a"))
    cell_r = ParagraphStyle("cellrx", parent=cell, alignment=2)

    def table(rows: list[list[Any]], col_widths: list[float], numeric_from: int = 99) -> Table:
        t = Table(rows, colWidths=col_widths, repeatRows=1)
        style = [
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.4),
            ("LEADING", (0, 0), (-1, -1), 9.2),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("BACKGROUND", (0, 0), (-1, 0), navy),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 2.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 3.5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 3.5),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f1f5f9")]),
            ("LINEBELOW", (0, 0), (-1, 0), 0.6, teal),
            ("ALIGN", (numeric_from, 1), (-1, -1), "RIGHT"),
        ]
        t.setStyle(TableStyle(style))
        return t

    model = run.get("model", {})
    ds = run.get("dataset", {})
    summary = run.get("summary", {}) or {}
    metrics = run.get("metrics") or {}
    robustness = run.get("robustness") or {}
    training = run.get("training") or {}
    runtime = run.get("runtime") or {}
    primary = summary.get("primary_split")

    def f(v: Any, d: int = 3) -> str:
        if v is None:
            return "n/a"
        try:
            return f"{float(v):.{d}f}"
        except (TypeError, ValueError):
            return str(v)

    def ci(v: Any) -> str:
        if not v or len(v) != 2:
            return "n/a"
        return f"[{float(v[0]):.3f}, {float(v[1]):.3f}]"

    story: list[Any] = []
    story.append(Paragraph("OrthoScope Research — Experiment Summary", h1))
    story.append(Paragraph(f"Experiment {escape(str(run.get('id')))} · {escape(str(run.get('name', '')))} · Model {escape(str(model.get('id')))} {escape(str(model.get('version') or ''))} · Generated {utc_now()}", small))
    story.append(Spacer(1, 5))
    story.append(Paragraph("<b>Research report — not a medical report.</b> " + escape(DISCLAIMER), disc))
    story.append(Spacer(1, 6))

    story.append(Paragraph("1. Experiment identification", h2))
    meta_rows = [
        ["Field", "Value"],
        ["Experiment ID", run.get("id")],
        ["Run name", run.get("name")],
        ["Status", run.get("status")],
        ["Research question", run.get("research_question") or "(not specified)"],
        ["Model", f"{model.get('id')} {model.get('version') or ''} — {model.get('family')}"],
        ["Architecture", f"{model.get('architecture')} | aggregation={model.get('aggregation')} | fusion={model.get('fusion')} | planes={', '.join(model.get('planes') or [])}"],
        ["Parameters", f"{model.get('params'):,}" if isinstance(model.get("params"), int) else "n/a"],
        ["Dataset", f"{ds.get('name')} ({ds.get('id')} v{ds.get('version')}){' — SYNTHETIC fixture (not patient data)' if ds.get('synthetic') else ' — real research data'}"],
        ["Splits (exams)", ", ".join(f"{k}: {v}" for k, v in (ds.get("splits") or {}).items())],
        ["Primary evaluation split", f"{primary}"],
        ["Seed / training", f"seed={run.get('seed')}; {training.get('epochs_run')}/{training.get('epochs_configured')} epochs; best epoch {training.get('best_epoch')}"],
        ["Completed", run.get("completed_at")],
        ["Config hash", run.get("config_hash")],
    ]
    story.append(table([[Paragraph(escape(str(c)), cell) for c in r] for r in meta_rows], [36 * mm, 132 * mm]))
    story.append(Spacer(1, 4))
    if summary.get("primary_split_note"):
        story.append(Paragraph("<b>Split role:</b> " + escape(summary["primary_split_note"]), body))

    story.append(Paragraph("2. Evaluation methodology", h2))
    story.append(Paragraph(
        "Independent binary labels (abnormality, ACL tear, meniscal tear). Thresholds were selected on the validation split by "
        "maximising Youden's J and applied unchanged to the evaluation split. AUROC and AUPRC are threshold-free; accuracy, balanced "
        "accuracy, sensitivity, specificity, precision and F1 use the validation-tuned threshold (the prespecified 0.5 threshold is "
        "also stored in the experiment metrics). Calibration is summarised by the Brier score and expected calibration error (ECE, "
        "10 equal-width bins). Uncertainty is estimated with examination-level percentile bootstrap confidence intervals "
        f"({(metrics.get(primary) or metrics.get('val') or {}).get('bootstrap', {}).get('n_boot', 'n/a')} resamples). "
        "No test-split information was used for model or threshold selection.", body))

    story.append(Paragraph("3. Measured results", h2))
    for split, m in metrics.items():
        story.append(Paragraph(
            f"<b>{escape(split)} split</b> — {m.get('n_exams')} examinations. Operating point at validation-tuned thresholds (Youden's J).",
            body,
        ))
        rows = [["Label", "n (pos/neg)", "AUROC (95% CI)", "AUPRC", "Sens", "Spec", "F1", "Brier", "ECE"]]
        for label, e in m.get("per_label", {}).items():
            op = (e.get("operating_points") or {}).get("tuned", {})
            rows.append([
                LABEL_DISPLAY.get(label, label), f"{e.get('n')} ({e.get('positives')}/{e.get('negatives')})",
                f"{f(e.get('auroc'))} {ci(e.get('auroc_ci'))}", f(e.get("auprc")), f(op.get("sensitivity")),
                f(op.get("specificity")), f(op.get("f1")), f(e.get("brier")), f(e.get("ece")),
            ])
        macro = m.get("macro", {})
        rows.append(["Macro", "—", f(macro.get("auroc")), f(macro.get("auprc")), f(macro.get("sensitivity")), f(macro.get("specificity")), f(macro.get("f1")), f(macro.get("brier")), f(macro.get("ece"))])
        story.append(Spacer(1, 2))
        story.append(table(rows, [24 * mm, 22 * mm, 34 * mm, 15 * mm, 15 * mm, 15 * mm, 15 * mm, 14 * mm, 14 * mm], numeric_from=1))
        thr_txt = "; ".join(f"{LABEL_DISPLAY.get(l, l)}: {v.get('tuned'):.2f} (default {v.get('default'):.2f})" for l, v in (m.get("thresholds") or {}).items())
        story.append(Paragraph("Thresholds: " + escape(thr_txt), small))
        warns = m.get("warnings") or []
        if warns:
            story.append(Paragraph("Warnings: " + escape("; ".join(warns[:6])), small))
        story.append(Spacer(1, 4))

    if robustness.get("conditions"):
        story.append(Paragraph("4. Robustness checks (evaluation-time corruptions, no retraining)", h2))
        labels = robustness.get("labels") or []
        rows = [["Condition"] + [f"{LABEL_DISPLAY.get(l, l)} AUROC" for l in labels]]
        for c in robustness["conditions"]:
            rows.append([c.get("label")] + [f(((c.get("metrics") or {}).get("per_label", {}).get(l, {}) or {}).get("auroc")) for l in labels])
        story.append(table(rows, [70 * mm] + [24 * mm] * len(labels), numeric_from=1))
        story.append(Spacer(1, 4))

    roc_png = exp_dir / "figures" / f"roc_{primary}.png" if primary else None
    if roc_png is None or not roc_png.exists():
        cands = sorted((exp_dir / "figures").glob("roc_*.png"))
        roc_png = cands[0] if cands else None
    if roc_png and roc_png.exists():
        story.append(Paragraph("5. Figure — ROC curves", h2))
        story.append(RLImage(str(roc_png), width=118 * mm, height=118 * mm * 0.87))
        story.append(Paragraph("High-resolution PNG and SVG versions of all figures are included in the experiment figure export.", small))
        story.append(Spacer(1, 4))

    story.append(Paragraph("6. Limitations", h2))
    for lim in run.get("limitations") or []:
        story.append(Paragraph("• " + escape(str(lim)), body))

    story.append(Paragraph("7. Model card summary", h2))
    story.append(Paragraph(
        f"Model `{escape(str(model.get('id')))}` version `{escape(str(model.get('version')))}` is a research classifier trained on "
        f"{escape(str(ds.get('name')))}. Intended for education and methods research only. Prohibited uses include clinical diagnosis, "
        "triage, treatment planning and processing personal patient scans. External validation: not performed.", body))
    story.append(Paragraph(f"Checkpoint: {escape(str((run.get('artifacts') or {}).get('checkpoint', 'n/a')))}; runtime: device {escape(str(runtime.get('device')))}, training {escape(str(runtime.get('train_duration_s')))} s, inference {escape(str(runtime.get('inference_ms_per_exam')))} ms/exam.", small))

    story.append(Spacer(1, 6))
    story.append(Paragraph("8. Disclaimer and AI assistance disclosure", h2))
    story.append(Paragraph(escape(DISCLAIMER), body))
    story.append(Paragraph(escape(AI_DISCLOSURE), small))

    doc = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm,
                            title=f"OrthoScope Research — {run.get('id')} — {run.get('name')}", author="OrthoScope Research")
    doc.build(story)
    return path


def export_experiment(run: dict, metrics_by_split: dict[str, dict], figures: list[dict], exp_dir: Path, robustness: dict | None = None) -> dict:
    """Write all export files for an experiment and return relative artifact paths."""
    exp_dir = Path(exp_dir)
    out = exp_dir / "exports"
    out.mkdir(parents=True, exist_ok=True)
    exp_id = run["id"]

    csv_path = write_metrics_csv(out / f"{exp_id}_metrics.csv", metrics_rows(metrics_by_split, robustness))

    results = {
        "experiment": {k: v for k, v in run.items() if k not in ("config",)},
        "config": run.get("config"),
        "metrics": metrics_by_split,
        "robustness": robustness,
        "figures": figures,
        "disclaimer": DISCLAIMER,
        "ai_disclosure": AI_DISCLOSURE,
        "exported_at": utc_now(),
    }
    json_path = out / f"{exp_id}_results.json"
    write_json(json_path, results)

    cfg_path = out / f"{exp_id}_config.yaml"
    if (exp_dir / "config.yaml").exists():
        cfg_path.write_text((exp_dir / "config.yaml").read_text(encoding="utf-8"), encoding="utf-8")

    pdf_path = write_pdf_summary(out / f"{exp_id}_summary.pdf", run, exp_dir)

    fig_files = []
    for fig in figures:
        for key in ("png", "svg"):
            if fig.get(key):
                fig_files.append(exp_dir / "figures" / fig[key])
    figures_zip = _zip_files(out / f"{exp_id}_figures.zip", fig_files, arc_prefix="figures/")

    pred_files = [exp_dir / "predictions.csv"] + sorted(exp_dir.glob("predictions_*.npz"))
    pred_zip = _zip_files(out / f"{exp_id}_predictions.zip", pred_files)

    artifacts = {
        "csv": f"exports/{csv_path.name}",
        "json": f"exports/{json_path.name}",
        "pdf": f"exports/{pdf_path.name}",
        "config": f"exports/{cfg_path.name}" if cfg_path.exists() else None,
        "figures_zip": f"exports/{figures_zip.name}" if figures_zip else None,
        "predictions_zip": f"exports/{pred_zip.name}" if pred_zip else None,
        "exports_dir": "exports",
    }
    return artifacts


def export_from_dir(exp_dir: str | Path, kind: str) -> Path | None:
    """Resolve an export kind ('csv', 'json', 'pdf', 'config', 'figures', 'predictions') for an experiment directory."""
    exp_dir = Path(exp_dir)
    run_path = exp_dir / "run.json"
    if not run_path.exists():
        return None
    run = read_json(run_path)
    exports = (run.get("artifacts") or {}).get("exports") or {}
    exp_id = run["id"]
    mapping = {
        "csv": f"{exp_id}_metrics.csv",
        "json": f"{exp_id}_results.json",
        "pdf": f"{exp_id}_summary.pdf",
        "config": f"{exp_id}_config.yaml",
        "figures": f"{exp_id}_figures.zip",
        "predictions": f"{exp_id}_predictions.zip",
    }
    name = mapping.get(kind)
    if not name:
        return None
    p = exp_dir / "exports" / name
    return p if p.exists() else None
