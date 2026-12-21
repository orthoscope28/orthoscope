"""Model comparison on equivalent data splits and evaluation conditions."""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Any

import numpy as np

from research.config import EXPERIMENTS_DIR, LABELS
from research.evaluation.metrics import paired_bootstrap_auroc_diff
from research.utils import read_json, utc_now, write_json


def load_run_records(experiments_dir: str | Path = EXPERIMENTS_DIR, status: str | None = "completed") -> list[dict]:
    """Load experiment records from experiments/<id>/run.json (or registry)."""
    experiments_dir = Path(experiments_dir)
    records: list[dict] = []
    if experiments_dir.is_dir():
        for child in sorted(experiments_dir.iterdir()):
            rp = child / "run.json"
            if child.is_dir() and rp.exists():
                try:
                    rec = read_json(rp)
                except Exception:
                    continue
                if status is None or rec.get("status") == status:
                    records.append(rec)
    if not records:
        reg_path = experiments_dir / "registry.json"
        if reg_path.exists():
            try:
                reg = read_json(reg_path)
                for rec in reg.get("experiments", []):
                    if status is None or rec.get("status") == status:
                        records.append(rec)
            except Exception:
                pass
    records.sort(key=lambda r: str(r.get("id")))
    return records


def _safe_round(v: Any, d: int = 4) -> float | None:
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if (np.isnan(f) or np.isinf(f)) else round(f, d)


def comparison_row(run: dict, split: str | None = None) -> dict:
    """Flatten one experiment record into a comparison-table row for a split."""
    metrics = run.get("metrics") or {}
    primary = (run.get("summary") or {}).get("primary_split")
    split = split or primary
    m = metrics.get(split) or {}
    runtime = run.get("runtime") or {}
    training = run.get("training") or {}
    model = run.get("model") or {}
    per_label: dict[str, dict] = {}
    for label in LABELS:
        e = (m.get("per_label") or {}).get(label) or {}
        op = (e.get("operating_points") or {}).get("tuned") or {}
        per_label[label] = {
            "auroc": _safe_round(e.get("auroc")),
            "auroc_ci": e.get("auroc_ci"),
            "auprc": _safe_round(e.get("auprc")),
            "brier": _safe_round(e.get("brier")),
            "ece": _safe_round(e.get("ece")),
            "sensitivity": _safe_round(op.get("sensitivity")),
            "specificity": _safe_round(op.get("specificity")),
            "precision": _safe_round(op.get("precision")),
            "f1": _safe_round(op.get("f1")),
            "balanced_accuracy": _safe_round(op.get("balanced_accuracy")),
            "threshold": _safe_round(op.get("threshold")),
            "auroc_ci_low": (e.get("auroc_ci") or [None, None])[0] if e.get("auroc_ci") else None,
            "auroc_ci_high": (e.get("auroc_ci") or [None, None])[1] if e.get("auroc_ci") else None,
        }
    macro = m.get("macro") or {}
    robustness: dict[str, dict] = {}
    for cond in (run.get("robustness") or {}).get("conditions", []):
        if cond.get("id") == "clean":
            continue
        robustness[cond["id"]] = {
            label: _safe_round(((cond.get("metrics") or {}).get("per_label", {}).get(label) or {}).get("auroc")) for label in LABELS
        }
    return {
        "run_id": run.get("id"),
        "name": run.get("name"),
        "status": run.get("status"),
        "model_id": model.get("id"),
        "version": model.get("version"),
        "architecture": model.get("architecture"),
        "family": model.get("family"),
        "aggregation": model.get("aggregation"),
        "fusion": model.get("fusion"),
        "planes": model.get("planes"),
        "seed": run.get("seed"),
        "params": model.get("params"),
        "input_size": model.get("input_size"),
        "tags": run.get("tags") or [],
        "split": split,
        "dataset_id": (run.get("dataset") or {}).get("id"),
        "dataset_version": (run.get("dataset") or {}).get("version"),
        "synthetic": (run.get("dataset") or {}).get("synthetic"),
        "n_eval_exams": m.get("n_exams"),
        "epochs_configured": training.get("epochs_configured"),
        "epochs_run": training.get("epochs_run"),
        "best_epoch": training.get("best_epoch"),
        "class_weighting": training.get("class_weighting"),
        "train_duration_s": runtime.get("train_duration_s"),
        "inference_ms_per_exam": runtime.get("inference_ms_per_exam"),
        "checkpoint_size_mb": runtime.get("checkpoint_size_mb", runtime.get("model_checkpoint_size_mb")),
        "peak_rss_mb": runtime.get("peak_rss_mb"),
        "macro_auroc": _safe_round(macro.get("auroc")),
        "macro_auprc": _safe_round(macro.get("auprc")),
        "macro_brier": _safe_round(macro.get("brier")),
        "macro_ece": _safe_round(macro.get("ece")),
        "macro_f1": _safe_round(macro.get("f1")),
        "macro_balanced_accuracy": _safe_round(macro.get("balanced_accuracy")),
        "per_label": per_label,
        "robustness": robustness,
        "has_explanations": bool((run.get("artifacts") or {}).get("explainability")),
    }


