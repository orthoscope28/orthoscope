"""Bounded training and evaluation path for the multi-view radiograph study task.

Task: ``xray_study_binary`` (one study-level ``abnormal`` probability per study,
computed from one or more independent radiograph views). This path is separate
from the knee MRI runner: it refuses other tasks, refuses MRI models/datasets
by the compatibility rules, produces a checkpoint, predictions, metrics and a
run record, and does not write model cards, PDF exports or Grad-CAM maps
(those remain MRI-only and are reported as unsupported for this task).

Usage from code::

    from research.training.xray import train_xray_study
    result = train_xray_study(config_path="configs/runs/xray_smoke.yaml", out_dir="...")
"""
from __future__ import annotations

import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from torch.utils.data import DataLoader

from research.config import (
    config_hash,
    load_dataset_config,
    load_run_config,
    normalize_run_config,
    save_yaml,
)
from research.data.mrnet import DatasetError, collate_exams
from research.data.mura import load_mura_index
from research.data.xray import XRAY_TASK_ID, XrayStudyDataset, describe_xray_preprocessing
from research.evaluation.metrics import evaluate_matrix, safe_auroc
from research.models import build_model, count_parameters, describe_model
from research.tasks import check_model_dataset_compatibility
from research.task_specs import validate_architecture_task
from research.training.checkpoint import load_checkpoint, save_checkpoint
from research.training.inference import predict
from research.utils import set_seed, utc_now, write_json

XRAY_SPEC_VERSION = "1.0.0"


def masked_bce_with_logits(
    logits: torch.Tensor,
    labels: torch.Tensor,
    label_available: torch.Tensor,
    pos_weight: torch.Tensor | None = None,
) -> torch.Tensor:
    """Binary cross-entropy with logits, masked over missing labels.

    A study whose label is unavailable contributes nothing to the loss (its
    ``label_available`` entry is false). With no available labels the loss is 0.
    """
    per = F.binary_cross_entropy_with_logits(logits, labels, pos_weight=pos_weight, reduction="none")
    m = label_available.unsqueeze(1).to(per.dtype)
    return (per * m).sum() / (m.sum() * per.shape[1]).clamp(min=1.0)


def make_xray_loader(dataset: XrayStudyDataset, batch_size: int = 8, shuffle: bool = False, seed: int = 42) -> DataLoader:
    g = torch.Generator().manual_seed(int(seed))
    return DataLoader(
        dataset,
        batch_size=int(batch_size),
        shuffle=bool(shuffle),
        collate_fn=collate_exams,
        generator=g if shuffle else None,
    )


@torch.no_grad()
def _eval_loss(model: torch.nn.Module, loader, device: torch.device) -> float:
    model.eval()
    total, count = 0.0, 0
    for batch in loader:
        logits = model(batch["slices"].to(device), batch["plane_mask"].to(device), batch["slice_mask"].to(device))
        per = F.binary_cross_entropy_with_logits(logits, batch["labels"].to(device), reduction="none")
        m = batch["label_available"].to(device).unsqueeze(1).float()
        total += float((per * m).sum().item())
        count += int(m.sum().item()) * per.shape[1]
    return total / max(count, 1)


