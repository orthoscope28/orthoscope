"""Research figures (PNG + SVG) generated from measured results only."""
from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

from research.config import LABEL_DISPLAY  # noqa: E402
from research.utils import write_json  # noqa: E402

COLORS = {"abnormal": "#2563eb", "acl": "#0d9488", "meniscus": "#d97706"}
FALLBACK_COLORS = ["#7c3aed", "#db2777", "#65a30d", "#0284c7"]

plt.rcParams.update(
    {
        "font.size": 9,
        "axes.titlesize": 10,
        "axes.labelsize": 9,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.alpha": 0.25,
        "grid.linewidth": 0.6,
        "legend.fontsize": 8,
        "figure.dpi": 110,
        "svg.fonttype": "none",
    }
)


def _color(label: str, i: int = 0) -> str:
    return COLORS.get(label, FALLBACK_COLORS[i % len(FALLBACK_COLORS)])


def _display(label: str) -> str:
    return LABEL_DISPLAY.get(label, label.replace("_", " ").title())


def _save(fig, fig_dir: Path, fig_id: str, meta: dict) -> dict:
    fig_dir.mkdir(parents=True, exist_ok=True)
    png = fig_dir / f"{fig_id}.png"
    svg = fig_dir / f"{fig_id}.svg"
    fig.savefig(png, dpi=200, bbox_inches="tight", facecolor="white")
    fig.savefig(svg, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return {**meta, "id": fig_id, "png": png.name, "svg": svg.name}


def plot_roc(metrics: dict, split: str, fig_dir: Path) -> dict:
    fig, ax = plt.subplots(figsize=(4.6, 4.0))
    for i, (label, m) in enumerate(metrics["per_label"].items()):
        roc = m.get("roc") or {}
        if roc.get("fpr"):
            auc = m.get("auroc")
            ax.plot(roc["fpr"], roc["tpr"], color=_color(label, i), lw=1.8, label=f"{_display(label)} (AUROC {auc:.3f})")
    ax.plot([0, 1], [0, 1], ls="--", color="#94a3b8", lw=1)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.01)
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title(f"ROC curves — {split} split")
    ax.legend(loc="lower right", frameon=False)
    return _save(fig, fig_dir, f"roc_{split}", {"title": f"ROC curves ({split})", "description": "Examination-level ROC curves per label; AUROC in legend.", "split": split})


def plot_pr(metrics: dict, split: str, fig_dir: Path) -> dict:
    fig, ax = plt.subplots(figsize=(4.6, 4.0))
    for i, (label, m) in enumerate(metrics["per_label"].items()):
        pr = m.get("pr") or {}
        if pr.get("recall"):
            ax.plot(pr["recall"], pr["precision"], color=_color(label, i), lw=1.8, label=f"{_display(label)} (AUPRC {m.get('auprc'):.3f})")
            prev = m.get("prevalence")
            if prev is not None:
                ax.axhline(prev, color=_color(label, i), ls=":", lw=0.8, alpha=0.5)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.01)
    ax.set_xlabel("Recall (sensitivity)")
    ax.set_ylabel("Precision")
    ax.set_title(f"Precision–recall curves — {split} split")
    ax.legend(loc="lower left", frameon=False)
    return _save(fig, fig_dir, f"pr_{split}", {"title": f"Precision-recall curves ({split})", "description": "Precision-recall curves per label; dotted lines show label prevalence (no-skill baseline).", "split": split})


def plot_calibration(metrics: dict, split: str, fig_dir: Path) -> dict:
    fig, ax = plt.subplots(figsize=(4.6, 4.0))
    for i, (label, m) in enumerate(metrics["per_label"].items()):
        bins = [b for b in (m.get("calibration") or {}).get("bins", []) if b["count"] > 0]
        if bins:
            xs = [b["mean_predicted"] for b in bins]
            ys = [b["observed_frequency"] for b in bins]
            ax.plot(xs, ys, marker="o", ms=4, lw=1.6, color=_color(label, i), label=f"{_display(label)} (ECE {m.get('ece'):.3f})")
    ax.plot([0, 1], [0, 1], ls="--", color="#94a3b8", lw=1)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.01)
    ax.set_xlabel("Mean predicted probability")
    ax.set_ylabel("Observed frequency")
    ax.set_title(f"Calibration plots — {split} split")
    ax.legend(loc="upper left", frameon=False)
    return _save(fig, fig_dir, f"calibration_{split}", {"title": f"Calibration plots ({split})", "description": "Reliability diagrams (10 equal-width bins) with expected calibration error (ECE).", "split": split})