def _load_predictions(exp_dir: Path, split: str) -> dict | None:
    path = exp_dir / f"predictions_{split}.npz"
    if not path.exists():
        return None
    with np.load(path) as data:
        return {
            "exam_ids": [str(x) for x in data["exam_ids"].tolist()],
            "probs": data["probs"].astype(float),
            "labels": data["labels"].astype(int),
            "label_available": data["label_available"].astype(bool) if "label_available" in data.files else np.ones(len(data["exam_ids"]), dtype=bool),
        }


def _align_predictions(records: list[dict], split: str, experiments_dir: Path) -> tuple[dict[str, dict], list[str]]:
    warnings: list[str] = []
    preds: dict[str, dict] = {}
    for rec in records:
        pr = _load_predictions(experiments_dir / rec["id"], split)
        if pr is None:
            warnings.append(f"{rec['id']}: no stored predictions for split '{split}' (evaluated on a different split?)")
            continue
        preds[rec["id"]] = pr
    return preds, warnings


def paired_comparison(
    run_a: dict,
    run_b: dict,
    split: str | None = None,
    experiments_dir: str | Path = EXPERIMENTS_DIR,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
) -> dict | None:
    """Paired exam-level bootstrap comparison of two runs (A - B) on their common exams."""
    experiments_dir = Path(experiments_dir)
    split = split or (run_a.get("summary") or {}).get("primary_split") or "test"
    pa = _load_predictions(experiments_dir / run_a["id"], split)
    pb = _load_predictions(experiments_dir / run_b["id"], split)
    if pa is None or pb is None:
        return None
    index_b = {eid: k for k, eid in enumerate(pb["exam_ids"])}
    common = [k for k, eid in enumerate(pa["exam_ids"]) if eid in index_b]
    if len(common) < 5:
        return None
    ia = np.array(common)
    ib = np.array([index_b[pa["exam_ids"][k]] for k in common])
    per_label: dict[str, dict] = {}
    for li, label in enumerate(LABELS):
        ya, yb = pa["labels"][ia, li], pb["labels"][ib, li]
        if not np.array_equal(ya, yb):
            per_label[label] = {"error": "label mismatch on common exams"}
            continue
        res = paired_bootstrap_auroc_diff(ya, pa["probs"][ia, li], pb["probs"][ib, li], n_boot=n_boot, seed=seed + li * 13, level=level)
        per_label[label] = res or {"error": "AUROC undefined"}
    diffs = [v["diff"] for v in per_label.values() if isinstance(v, dict) and v.get("diff") is not None]
    return {
        "a": run_a["id"],
        "b": run_b["id"],
        "split": split,
        "n_common_exams": int(len(common)),
        "per_label": per_label,
        "macro_auroc_a": _safe_round(float(np.mean([v["auroc_a"] for v in per_label.values() if isinstance(v, dict) and v.get("auroc_a") is not None]))) if diffs else None,
        "macro_auroc_b": _safe_round(float(np.mean([v["auroc_b"] for v in per_label.values() if isinstance(v, dict) and v.get("auroc_b") is not None]))) if diffs else None,
        "macro_diff": _safe_round(float(np.mean(diffs))) if diffs else None,
        "note": "Paired exam-level bootstrap (A - B); per-label percentile CI and approximate two-sided p-value. Exploratory; no multiplicity correction.",
    }