def train_xray_study(
    cfg: dict | None = None,
    *,
    config_path: str | Path | None = None,
    device: str | None = None,
    verbose: bool = False,
    out_dir: str | Path | None = None,
) -> dict:
    """Train, evaluate and checkpoint the multi-view radiograph study classifier.

    The configuration must declare task ``xray_study_binary`` and architecture
    ``xray_multiview_cnn``; anything else raises a clear error. When ``out_dir``
    is given, artifacts are written there: ``best.pt`` (checkpoint), ``config.yaml``,
    ``history.json``, ``metrics_<split>.json``, ``predictions_<split>.npz`` and ``run.json``.
    """
    if cfg is None:
        if config_path is None:
            raise ValueError("train_xray_study needs a config dict or a config_path")
        cfg = load_run_config(config_path)
    cfg = normalize_run_config(cfg)
    task = cfg.get("task") or {}
    arch = (cfg.get("model") or {}).get("architecture")
    if task.get("id") != XRAY_TASK_ID:
        raise ValueError(
            f"Unsupported task '{task.get('id')}' for train_xray_study. This runner only trains '{XRAY_TASK_ID}'."
        )
    validate_architecture_task(arch, task.get("id"))
    labels = list(task.get("labels") or [])
    if labels != ["abnormal"]:
        raise ValueError(f"Task '{XRAY_TASK_ID}' expects the single label ['abnormal']; got {labels}.")

    seed = int(cfg["run"]["seed"])
    set_seed(seed)
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    dev = torch.device(device)
    started = utc_now()
    t_start = time.perf_counter()

    ds_cfg = load_dataset_config(cfg["dataset"]["config"])
    ok, reason, compat = check_model_dataset_compatibility(arch, ds_cfg)
    if not ok:
        raise DatasetError(reason or "Incompatible model and dataset.")
    index = load_mura_index(ds_cfg, full_integrity=False)
    for required in ("train", "val"):
        if required not in index.splits or not index.splits[required] or not index.labels_available.get(required):
            raise DatasetError(f"A labeled '{required}' split is required for the {XRAY_TASK_ID} training path.")

    m_cfg = cfg["model"]
    input_size = int(m_cfg["input_size"])
    pp = dict(cfg["preprocessing"])
    pp["input_size"] = input_size
    if not pp.get("max_views"):
        pp["max_views"] = None
    eval_splits = [s for s in cfg["dataset"]["eval_splits"] if s in index.splits and index.labels_available.get(s)]
    if "val" not in eval_splits:
        eval_splits.insert(0, "val")
    primary = "val"
    batch_size = int(cfg["training"]["batch_size"])

    train_ds = XrayStudyDataset(index, "train", input_size, pp, training=True, seed=seed)
    eval_ds = {s: XrayStudyDataset(index, s, input_size, pp, training=False, seed=seed) for s in eval_splits}
    loaders = {s: make_xray_loader(eval_ds[s], batch_size=max(batch_size, 8), shuffle=False, seed=seed) for s in eval_splits}
    train_loader = make_xray_loader(train_ds, batch_size=batch_size, shuffle=True, seed=seed)

    model = build_model(cfg).to(dev)
    params = count_parameters(model)
    info = describe_model(model, cfg, params)
    tr = cfg["training"]
    epochs = int(tr["epochs"])
    lr = float(tr["lr"])
    wd = float(tr["weight_decay"])
    opt_name = str(tr.get("optimizer", "adamw")).lower()
    if opt_name == "adam":
        optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=wd)
    elif opt_name == "sgd":
        optimizer = torch.optim.SGD(model.parameters(), lr=lr, momentum=float(tr.get("momentum", 0.9)), weight_decay=wd)
    else:
        optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=wd)
    sch_cfg = tr.get("scheduler") or {}
    sch_name = str(sch_cfg.get("name", "cosine")).lower()
    if sch_name == "cosine":
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1), eta_min=float(sch_cfg.get("eta_min", 1e-5)))
    elif sch_name in ("none", "constant", None):
        scheduler = None
    else:
        scheduler = None

    best_loss = float("inf")
    best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    best_epoch = 0
    history: list[dict] = []
    for epoch in range(1, epochs + 1):
        t_ep = time.perf_counter()
        train_ds.set_epoch(epoch)
        model.train()
        running, seen = 0.0, 0
        for batch in train_loader:
            optimizer.zero_grad(set_to_none=True)
            logits = model(batch["slices"].to(dev), batch["plane_mask"].to(dev), batch["slice_mask"].to(dev))
            loss = masked_bce_with_logits(logits, batch["labels"].to(dev), batch["label_available"].to(dev))
            loss.backward()
            optimizer.step()
            bs = int(logits.shape[0])
            running += float(loss.item()) * bs
            seen += bs
        train_loss = running / max(seen, 1)
        val_loss = _eval_loss(model, loaders["val"], dev)
        val_preds = predict(model, loaders["val"], dev)
        val_auroc = safe_auroc(val_preds["labels"][:, 0], val_preds["probs"][:, 0]) if len(val_preds["exam_ids"]) else None
        improved = val_loss < best_loss
        if improved:
            best_loss = val_loss
            best_epoch = epoch
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        if scheduler is not None:
            scheduler.step()
        entry = {
            "epoch": epoch,
            "train_loss": round(train_loss, 5),
            "val_loss": round(val_loss, 5),
            "val_auroc": None if val_auroc is None else round(float(val_auroc), 4),
            "lr": round(float(optimizer.param_groups[0]["lr"]), 6),
            "seconds": round(time.perf_counter() - t_ep, 2),
            "improved": bool(improved),
        }
        history.append(entry)
        if verbose:
            print(f"[xray] epoch {epoch:02d}/{epochs} train_loss={train_loss:.4f} val_loss={val_loss:.4f} val_auroc={entry['val_auroc']} {'*' if improved else ''}")
    model.load_state_dict(best_state)
    model.to(dev)
    model.eval()

    bs_cfg = cfg["eval"]["bootstrap"]
    n_boot = int(bs_cfg.get("n", 200))
    boot_seed = int(bs_cfg.get("seed", 42))
    level = float(bs_cfg.get("level", 0.95))
    default_thr = float(cfg["eval"].get("threshold", 0.5))
    thresholds = [default_thr]
    metrics_by_split: dict[str, dict] = {}
    preds_by_split: dict[str, dict] = {}
    for split in eval_splits:
        pr = predict(model, loaders[split], dev)
        preds_by_split[split] = pr
        m = evaluate_matrix(
            pr["labels"],
            pr["probs"],
            labels,
            thresholds,
            default_threshold=default_thr,
            n_boot=n_boot,
            seed=boot_seed,
            level=level,
            tuned_on="val",
            n_exams=len(pr["exam_ids"]),
            include_curves=False,
            unit="study",
        )
        m["split"] = split
        metrics_by_split[split] = m

    primary_metrics = metrics_by_split[primary]
    per_label_auroc = {lab: primary_metrics["per_label"][lab].get("auroc") for lab in labels}
    summary = {
        "primary_split": primary,
        "primary_split_note": (
            "Study-level prediction on the validation split (the tuning split). No hidden test split exists in the "
            "MURA adapter yet, so this is a tuning-set estimate. On the synthetic fixture it validates the software only."
        ),
        "macro": primary_metrics["macro"],
        "per_label_auroc": per_label_auroc,
        "per_label_auroc_ci": {lab: primary_metrics["per_label"][lab].get("auroc_ci") for lab in labels},
        "thresholds": {lab: default_thr for lab in labels},
        "n_eval_exams": int(len(preds_by_split[primary]["exam_ids"])),
        "synthetic": bool(index.synthetic),
        "labels": labels,
        "target_level": "study",
        "task": XRAY_TASK_ID,
    }
    runtime = {
        "device": str(device),
        "train_duration_s": round(time.perf_counter() - t_start, 2),
        "params": int(params),
        "python": ".".join(map(str, __import__("sys").version_info[:3])),
        "torch": torch.__version__,
    }
    result = {
        "task": dict(task),
        "model": info,
        "dataset": {
            "id": index.id,
            "name": index.name,
            "version": index.version,
            "synthetic": bool(index.synthetic),
            "layout": index.layout,
            "splits": {s: len(index.splits.get(s, [])) for s in index.splits},
            "disjointness": (index.provenance or {}).get("disjointness"),
        },
        "preprocessing": describe_xray_preprocessing(pp, input_size),
        "training": {"epochs": epochs, "best_epoch": best_epoch, "batch_size": batch_size, "seed": seed, "optimizer": opt_name, "lr": lr},
        "metrics": metrics_by_split,
        "summary": summary,
        "history": history,
        "limitations": [
            "Results on the synthetic radiograph fixture validate the software pipeline only; they are not evidence about real radiographs or clinical performance.",
            "A study-level abnormal flag is a general label. It is not a fracture site and it is not a verified finding on every image of the study.",
            "Only the validation split is evaluated; no hidden test split or external validation exists for this task.",
            "No explanation map, model card or PDF/CSV report is implemented for the xray_study_binary task yet.",
        ],
        "config_hash": config_hash(cfg),
        "started_at": started,
        "completed_at": utc_now(),
        "runtime": runtime,
        "schema": {"task_spec_version": task.get("spec_version", XRAY_SPEC_VERSION), "checkpoint_format": 1},
    }
    if out_dir is not None:
        out = Path(out_dir)
        out.mkdir(parents=True, exist_ok=True)
        ckpt_path = save_checkpoint(out / "best.pt", model, cfg, meta={"task": XRAY_TASK_ID, "spec_version": task.get("spec_version"), "out_dir": str(out)})
        save_yaml(out / "config.yaml", cfg)
        write_json(out / "history.json", history)
        write_json(out / "training_history.json", history)
        for split, m in metrics_by_split.items():
            write_json(out / f"metrics_{split}.json", m)
        for split, pr in preds_by_split.items():
            np.savez_compressed(
                out / f"predictions_{split}.npz",
                exam_ids=np.asarray(pr["exam_ids"], dtype="U128"),
                probs=pr["probs"].astype(np.float32),
                labels=pr["labels"].astype(np.int8),
                label_available=pr["label_available"],
            )
        record = {k: v for k, v in result.items() if k not in ("config", "history")}
        record["history"] = history
        record["checkpoint"] = ckpt_path.name
        record["config"] = cfg
        write_json(out / "run.json", record)
        result["checkpoint"] = str(ckpt_path)
    return result