def plot_confusion(metrics: dict, split: str, fig_dir: Path) -> dict:
    labels = list(metrics["per_label"].keys())
    fig, axes = plt.subplots(1, len(labels), figsize=(3.1 * len(labels), 3.0))
    if len(labels) == 1:
        axes = [axes]
    for ax, label in zip(axes, labels):
        m = metrics["per_label"][label]
        cm = m["operating_points"]["tuned"]["confusion"]
        mat = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]], dtype=float)
        ax.imshow(mat, cmap="Blues", vmin=0, vmax=max(mat.max(), 1))
        ax.grid(False)
        for (r, c), val in np.ndenumerate(mat):
            ax.text(c, r, f"{int(val)}", ha="center", va="center", color="white" if val > mat.max() * 0.6 else "#0f172a", fontsize=11, fontweight="bold")
        ax.set_xticks([0, 1], ["Pred neg", "Pred pos"])
        ax.set_yticks([0, 1], ["True neg", "True pos"])
        thr = m["operating_points"]["tuned"]["threshold"]
        ax.set_title(f"{_display(label)}\nthreshold {thr:.2f}")
    fig.suptitle(f"Confusion matrices at validation-tuned thresholds — {split} split", fontsize=10)
    fig.tight_layout()
    return _save(fig, fig_dir, f"confusion_{split}", {"title": f"Confusion matrices ({split})", "description": "Confusion matrices per label at thresholds selected on the validation split (Youden's J).", "split": split})


def plot_loss(history: list[dict], fig_dir: Path) -> dict:
    epochs = [h["epoch"] for h in history]
    fig, axes = plt.subplots(1, 2, figsize=(8.6, 3.4))
    ax = axes[0]
    ax.plot(epochs, [h["train_loss"] for h in history], marker="o", ms=3, lw=1.6, color="#2563eb", label="Train loss")
    ax.plot(epochs, [h["val_loss"] for h in history], marker="o", ms=3, lw=1.6, color="#d97706", label="Validation loss")
    best = min(history, key=lambda h: h["val_loss"]) if history else None
    if best:
        ax.axvline(best["epoch"], ls=":", color="#64748b", lw=1)
    ax.set_xlabel("Epoch")
    ax.set_ylabel("BCE loss")
    ax.set_title("Training and validation loss")
    ax.legend(frameon=False)
    ax = axes[1]
    for i, label in enumerate([k for k in history[0].get("val_auroc", {}).keys()] if history else []):
        vals = [h.get("val_auroc", {}).get(label) for h in history]
        xs = [e for e, v in zip(epochs, vals) if v is not None]
        ys = [v for v in vals if v is not None]
        if xs:
            ax.plot(xs, ys, marker="o", ms=3, lw=1.6, color=_color(label, i), label=_display(label))
    ax.set_xlabel("Epoch")
    ax.set_ylabel("Validation AUROC")
    ax.set_ylim(0, 1.02)
    ax.set_title("Validation AUROC per label")
    if len(ax.get_lines()):
        ax.legend(frameon=False)
    fig.tight_layout()
    return _save(fig, fig_dir, "loss_curves", {"title": "Training curves", "description": "Training/validation loss and per-label validation AUROC per epoch; dotted line marks the best epoch.", "split": None})


def plot_class_distribution(dataset_summary: dict, fig_dir: Path) -> dict | None:
    splits = {s: info for s, info in dataset_summary.get("splits", {}).items() if info.get("n_labeled")}
    if not splits:
        return None
    labels = dataset_summary.get("labels", [])
    x = np.arange(len(splits))
    width = 0.8 / max(len(labels), 1)
    fig, ax = plt.subplots(figsize=(6.4, 3.4))
    for i, label in enumerate(labels):
        pos = [info["label_counts"][label]["positive"] for info in splits.values()]
        neg = [info["label_counts"][label]["negative"] for info in splits.values()]
        xs = x - 0.4 + width * (i + 0.5)
        ax.bar(xs, pos, width=width * 0.92, color=_color(label, i), label=f"{_display(label)} positive")
        ax.bar(xs, neg, width=width * 0.92, bottom=pos, color=_color(label, i), alpha=0.22, hatch="//", edgecolor=_color(label, i), linewidth=0.4)
    ax.set_xticks(x, [f"{s} (n={info['n_labeled']})" for s, info in splits.items()])
    ax.set_ylabel("Examinations")
    title_kind = "synthetic fixture" if dataset_summary.get("synthetic") else dataset_summary.get("name", "dataset")
    ax.set_title(f"Label distribution by split — {title_kind}")
    ax.legend(frameon=False, fontsize=7, ncol=3, loc="upper center", bbox_to_anchor=(0.5, -0.14))
    fig.tight_layout()
    return _save(fig, fig_dir, "class_distribution", {"title": "Dataset label distribution", "description": "Positive (solid) and negative (hatched) examinations per label and split.", "split": None})