def build_comparison(
    records: list[dict],
    split: str | None = None,
    experiments_dir: str | Path = EXPERIMENTS_DIR,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
) -> dict:
    """Build a comparison payload: rows, aligned curves, paired bootstrap tests and seed aggregates."""
    experiments_dir = Path(experiments_dir)
    warnings: list[str] = []
    if split is None:
        splits = [(r.get("summary") or {}).get("primary_split") for r in records]
        split = max(set(splits), key=splits.count) if splits else "test"
    rows = [comparison_row(r, split) for r in records]
    # Alignment check: same dataset version + identical evaluation exam set per split
    sigs: dict[str, tuple] = {}
    preds, warn = _align_predictions(records, split, experiments_dir)
    warnings.extend(warn)
    for rid, pr in preds.items():
        rows_by_id = next((r for r in rows if r["run_id"] == rid), {})
        sigs[rid] = (rows_by_id.get("dataset_id"), rows_by_id.get("dataset_version"), tuple(pr["exam_ids"]))
    aligned = len(preds) >= 1 and len(set(sigs.values())) == 1 and len(preds) == len(records)
    if len(preds) == 0:
        warnings.append(f"No stored predictions found for split '{split}'; curve overlays and paired tests are unavailable.")
    elif not aligned and len(preds) > 1:
        warnings.append("Selected experiments were not evaluated on the same exam set/dataset version; comparisons are NOT on equivalent splits.")
    if len(preds) > 1 and len(set((v[0], v[1]) for v in sigs.values())) > 1:
        warnings.append("Selected experiments use different dataset versions.")

    # Curve overlays
    curves: dict[str, dict] = {}
    for rec in records:
        m = (rec.get("metrics") or {}).get(split)
        if not m:
            continue
        curves[rec["id"]] = {
            "name": rec.get("name"),
            "model_id": (rec.get("model") or {}).get("id"),
            "labels": {
                lab: {
                    "roc": (e.get("roc") or {}),
                    "pr": (e.get("pr") or {}),
                    "calibration": (e.get("calibration") or {}).get("bins", []),
                    "auroc": e.get("auroc"),
                }
                for lab, e in (m.get("per_label") or {}).items()
            },
        }

    # Paired bootstrap tests (aligned exams only)
    pairwise: list[dict] = []
    ids = [r["id"] for r in records if r["id"] in preds]
    if aligned and len(ids) <= 8:
        for i in range(len(ids)):
            for j in range(i + 1, len(ids)):
                a, b = ids[i], ids[j]
                pa, pb = preds[a], preds[b]
                index_b = {eid: k for k, eid in enumerate(pb["exam_ids"])}
                common = [k for k, eid in enumerate(pa["exam_ids"]) if eid in index_b]
                if len(common) < 5:
                    continue
                ia = np.array(common)
                ib = np.array([index_b[pa["exam_ids"][k]] for k in common])
                ya, yb = pa["labels"][ia], pb["labels"][ib]
                for li, label in enumerate(LABELS):
                    if not np.array_equal(ya[:, li], yb[:, li]):
                        warnings.append(f"{a} vs {b}: label mismatch for '{label}' on common exams; paired test skipped.")
                        continue
                    res = paired_bootstrap_auroc_diff(ya[:, li], pa["probs"][ia, li], pb["probs"][ib, li], n_boot=n_boot, seed=seed + li * 13 + i * 7 + j, level=level)
                    if res is None:
                        continue
                    pairwise.append({"a": a, "b": b, "label": label, "n_common_exams": int(len(common)), **res})
    elif aligned and len(ids) > 8:
        warnings.append("Paired tests are limited to 8 selected experiments.")

    # Seed aggregates: group by model configuration signature
    groups: dict[str, dict] = {}
    for row in rows:
        if row.get("status") != "completed":
            continue
        key = f"{row['model_id']}|{row['aggregation']}|{row['fusion']}|{'+'.join(row.get('planes') or [])}"
        g = groups.setdefault(key, {"group": key, "model_id": row["model_id"], "aggregation": row["aggregation"], "fusion": row["fusion"], "planes": row["planes"], "runs": [], "seeds": []})
        g["runs"].append(row["run_id"])
        g["seeds"].append(row["seed"])
    seed_aggregates: list[dict] = []
    for g in groups.values():
        member_rows = [r for r in rows if r["run_id"] in g["runs"]]
        macro_vals = [r["macro_auroc"] for r in member_rows if r["macro_auroc"] is not None]
        agg = {
            **{k: g[k] for k in ("group", "model_id", "aggregation", "fusion", "planes", "runs", "seeds")},
            "n_runs": len(member_rows),
            "macro_auroc_mean": _safe_round(float(np.mean(macro_vals))) if macro_vals else None,
            "macro_auroc_std": _safe_round(float(np.std(macro_vals, ddof=1))) if len(macro_vals) > 1 else None,
            "macro_auroc_min": _safe_round(min(macro_vals)) if macro_vals else None,
            "macro_auroc_max": _safe_round(max(macro_vals)) if macro_vals else None,
            "per_label_auroc_mean": {},
            "per_label_auroc_std": {},
        }
        for label in LABELS:
            vals = [r["per_label"][label]["auroc"] for r in member_rows if r["per_label"][label]["auroc"] is not None]
            agg["per_label_auroc_mean"][label] = _safe_round(float(np.mean(vals))) if vals else None
            agg["per_label_auroc_std"][label] = _safe_round(float(np.std(vals, ddof=1))) if len(vals) > 1 else None
        seed_aggregates.append(agg)

    return {
        "generated_at": utc_now(),
        "split": split,
        "n_experiments": len(records),
        "aligned": bool(aligned),
        "alignment_note": "Experiments share the same dataset version and identical evaluation exam IDs for this split."
        if aligned
        else "Experiments are not all evaluated on the same exam set; see warnings.",
        "warnings": warnings,
        "rows": rows,
        "curves": curves,
        "pairwise": pairwise,
        "seed_aggregates": seed_aggregates,
        "bootstrap": {"n_boot": n_boot, "seed": seed, "level": level, "unit": "examination", "method": "paired percentile bootstrap"},
    }