def evaluate_xray_checkpoint(
    checkpoint_path: str | Path,
    *,
    split: str = "val",
    device: str = "cpu",
) -> dict:
    """Reload a saved xray_study_binary checkpoint and predict a split.

    Returns ``{"cfg", "bundle", "exam_ids", "probs", "labels", "label_available"}``.
    Refuses checkpoints from other tasks.
    """
    model, cfg, bundle = load_checkpoint(checkpoint_path, device=device)
    task = cfg.get("task") or {}
    if task.get("id") != XRAY_TASK_ID:
        raise ValueError(f"Checkpoint task '{task.get('id')}' is not '{XRAY_TASK_ID}'.")
    ds_cfg = load_dataset_config(cfg["dataset"]["config"])
    index = load_mura_index(ds_cfg, full_integrity=False)
    input_size = int(cfg["model"]["input_size"])
    pp = dict(cfg["preprocessing"])
    pp["input_size"] = input_size
    ds = XrayStudyDataset(index, split, input_size, pp, training=False, seed=int(cfg["run"]["seed"]))
    loader = make_xray_loader(ds, batch_size=int(cfg["training"]["batch_size"]), shuffle=False, seed=int(cfg["run"]["seed"]))
    pr = predict(model, loader, device)
    return {"cfg": cfg, "bundle": bundle, "model": model, **pr}