def plot_robustness(robustness: dict, fig_dir: Path) -> dict | None:
    """Grouped bar chart of macro AUROC (and per-label AUROC) under each test condition."""
    conditions = [c for c in robustness.get("conditions", []) if c.get("metrics")]
    if not conditions:
        return None
    labels = conditions[0]["metrics"]["labels"]
    x = np.arange(len(labels))
    width = 0.8 / max(len(conditions), 1)
    fig, ax = plt.subplots(figsize=(6.6, 3.4))
    palette = ["#2563eb", "#0d9488", "#d97706", "#7c3aed", "#db2777"]
    for i, cond in enumerate(conditions):
        vals = [cond["metrics"]["per_label"][lab].get("auroc") or 0.0 for lab in labels]
        ax.bar(x - 0.4 + width * (i + 0.5), vals, width=width * 0.92, color=palette[i % len(palette)], label=cond["label"])
    ax.set_xticks(x, [_display(l) for l in labels])
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("AUROC")
    ax.set_title("Evaluation-time robustness checks (held-out split)")
    ax.legend(frameon=False, fontsize=7, ncol=2)
    fig.tight_layout()
    return _save(fig, fig_dir, "robustness", {"title": "Robustness checks", "description": "Per-label AUROC on the clean evaluation split and under test-time corruptions (noise, slice dropout, dropped plane).", "split": None})


def plot_explanation(original: np.ndarray, heatmap: np.ndarray, overlay: np.ndarray, title: str, png_path: Path, svg_path: Path | None = None) -> None:
    """Three-panel figure: original slice, Grad-CAM heatmap, overlay."""
    fig, axes = plt.subplots(1, 3, figsize=(9.0, 3.2))
    axes[0].imshow(original, cmap="gray", vmin=0, vmax=1)
    axes[0].set_title("Input slice (preprocessed)")
    axes[1].imshow(original, cmap="gray", vmin=0, vmax=1)
    hm = axes[1].imshow(heatmap, cmap="jet", vmin=0, vmax=1, alpha=0.65)
    axes[1].set_title("Grad-CAM map")
    axes[2].imshow(overlay)
    axes[2].set_title("Overlay (alpha 0.45)")
    for ax in axes:
        ax.set_xticks([])
        ax.set_yticks([])
        ax.grid(False)
    fig.suptitle(title, fontsize=9.5)
    fig.colorbar(hm, ax=axes[1], fraction=0.046, pad=0.03)
    fig.tight_layout()
    png_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(png_path, dpi=170, bbox_inches="tight", facecolor="white")
    if svg_path is not None:
        fig.savefig(svg_path, bbox_inches="tight", facecolor="white")
    plt.close(fig)


def heatmap_overlay(original: np.ndarray, heatmap: np.ndarray, alpha: float = 0.45) -> np.ndarray:
    """Blend a [0,1] original slice with a jet-colormapped [0,1] heatmap; returns RGB float array."""
    cmap = plt.get_cmap("jet")
    rgb = cmap(np.clip(heatmap, 0, 1))[..., :3]
    g = np.clip(original, 0, 1)[..., None]
    return np.clip((1 - alpha) * g + alpha * rgb, 0, 1)


def make_evaluation_figures(metrics_by_split: dict[str, dict], history: list[dict], fig_dir: Path, dataset_summary: dict | None = None) -> list[dict]:
    fig_dir.mkdir(parents=True, exist_ok=True)
    figs: list[dict] = []
    for split, metrics in metrics_by_split.items():
        figs.append(plot_roc(metrics, split, fig_dir))
        figs.append(plot_pr(metrics, split, fig_dir))
        figs.append(plot_calibration(metrics, split, fig_dir))
        figs.append(plot_confusion(metrics, split, fig_dir))
    if history:
        figs.append(plot_loss(history, fig_dir))
    if dataset_summary:
        cd = plot_class_distribution(dataset_summary, fig_dir)
        if cd:
            figs.append(cd)
    write_json(fig_dir / "index.json", figs)
    return figs
