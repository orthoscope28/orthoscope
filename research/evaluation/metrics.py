"""Scientific evaluation metrics (no fabricated values; every number comes from predictions)."""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve, roc_auc_score, roc_curve


def _num(x: Any, digits: int = 4) -> float | None:
    if x is None:
        return None
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if math.isnan(v) or math.isinf(v):
        return None
    return round(v, digits)


def _downsample(xs: np.ndarray, ys: np.ndarray, max_points: int = 80) -> tuple[list[float], list[float]]:
    n = len(xs)
    if n == 0:
        return [], []
    if n > max_points:
        idx = np.unique(np.linspace(0, n - 1, max_points).astype(int))
        xs, ys = xs[idx], ys[idx]
    return [round(float(v), 4) for v in xs], [round(float(v), 4) for v in ys]


def safe_auroc(y_true: np.ndarray, y_prob: np.ndarray) -> float | None:
    if len(y_true) == 0 or len(np.unique(y_true)) < 2:
        return None
    return float(roc_auc_score(y_true, y_prob))


def safe_auprc(y_true: np.ndarray, y_prob: np.ndarray) -> float | None:
    if len(y_true) == 0 or len(np.unique(y_true)) < 2:
        return None
    return float(average_precision_score(y_true, y_prob))


def calibration_bins(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> dict:
    """Equal-width reliability diagram bins, ECE and MCE."""
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    n = max(len(y_true), 1)
    bins = []
    ece = 0.0
    mce = 0.0
    for i in range(n_bins):
        lo, hi = float(edges[i]), float(edges[i + 1])
        if i < n_bins - 1:
            mask = (y_prob >= lo) & (y_prob < hi)
        else:
            mask = (y_prob >= lo) & (y_prob <= hi)
        cnt = int(mask.sum())
        if cnt == 0:
            bins.append({"lo": round(lo, 2), "hi": round(hi, 2), "count": 0, "mean_predicted": None, "observed_frequency": None})
            continue
        mp = float(y_prob[mask].mean())
        of = float(y_true[mask].mean())
        gap = abs(mp - of)
        ece += cnt / n * gap
        mce = max(mce, gap)
        bins.append(
            {
                "lo": round(lo, 2),
                "hi": round(hi, 2),
                "count": cnt,
                "mean_predicted": round(mp, 4),
                "observed_frequency": round(of, 4),
            }
        )
    return {"bins": bins, "ece": round(float(ece), 4), "mce": round(float(mce), 4), "n_bins": n_bins}


def calibration_slope_intercept(y_true: np.ndarray, y_prob: np.ndarray) -> tuple[float | None, float | None]:
    """Calibration slope and intercept from logistic recalibration on the logit of predictions.

    Perfect calibration has slope 1 and intercept 0. Values are unstable with
    small samples and reported for descriptive purposes only.
    """
    if len(y_true) < 5 or len(np.unique(y_true)) < 2:
        return None, None
    p = np.clip(y_prob, 1e-4, 1 - 1e-4)
    logit = np.log(p / (1 - p)).reshape(-1, 1)
    try:
        import warnings

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            lr = LogisticRegression(C=1e6, solver="lbfgs", max_iter=1000)
            lr.fit(logit, y_true.astype(int))
        return _num(lr.coef_[0][0], 3), _num(lr.intercept_[0], 3)
    except Exception:
        return None, None


def classification_at_threshold(y_true: np.ndarray, y_prob: np.ndarray, threshold: float) -> dict:
    y_true = np.asarray(y_true).astype(int)
    pred = (np.asarray(y_prob) >= threshold).astype(int)
    tp = int(((pred == 1) & (y_true == 1)).sum())
    tn = int(((pred == 0) & (y_true == 0)).sum())
    fp = int(((pred == 1) & (y_true == 0)).sum())
    fn = int(((pred == 0) & (y_true == 1)).sum())
    n = tp + tn + fp + fn
    sens = tp / (tp + fn) if (tp + fn) > 0 else None
    spec = tn / (tn + fp) if (tn + fp) > 0 else None
    prec = tp / (tp + fp) if (tp + fp) > 0 else None
    acc = (tp + tn) / n if n else None
    bal = (sens + spec) / 2 if (sens is not None and spec is not None) else None
    f1 = (2 * tp / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 0.0
    return {
        "threshold": round(float(threshold), 4),
        "accuracy": _num(acc),
        "balanced_accuracy": _num(bal),
        "sensitivity": _num(sens),
        "specificity": _num(spec),
        "precision": _num(prec),
        "recall": _num(sens),
        "f1": _num(f1),
        "confusion": {"tp": tp, "tn": tn, "fp": fp, "fn": fn},
        "predicted_positive": int(pred.sum()),
    }


def select_threshold_youden(y_true: np.ndarray, y_prob: np.ndarray) -> dict:
    """Choose a classification threshold that maximises Youden's J on development data."""
    y_true = np.asarray(y_true).astype(int)
    y_prob = np.asarray(y_prob, dtype=float)
    if len(y_true) == 0 or len(np.unique(y_true)) < 2:
        return {"value": 0.5, "criterion": "youden_j", "note": "validation split had a single class; default 0.5 used"}
    fpr, tpr, thr = roc_curve(y_true, y_prob)
    valid = np.isfinite(thr) & (thr > 0) & (thr < 1)
    if not valid.any():
        return {"value": 0.5, "criterion": "youden_j", "note": "no interior threshold available; default 0.5 used"}
    j = (tpr - fpr)[valid]
    thr_v = thr[valid]
    idx = int(np.argmax(j))
    return {
        "value": round(float(thr_v[idx]), 4),
        "criterion": "youden_j",
        "youden_j": round(float(j[idx]), 4),
        "sensitivity": round(float(tpr[valid][idx]), 4),
        "specificity": round(float(1 - fpr[valid][idx]), 4),
    }


def bootstrap_ci(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
) -> dict:
    """Exam-level percentile bootstrap confidence intervals for one label."""
    values: dict[str, list[float]] = {
        k: [] for k in ("auroc", "auprc", "brier", "balanced_accuracy", "sensitivity", "specificity", "f1")
    }
    n = len(y_true)
    if n == 0 or n_boot <= 0:
        return {"n_boot": n_boot, "n_valid": 0, "level": level, "seed": seed, "ci": {k: None for k in values}}
    rng = np.random.default_rng(seed)
    for _ in range(n_boot):
        idx = rng.integers(0, n, n)
        yt, yp = y_true[idx], y_prob[idx]
        if len(np.unique(yt)) < 2:
            continue
        values["auroc"].append(float(roc_auc_score(yt, yp)))
        values["auprc"].append(float(average_precision_score(yt, yp)))
        values["brier"].append(float(brier_score_loss(yt, yp, pos_label=1)))
        cm = classification_at_threshold(yt, yp, threshold)
        for k in ("balanced_accuracy", "sensitivity", "specificity", "f1"):
            if cm[k] is not None:
                values[k].append(float(cm[k]))
    alpha = (1.0 - level) / 2.0
    ci: dict[str, list[float] | None] = {}
    for k, vals in values.items():
        if len(vals) >= max(10, n_boot // 5):
            ci[k] = [round(float(np.percentile(vals, 100 * alpha)), 4), round(float(np.percentile(vals, 100 * (1 - alpha))), 4)]
        else:
            ci[k] = None
    return {
        "n_boot": int(n_boot),
        "n_valid": int(len(values["auroc"])),
        "level": level,
        "seed": int(seed),
        "ci": ci,
    }


def evaluate_label(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    tuned_threshold: float,
    default_threshold: float = 0.5,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
    tuned_on: str = "val",
    include_curves: bool = True,
) -> dict:
    y_true = np.asarray(y_true).astype(int)
    y_prob = np.asarray(y_prob, dtype=float)
    n = int(len(y_true))
    pos = int(y_true.sum())
    neg = n - pos
    auroc = safe_auroc(y_true, y_prob)
    auprc = safe_auprc(y_true, y_prob)
    brier = float(brier_score_loss(y_true, y_prob, pos_label=1)) if n else None
    calib = calibration_bins(y_true, y_prob)
    slope, intercept = calibration_slope_intercept(y_true, y_prob)
    op_tuned = classification_at_threshold(y_true, y_prob, tuned_threshold)
    op_default = classification_at_threshold(y_true, y_prob, default_threshold)
    boot = bootstrap_ci(y_true, y_prob, tuned_threshold, n_boot=n_boot, seed=seed, level=level)
    op_tuned["selected_on"] = tuned_on
    op_tuned["ci"] = {
        "balanced_accuracy": boot["ci"]["balanced_accuracy"],
        "sensitivity": boot["ci"]["sensitivity"],
        "specificity": boot["ci"]["specificity"],
        "f1": boot["ci"]["f1"],
    }
    out: dict[str, Any] = {
        "n": n,
        "positives": pos,
        "negatives": neg,
        "prevalence": _num(pos / n) if n else None,
        "auroc": _num(auroc),
        "auroc_ci": boot["ci"]["auroc"],
        "auprc": _num(auprc),
        "auprc_ci": boot["ci"]["auprc"],
        "brier": _num(brier),
        "brier_ci": boot["ci"]["brier"],
        "ece": calib["ece"],
        "mce": calib["mce"],
        "calibration_slope": slope,
        "calibration_intercept": intercept,
        "mean_predicted": _num(float(y_prob.mean())) if n else None,
        "thresholds": {"tuned": round(float(tuned_threshold), 4), "default": round(float(default_threshold), 4)},
        "operating_points": {"tuned": op_tuned, "default": op_default},
        "calibration": calib,
        "bootstrap": boot,
        "curve_warnings": [],
    }
    if include_curves:
        if auroc is not None:
            fpr, tpr, thr = roc_curve(y_true, y_prob)
            fpr_d, tpr_d = _downsample(fpr, tpr)
            roc = {"fpr": fpr_d, "tpr": tpr_d, "auroc": _num(auroc)}
            precision, recall, _ = precision_recall_curve(y_true, y_prob)
            # precision_recall_curve returns recall descending; order by recall ascending for plotting
            order = np.argsort(recall)
            rec_d, prec_d = _downsample(recall[order], precision[order])
            pr = {"recall": rec_d, "precision": prec_d, "auprc": _num(auprc)}
        else:
            roc = {"fpr": [], "tpr": [], "auroc": None}
            pr = {"recall": [], "precision": [], "auprc": None}
            out["curve_warnings"].append("ROC/PR curves are undefined when the evaluation split has a single class.")
        out["roc"] = roc
        out["pr"] = pr
    if n == 0:
        out["curve_warnings"].append("No labeled exams were available for this label.")
    elif pos == 0 or neg == 0:
        out["curve_warnings"].append("Only one class is present; AUROC/AUPRC are undefined and bootstrap CIs are unavailable.")
    if n < 30:
        out["curve_warnings"].append(f"Small evaluation sample (n={n}); confidence intervals are wide and unstable.")
    return out


def _mean_available(values: list[float | None]) -> float | None:
    vals = [float(v) for v in values if v is not None]
    return _num(sum(vals) / len(vals)) if vals else None


def macro_average(per_label: dict[str, dict]) -> dict:
    entries = list(per_label.values())
    return {
        "auroc": _mean_available([e.get("auroc") for e in entries]),
        "auprc": _mean_available([e.get("auprc") for e in entries]),
        "brier": _mean_available([e.get("brier") for e in entries]),
        "ece": _mean_available([e.get("ece") for e in entries]),
        "accuracy": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("accuracy") for e in entries]),
        "balanced_accuracy": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("balanced_accuracy") for e in entries]),
        "sensitivity": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("sensitivity") for e in entries]),
        "specificity": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("specificity") for e in entries]),
        "precision": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("precision") for e in entries]),
        "f1": _mean_available([(e.get("operating_points") or {}).get("tuned", {}).get("f1") for e in entries]),
    }