def comparison_csv_rows(comparison: dict) -> tuple[list[str], list[dict]]:
    cols = [
        "run_id", "name", "model_id", "version", "architecture", "aggregation", "fusion", "planes", "seed", "params",
        "split", "dataset_id", "dataset_version", "synthetic", "n_eval_exams", "epochs_run", "train_duration_s",
        "inference_ms_per_exam", "checkpoint_size_mb", "macro_auroc", "macro_auprc", "macro_brier", "macro_ece", "macro_f1",
    ]
    for label in LABELS:
        cols += [f"{label}_auroc", f"{label}_auroc_ci_low", f"{label}_auroc_ci_high", f"{label}_auprc", f"{label}_sensitivity", f"{label}_specificity", f"{label}_f1", f"{label}_brier", f"{label}_ece", f"{label}_threshold"]
    out_rows = []
    for row in comparison.get("rows", []):
        flat = {c: row.get(c) for c in cols}
        if isinstance(flat.get("planes"), list):
            flat["planes"] = "+".join(flat["planes"])
        for label in LABELS:
            pl = row["per_label"].get(label, {})
            for k in ("auroc", "auroc_ci_low", "auroc_ci_high", "auprc", "sensitivity", "specificity", "f1", "brier", "ece", "threshold"):
                flat[f"{label}_{k}"] = pl.get(k)
        out_rows.append(flat)
    return cols, out_rows


def write_comparison_csv(path: str | Path, comparison: dict) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    cols, rows = comparison_csv_rows(comparison)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=cols)
        writer.writeheader()
        for r in rows:
            writer.writerow({k: ("" if r.get(k) is None else (str(r[k]).lower() if isinstance(r.get(k), bool) else r[k])) for k in cols})
    return path


def save_comparison(comparison: dict, name: str, out_dir: str | Path = EXPERIMENTS_DIR / "comparisons") -> dict:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / f"{name}.json"
    csv_path = out_dir / f"{name}.csv"
    write_json(json_path, comparison)
    write_comparison_csv(csv_path, comparison)
    return {"json": str(json_path), "csv": str(csv_path)}


def markdown_table(rows: list[dict], split: str | None = None) -> str:
    header = "| Run | Model | Aggregation | Fusion | Planes | Seed | Params | Macro AUROC | Abnormal | ACL | Meniscus | Brier | ECE | ms/exam |"
    sep = "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"
    lines = [header, sep]
    for r in rows:
        pl = r["per_label"]
        lines.append(
            f"| {r['run_id']} | {r['model_id']} {r.get('version') or ''} | {r['aggregation']} | {r['fusion']} | {'+'.join(r.get('planes') or [])} | {r['seed']} | "
            f"{r['params']} | {r['macro_auroc']} | {pl['abnormal']['auroc']} | {pl['acl']['auroc']} | {pl['meniscus']['auroc']} | {r['macro_brier']} | {r['macro_ece']} | {r['inference_ms_per_exam']} |"
        )
    return "\n".join(lines)