def evaluate_matrix(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    labels: list[str],
    thresholds: list[float] | dict[str, float],
    default_threshold: float = 0.5,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
    tuned_on: str = "val",
    n_exams: int | None = None,
    include_curves: bool = True,
    unit: str = "examination",
) -> dict:
    """Evaluate predictions of shape (N, L) against binary labels of shape (N, L).

    ``unit`` names the evaluation unit recorded in the bootstrap metadata
    (``examination`` for the knee MRI task, ``study`` for radiograph studies).
    """
    y_true = np.asarray(y_true).astype(int)
    y_prob = np.asarray(y_prob, dtype=float)
    if y_true.ndim == 1:
        y_true = y_true.reshape(-1, 1)
        y_prob = y_prob.reshape(-1, 1)
    if isinstance(thresholds, dict):
        thr_list = [float(thresholds.get(lab, 0.5)) for lab in labels]
    else:
        thr_list = [float(t) for t in thresholds]
    per_label: dict[str, dict] = {}
    warnings: list[str] = []
    for i, label in enumerate(labels):
        entry = evaluate_label(
            y_true[:, i],
            y_prob[:, i],
            tuned_threshold=thr_list[i],
            default_threshold=default_threshold,
            n_boot=n_boot,
            seed=seed + i * 17,
            level=level,
            tuned_on=tuned_on,
            include_curves=include_curves,
        )
        per_label[label] = entry
        for w in entry.get("curve_warnings", []):
            warnings.append(f"{label}: {w}")
    return {
        "labels": list(labels),
        "n_exams": int(n_exams if n_exams is not None else y_true.shape[0]),
        "per_label": per_label,
        "macro": macro_average(per_label),
        "thresholds": {
            label: {
                "tuned": round(thr_list[i], 4),
                "default": round(float(default_threshold), 4),
                "selected_on": tuned_on,
                "criterion": "youden_j",
            }
            for i, label in enumerate(labels)
        },
        "bootstrap": {"n_boot": int(n_boot), "level": level, "seed": int(seed), "unit": unit, "method": "percentile"},
        "warnings": warnings,
    }


def paired_bootstrap_auroc_diff(
    y_true: np.ndarray,
    prob_a: np.ndarray,
    prob_b: np.ndarray,
    n_boot: int = 400,
    seed: int = 42,
    level: float = 0.95,
) -> dict | None:
    """Paired exam-level bootstrap comparison of AUROC between two models on the same exams.

    Returns the observed difference (A - B), its percentile CI, and an
    approximate two-sided bootstrap p-value. Suitable for exploratory
    comparison; with small evaluation sets the interval will be wide.
    """
    y_true = np.asarray(y_true).astype(int)
    prob_a = np.asarray(prob_a, dtype=float)
    prob_b = np.asarray(prob_b, dtype=float)
    a = safe_auroc(y_true, prob_a)
    b = safe_auroc(y_true, prob_b)
    if a is None or b is None:
        return None
    n = len(y_true)
    rng = np.random.default_rng(seed)
    diffs: list[float] = []
    for _ in range(n_boot):
        idx = rng.integers(0, n, n)
        yt = y_true[idx]
        if len(np.unique(yt)) < 2:
            continue
        diffs.append(float(roc_auc_score(yt, prob_a[idx]) - roc_auc_score(yt, prob_b[idx])))
    if len(diffs) < max(10, n_boot // 5):
        return {"auroc_a": _num(a), "auroc_b": _num(b), "diff": _num(a - b), "ci": None, "p_value": None, "n_boot_valid": len(diffs)}
    arr = np.asarray(diffs)
    alpha = (1.0 - level) / 2.0
    lo, hi = float(np.percentile(arr, 100 * alpha)), float(np.percentile(arr, 100 * (1 - alpha)))
    p_two = 2.0 * min(float((arr <= 0).mean()), float((arr >= 0).mean()))
    p_two = min(1.0, max(0.0, p_two))
    return {
        "auroc_a": _num(a),
        "auroc_b": _num(b),
        "diff": _num(a - b),
        "ci": [round(lo, 4), round(hi, 4)],
        "level": level,
        "p_value": round(p_two, 4),
        "n_boot": int(n_boot),
        "n_boot_valid": int(len(diffs)),
        "seed": int(seed),
        "note": "Paired exam-level bootstrap (A - B), approximate two-sided p-value; exploratory only, no multiplicity correction.",
    }
