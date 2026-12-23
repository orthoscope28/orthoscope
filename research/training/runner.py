"""End-to-end training, evaluation, explainability, model-card and export runner."""
from __future__ import annotations

import copy
import csv
import os
import platform
import sys
import time
import traceback
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from research.config import (
    ARCHITECTURES,
    CONFIGS_DIR,
    EXPERIMENTS_DIR,
    LABELS,
    load_dataset_config,
    load_run_config,
    load_yaml,
    normalize_run_config,
    config_hash,
)
from research.data.mrnet import (
    DatasetError,
    MRNetExamDataset,
    load_dataset_index,
    make_loader,
    summarize_index,
    collate_exams,
)
from research.evaluation.figures import make_evaluation_figures, plot_robustness
from research.evaluation.metrics import evaluate_matrix, safe_auroc, select_threshold_youden
from research.explainability.gradcam import run_explainability
from research.export.report import export_experiment
from research.model_card import build_model_card
from research.models import build_model, count_parameters, describe_model
from research.prepare_data import save_summary
from research.registry import (
    create_experiment,
    experiment_dir,
    peek_model_version,
    register_model,
    update_experiment,
)
from research.training.checkpoint import save_checkpoint
from research.training.inference import predict
from research.utils import peak_rss_mb, read_json, set_seed, utc_now, write_json


def _log(msg: str, log_path: Path, verbose: bool = True) -> None:
    line = f"[{utc_now()}] {msg}"
    with open(log_path, "a", encoding="utf-8") as fh:
        fh.write(line + "\n")
    if verbose:
        print(msg, flush=True)


def _masked_bce(logits: torch.Tensor, labels: torch.Tensor, label_available: torch.Tensor, pos_weight: torch.Tensor | None = None) -> torch.Tensor:
    per = F.binary_cross_entropy_with_logits(logits, labels, pos_weight=pos_weight, reduction="none")
    m = label_available.unsqueeze(1).to(per.dtype)
    return (per * m).sum() / (m.sum() * per.shape[1]).clamp(min=1.0)


@torch.no_grad()
def _val_loss_unweighted(model: torch.nn.Module, loader, device: torch.device) -> float:
    model.eval()
    total, count = 0.0, 0
    for batch in loader:
        logits = model(batch["slices"].to(device), batch["plane_mask"].to(device), batch["slice_mask"].to(device))
        per = F.binary_cross_entropy_with_logits(logits, batch["labels"].to(device), reduction="none")
        m = batch["label_available"].to(device).unsqueeze(1).float()
        total += float((per * m).sum().item())
        count += int(m.sum().item()) * per.shape[1]
    return total / max(count, 1)


@torch.no_grad()
def measure_inference_ms(model: torch.nn.Module, dataset: MRNetExamDataset, device: torch.device, n: int = 12) -> float | None:
    """Median single-examination CPU/GPU inference time in milliseconds."""
    if len(dataset) == 0:
        return None
    model.eval()
    n = min(n, len(dataset))
    times: list[float] = []
    first = collate_exams([dataset[0]])
    model(first["slices"].to(device), first["plane_mask"].to(device), first["slice_mask"].to(device))  # warm-up
    for i in range(n):
        batch = collate_exams([dataset[i]])
        s, pm, sm = batch["slices"].to(device), batch["plane_mask"].to(device), batch["slice_mask"].to(device)
        t0 = time.perf_counter()
        model(s, pm, sm)
        times.append((time.perf_counter() - t0) * 1000.0)
    return round(float(np.median(times)), 2)


def build_limitations(cfg: dict, index, summary: dict, primary: str, primary_note: str, label_availability: dict) -> list[str]:
    lc = cfg["training"]
    synthetic = bool(index.synthetic)
    lims: list[str] = []
    if synthetic:
        lims.append(
            "Trained and evaluated on the SYNTHETIC development fixture (computer phantoms, not patient data). "
            "Planted signals are learnable by construction; results show that the pipeline works and are not evidence about real knee MRI or clinical performance."
        )
    else:
        lims.append(
            "Trained and evaluated on a restricted real research dataset (MRNet). Report-derived labels can be noisy and reflect the original single-centre acquisition (Stanford, 2001-2012)."
        )
    lims.append(
        f"Single training run with fixed random seed ({cfg['run']['seed']}); this run alone does not estimate run-to-run variance from initialisation or data order."
    )
    if primary == "val":
        lims.append(
            "Hidden test labels are unavailable in this dataset directory. Reported results are tuning-set results on the validation split, not hidden test-set performance; operating-point metrics on that split are optimistically biased because thresholds were selected on the same split (AUROC/AUPRC are threshold-free)."
        )
    lims.append(
        "Classification thresholds were selected on the validation split (Youden's J) and applied unchanged to the evaluation split; with small samples, threshold estimates are unstable (see the prespecified 0.5-threshold metrics in the artifact)."
    )
    lims.append(
        "No external validation on an independent dataset, scanner or institution has been performed."
    )
    lims.append(
        f"Bootstrap confidence intervals are percentile intervals from {cfg['eval']['bootstrap']['n']} examination-level resamples; with small evaluation sets they are wide and may be unreliable."
    )
    lims.append(
        "Model outputs are experimental research classifications. They are not diagnoses and must not be used for clinical decisions."
    )
    lims.append(
        "Grad-CAM and slice-influence maps show model sensitivity only; they do not localise injury or prove that a specific tissue abnormality was detected."
    )
    missing_eval = [s for s in cfg["dataset"]["eval_splits"] if not label_availability.get(s)]
    if missing_eval:
        lims.append(f"No labels were available for split(s) {', '.join(missing_eval)}; they were not evaluated.")
    if index.issues:
        n_missing = sum(1 for e in index.all_exams() if e.missing_planes)
        if n_missing:
            lims.append(f"{n_missing} examination(s) are missing at least one plane; those planes were masked rather than imputed.")
    return lims


def run_training(
    cfg: dict | None = None,
    *,
    config_path: str | Path | None = None,
    record: dict | None = None,
    origin: str = "cli",
    device: str | None = None,
    verbose: bool = True,
    dataset_summary: dict | None = None,
) -> dict:
    """Train, evaluate, explain and export one experiment. Returns the final record.

    On failure the experiment record is marked ``failed`` with the error message.
    """
    if cfg is None:
        if config_path is None:
            raise ValueError("run_training needs a config dict or a config_path")
        cfg = load_run_config(config_path)
    cfg = normalize_run_config(cfg)
    cfg_digest = config_hash(cfg)
    task_id = (cfg.get("task") or {}).get("id")
    if task_id != "knee_mri_multilabel":
        raise ValueError(
            f"Unsupported task '{task_id}' for run_training (knee MRI pipeline). "
            "Use research.training.xray.train_xray_study for the xray_study_binary radiograph task."
        )

    # ------------------------------------------------------------------ setup
    if record is None:
        record = create_experiment(cfg, origin=origin, status="queued")
    exp_id = record["id"]
    exp_dir = experiment_dir(exp_id)
    exp_dir.mkdir(parents=True, exist_ok=True)
    log_path = exp_dir / "train.log"
    log_path.write_text("", encoding="utf-8")
    started = utc_now()
    t_start = time.perf_counter()
    update_experiment(exp_id, status="running", started_at=started, error=None)

    try:
        seed = int(cfg["run"]["seed"])
        set_seed(seed)
        if device is None:
            device_str = "cuda" if torch.cuda.is_available() else "cpu"
        else:
            device_str = device
        dev = torch.device(device_str)
        threads = int(cfg["training"].get("num_threads", 0) or 0)
        if threads > 0:
            torch.set_num_threads(threads)

        # ---------------------------------------------------------- dataset
        ds_cfg = load_dataset_config(cfg["dataset"]["config"])
        from research.tasks import check_model_dataset_compatibility

        compat_ok, compat_reason, _compat = check_model_dataset_compatibility((cfg.get("model") or {}).get("architecture"), ds_cfg)
        if not compat_ok:
            raise DatasetError(compat_reason or "Incompatible model and dataset.")
        index = load_dataset_index(ds_cfg, full_integrity=False)
        summary = dataset_summary if dataset_summary is not None else summarize_index(index)
        if dataset_summary is None:
            pp_default = (load_yaml(CONFIGS_DIR / "preprocessing.yaml") or {}).get("preprocessing", {}) if (CONFIGS_DIR / "preprocessing.yaml").exists() else {}
            summary["preprocessing_preview"] = pp_default
            summary["config_path"] = str(cfg["dataset"]["config"])
            save_summary(summary, cfg["dataset"]["config"])

        m_cfg = cfg["model"]
        planes = list(m_cfg["planes"])
        input_size = int(m_cfg["input_size"])
        preprocessing = copy.deepcopy(cfg["preprocessing"])
        preprocessing["input_size"] = input_size

        if "train" not in index.splits or not index.splits["train"] or not index.labels_available.get("train"):
            raise DatasetError("a labeled 'train' split is required for training")
        if "val" not in index.splits or not index.splits["val"] or not index.labels_available.get("val"):
            raise DatasetError("a labeled 'val' split is required for model selection and threshold tuning")

        labeled_eval = [
            s for s in cfg["dataset"]["eval_splits"]
            if s in index.splits and index.labels_available.get(s) and any(e.labels is not None for e in index.splits[s])
        ]
        if "val" not in labeled_eval:
            labeled_eval.insert(0, "val")
        synthetic = bool(index.synthetic)
        if "test" in labeled_eval:
            primary = "test"
            primary_note = (
                "Held-out test split with labels present in the local dataset directory. "
                + (
                    "SYNTHETIC fixture: metrics only demonstrate the software pipeline and are not real-data or clinical evidence."
                    if synthetic
                    else "Confirm the official status of these labels before calling results test-set performance; otherwise describe them as held-out local results."
                )
            )
        else:
            primary = "val"
            primary_note = (
                "Hidden test labels are unavailable in this dataset directory. Reported results are TUNING-SET results on the validation split, not hidden test-set performance."
            )
        label_availability = {s: bool(index.labels_available.get(s)) for s in set(list(cfg["dataset"]["eval_splits"]) + ["val", "test"])}

        # ---------------------------------------------------------- data loaders
        batch_size = int(cfg["training"]["batch_size"])
        num_workers = int(cfg["training"].get("num_workers", 0))
        train_ds = MRNetExamDataset(index, "train", planes, preprocessing, input_size, training=True, seed=seed)
        eval_ds: dict[str, MRNetExamDataset] = {}
        loaders: dict[str, object] = {}
        for split in labeled_eval:
            eval_ds[split] = MRNetExamDataset(index, split, planes, preprocessing, input_size, training=False, seed=seed)
            loaders[split] = make_loader(eval_ds[split], batch_size=max(batch_size, 16), shuffle=False, num_workers=num_workers, seed=seed)
        train_loader = make_loader(train_ds, batch_size=batch_size, shuffle=True, num_workers=num_workers, seed=seed)

        # ---------------------------------------------------------- model / optim
        model = build_model(cfg).to(dev)
        params = count_parameters(model)
        info = describe_model(model, cfg, params)
        _log(f"[{exp_id}] {cfg['run'].get('name')} | arch={info['architecture']} params={params:,} planes={planes} agg={info['aggregation']} fusion={info['fusion']} seed={seed} device={device_str}", log_path, verbose)
        _log(f"[{exp_id}] dataset={index.id} v{index.version} synthetic={synthetic} | train={len(train_ds)} " + " ".join(f"{s}={len(eval_ds[s])}" for s in labeled_eval), log_path, verbose)

        tr = cfg["training"]
        opt_name = str(tr["optimizer"]).lower()
        lr = float(tr["lr"])
        wd = float(tr["weight_decay"])
        if opt_name == "adam":
            optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=wd)
        elif opt_name == "adamw":
            optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=wd)
        elif opt_name == "sgd":
            optimizer = torch.optim.SGD(model.parameters(), lr=lr, momentum=float(tr["momentum"]), weight_decay=wd)
        else:
            raise ValueError(f"unknown optimizer '{opt_name}'")

        pos_weight = None
        pos_weight_list = None
        if tr.get("class_weighting"):
            counts = np.zeros(len(LABELS), dtype=float)
            n_labeled = 0
            for e in train_ds.exams:
                if e.labels is None:
                    continue
                n_labeled += 1
                for i, lab in enumerate(LABELS):
                    counts[i] += int(e.labels[lab])
            weights = []
            for i in range(len(LABELS)):
                p = counts[i]
                n = max(n_labeled - p, 0.0)
                w = (n / p) if p > 0 else 1.0
                weights.append(float(np.clip(w, 0.2, 5.0)))
            pos_weight_list = [round(w, 4) for w in weights]
            pos_weight = torch.tensor(weights, dtype=torch.float32, device=dev)

        epochs = int(tr["epochs"])
        es = tr["early_stopping"]
        sch_cfg = tr["scheduler"]
        sch_name = str(sch_cfg.get("name", "cosine")).lower()
        if sch_name == "cosine":
            scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1), eta_min=float(sch_cfg.get("eta_min", 1e-5)))
        elif sch_name == "plateau":
            scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer, mode="min", factor=0.5, patience=int(sch_cfg.get("patience", 2)))
        elif sch_name in ("none", "constant", None):
            scheduler = None
        else:
            raise ValueError(f"unknown scheduler '{sch_name}'")

        monitor = str(es.get("monitor", "val_loss"))
        higher_better = monitor != "val_loss"
        patience = int(es.get("patience", 6))
        min_delta = float(es.get("min_delta", 1e-3))
        grad_clip = float(tr.get("grad_clip_norm", 0.0) or 0.0)

        best_score = -np.inf if higher_better else np.inf
        best_state = copy.deepcopy({k: v.detach().cpu().clone() for k, v in model.state_dict().items()})
        best_epoch = 0
        best_val_loss = float("inf")
        bad_epochs = 0
        history: list[dict] = []
        early_stopped = False

        for epoch in range(1, epochs + 1):
            t_ep = time.perf_counter()
            train_ds.set_epoch(epoch)
            model.train()
            running, seen = 0.0, 0
            for batch in train_loader:
                optimizer.zero_grad(set_to_none=True)
                slices = batch["slices"].to(dev)
                logits = model(slices, batch["plane_mask"].to(dev), batch["slice_mask"].to(dev))
                loss = _masked_bce(logits, batch["labels"].to(dev), batch["label_available"].to(dev), pos_weight)
                loss.backward()
                if grad_clip > 0:
                    torch.nn.utils.clip_grad_norm_(model.parameters(), grad_clip)
                optimizer.step()
                bs = int(slices.shape[0])
                running += float(loss.item()) * bs
                seen += bs
            train_loss = running / max(seen, 1)
            val_loss = _val_loss_unweighted(model, loaders["val"], dev)
            val_preds = predict(model, loaders["val"], dev)
            yv = val_preds["labels"]
            pv = val_preds["probs"]
            av = val_preds["label_available"]
            val_auroc: dict[str, float | None] = {}
            for i, lab in enumerate(LABELS):
                mask = av
                val_auroc[lab] = safe_auroc(yv[mask, i], pv[mask, i])
            defined = [v for v in val_auroc.values() if v is not None]
            val_macro = float(np.mean(defined)) if defined else None
            if higher_better:
                score = val_macro if val_macro is not None else -np.inf
            else:
                score = val_loss
            improved = (score > best_score + min_delta) if higher_better else (score < best_score - min_delta)
            current_lr = float(optimizer.param_groups[0]["lr"])
            if improved:
                best_score = float(score)
                best_epoch = epoch
                best_val_loss = val_loss
                best_state = copy.deepcopy({k: v.detach().cpu().clone() for k, v in model.state_dict().items()})
                bad_epochs = 0
            else:
                bad_epochs += 1
            if scheduler is not None:
                if sch_name == "plateau":
                    scheduler.step(val_loss)
                else:
                    scheduler.step()
            entry = {
                "epoch": epoch,
                "train_loss": round(train_loss, 5),
                "val_loss": round(val_loss, 5),
                "val_auroc": {k: (None if v is None else round(float(v), 4)) for k, v in val_auroc.items()},
                "val_macro_auroc": None if val_macro is None else round(val_macro, 4),
                "lr": round(current_lr, 6),
                "seconds": round(time.perf_counter() - t_ep, 2),
                "improved": bool(improved),
            }
            history.append(entry)
            auroc_txt = " ".join(f"{k}={('n/a' if v is None else f'{v:.3f}')}" for k, v in val_auroc.items())
            _log(
                f"[{exp_id}] epoch {epoch:02d}/{epochs} train_loss={train_loss:.4f} val_loss={val_loss:.4f} val_auroc {auroc_txt} "
                f"lr={current_lr:.5f} {'*' if improved else ''} ({entry['seconds']:.1f}s)",
                log_path,
                verbose,
            )
            if es.get("enabled", True) and bad_epochs >= patience and epoch >= max(3, patience // 2):
                early_stopped = True
                _log(f"[{exp_id}] early stopping at epoch {epoch} (best epoch {best_epoch})", log_path, verbose)
                break

        # restore best weights & save checkpoints
        model.load_state_dict(best_state)
        model.to(dev)
        model.eval()
        write_json(exp_dir / "history.json", history)
        write_json(exp_dir / "training_history.json", history)
        ckpt_meta = {
            "run_id": exp_id,
            "model_id": m_cfg["id"],
            "epoch": best_epoch,
            "monitor": monitor,
            "best_score": best_score,
            "val_loss": best_val_loss,
            "seed": seed,
            "dataset_id": index.id,
            "dataset_version": index.version,
            "synthetic": synthetic,
            "saved_at": utc_now(),
        }
        best_ckpt = save_checkpoint(exp_dir / "checkpoints" / "best.pt", model, cfg, ckpt_meta)
        save_checkpoint(exp_dir / "checkpoints" / "last.pt", model, cfg, {**ckpt_meta, "note": "best weights restored"})
        train_duration = round(time.perf_counter() - t_start, 1)
        _log(f"[{exp_id}] training finished: best_epoch={best_epoch} best_val_loss={best_val_loss:.4f} ({train_duration}s)", log_path, verbose)

        # ---------------------------------------------------------- thresholds from validation only
        val_preds = predict(model, loaders["val"], dev)
        y_val, p_val = val_preds["labels"], val_preds["probs"]
        thresholds: list[float] = []
        threshold_selection: dict[str, dict] = {}
        for i, lab in enumerate(LABELS):
            sel = select_threshold_youden(y_val[:, i], p_val[:, i])
            thresholds.append(float(sel["value"]))
            threshold_selection[lab] = sel
        _log("[%s] thresholds from val (Youden J): %s" % (exp_id, ", ".join(f"{l}={threshold_selection[l]['value']:.3f}" for l in LABELS)), log_path, verbose)

        # ---------------------------------------------------------- evaluation on every labeled split
        bs_cfg = cfg["eval"]["bootstrap"]
        n_boot = int(bs_cfg.get("n", 400))
        boot_seed = int(bs_cfg.get("seed", 42))
        level = float(bs_cfg.get("level", 0.95))
        default_thr = float(cfg["eval"].get("threshold", 0.5))
        metrics_by_split: dict[str, dict] = {}
        preds_by_split: dict[str, dict] = {}
        for split in labeled_eval:
            preds = predict(model, loaders[split], dev)
            preds_by_split[split] = preds
            metrics = evaluate_matrix(
                preds["labels"], preds["probs"], LABELS, thresholds,
                default_threshold=default_thr, n_boot=n_boot, seed=boot_seed, level=level,
                tuned_on="val", n_exams=len(preds["exam_ids"]), include_curves=True,
            )
            metrics["split"] = split
            metrics["threshold_selection"] = threshold_selection
            metrics_by_split[split] = metrics
            write_json(exp_dir / f"metrics_{split}.json", metrics)
            np.savez_compressed(
                exp_dir / f"predictions_{split}.npz",
                exam_ids=np.asarray(preds["exam_ids"], dtype="U64"),
                probs=preds["probs"].astype(np.float32),
                labels=preds["labels"].astype(np.int8),
                label_available=preds["label_available"],
            )
            macro = metrics["macro"]
            _log(
                f"[{exp_id}] {split}: macro AUROC={macro.get('auroc')} macro Brier={macro.get('brier')} | "
                + " ".join(f"{l}={metrics['per_label'][l].get('auroc')}" for l in LABELS),
                log_path,
                verbose,
            )

        # predictions.csv across all evaluated splits
        with open(exp_dir / "predictions.csv", "w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(["split", "exam_id", "label", "y_true", "prob", "threshold_tuned", "predicted_tuned", "threshold_default", "predicted_default", "outcome_tuned"])
            for split in labeled_eval:
                pr = preds_by_split[split]
                for r, exam_id in enumerate(pr["exam_ids"]):
                    if not pr["label_available"][r]:
                        continue
                    for li, lab in enumerate(LABELS):
                        prob = float(pr["probs"][r, li])
                        yt = int(pr["labels"][r, li])
                        pt = int(prob >= thresholds[li])
                        pd = int(prob >= default_thr)
                        outcome = ("TP" if yt and pt else "FP" if pt else "FN" if yt else "TN")
                        writer.writerow([split, exam_id, lab, yt, f"{prob:.6f}", f"{thresholds[li]:.4f}", pt, f"{default_thr:.4f}", pd, outcome])

        # ---------------------------------------------------------- robustness (test-time corruptions)
        robustness: dict = {"base_split": primary, "labels": list(LABELS), "conditions": []}
        rb_cfg = cfg["eval"].get("robustness") or {}
        conditions: list[dict] = [{"id": "clean", "label": "Clean (no corruption)", "corruption": None, "metrics": metrics_by_split[primary]}]
        if rb_cfg.get("enabled", True):
            corruption_specs: list[tuple[str, str, dict]] = []
            noise = float(rb_cfg.get("noise_std", 0.12) or 0.0)
            if noise > 0:
                corruption_specs.append((f"noise_{noise:g}", f"Gaussian noise (std {noise:g})", {"gaussian_noise": noise, "seed": 11}))
            sdrop = float(rb_cfg.get("slice_dropout", 0.3) or 0.0)
            if sdrop > 0:
                corruption_specs.append((f"slice_dropout_{sdrop:g}", f"Random slice dropout ({int(sdrop * 100)}% of slices)", {"slice_dropout": sdrop, "seed": 12}))
            drop_plane = rb_cfg.get("drop_plane")
            if drop_plane and drop_plane in planes and len(planes) >= 2:
                corruption_specs.append((f"drop_plane_{drop_plane}", f"Missing plane at test time ({drop_plane} removed)", {"drop_plane": drop_plane}))
            for cid, label, corr in corruption_specs:
                cpreds = predict(model, loaders[primary], dev, corruption=corr)
                cmetrics = evaluate_matrix(
                    cpreds["labels"], cpreds["probs"], LABELS, thresholds,
                    default_threshold=default_thr, n_boot=min(n_boot, 300), seed=boot_seed, level=level,
                    tuned_on="val", n_exams=len(cpreds["exam_ids"]), include_curves=False,
                )
                cmetrics["split"] = f"{primary}|{cid}"
                conditions.append({"id": cid, "label": label, "corruption": corr, "metrics": cmetrics})
                _log(f"[{exp_id}] robustness {cid}: macro AUROC={cmetrics['macro'].get('auroc')}", log_path, verbose)
        robustness["conditions"] = conditions
        robustness["note"] = "Evaluation-time corruptions applied without retraining. Probes sensitivity to distribution shift; not a substitute for external validation."
        write_json(exp_dir / "robustness.json", robustness)

        # ---------------------------------------------------------- figures
        fig_dir = exp_dir / "figures"
        figures = make_evaluation_figures(metrics_by_split, history, fig_dir, dataset_summary=summary)
        rb_fig = plot_robustness(robustness, fig_dir)
        if rb_fig:
            figures.append(rb_fig)
            write_json(fig_dir / "index.json", figures)

        # ---------------------------------------------------------- explainability gallery
        explain_index = None
        explain_cfg = cfg["eval"].get("explain") or {}
        model_id = str(m_cfg["id"])
        family = ARCHITECTURES.get(info["architecture"], {}).get("family", info["architecture"])
        if explain_cfg.get("enabled", True):
            try:
                explain_index = run_explainability(
                    model=model, cfg=cfg, eval_dataset=eval_ds[primary], preds=preds_by_split[primary],
                    thresholds=thresholds, exp_dir=exp_dir, run_id=exp_id, model_id=model_id,
                    split=primary, labels=LABELS, device=dev, verbose=verbose,
                )
            except Exception as exc:  # explanation failure must not invalidate measured results
                _log(f"[{exp_id}] WARNING explainability failed: {type(exc).__name__}: {exc}", log_path, verbose)
                explain_index = None

        # ---------------------------------------------------------- runtime & summary
        inference_ms = measure_inference_ms(model, eval_ds[primary], dev)
        runtime = {
            "device": device_str,
            "train_duration_s": train_duration,
            "inference_ms_per_exam": inference_ms,
            "inference_batch_size": 1,
            "checkpoint_size_mb": round(best_ckpt.stat().st_size / (1024 * 1024), 3),
            "peak_rss_mb": peak_rss_mb(),
            "torch": torch.__version__,
            "python": platform.python_version(),
            "platform": platform.platform(),
            "cpu_count": os.cpu_count(),
            "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
        }
        training_summary = {
            "epochs_configured": epochs,
            "epochs_run": len(history),
            "best_epoch": best_epoch,
            "best_score": None if not np.isfinite(best_score) else round(float(best_score), 5),
            "best_val_loss": round(float(best_val_loss), 5),
            "monitor": monitor,
            "early_stopped": early_stopped,
            "patience": patience,
            "optimizer": opt_name,
            "lr": lr,
            "weight_decay": wd,
            "scheduler": sch_name,
            "batch_size": batch_size,
            "class_weighting": bool(tr.get("class_weighting")),
            "pos_weight": pos_weight_list,
            "monitor_note": "Validation loss used for early stopping/model selection is the unweighted BCE; training loss uses the configured objective.",
        }
        limitations = build_limitations(cfg, index, summary, primary, primary_note, label_availability)
        dataset_info = {
            "id": index.id,
            "name": index.name,
            "version": index.version,
            "synthetic": synthetic,
            "public_demo": bool(index.public_demo),
            "splits": {s: len(index.splits.get(s, [])) for s in index.splits},
            "train_n": len(train_ds),
            "eval_splits": labeled_eval,
            "labeled_splits": index.labeled_splits(),
            "disjoint": bool(index.disjointness.get("disjoint")),
            "license": index.cfg.get("license", {}),
            "source": index.cfg.get("source", {}),
            "reference_metrics": index.cfg.get("reference_metrics", {}),
        }
        pm = metrics_by_split[primary]
        summary_out = {
            "primary_split": primary,
            "primary_split_note": primary_note,
            "macro": pm["macro"],
            "per_label_auroc": {l: pm["per_label"][l].get("auroc") for l in LABELS},
            "per_label_auroc_ci": {l: pm["per_label"][l].get("auroc_ci") for l in LABELS},
            "thresholds": {l: pm["thresholds"][l]["tuned"] for l in LABELS},
            "n_eval_exams": pm.get("n_exams"),
            "synthetic": synthetic,
        }
        model_info = {**info, "id": model_id, "family": family, "version": None}
        run_state = {
            "id": exp_id,
            "name": cfg["run"].get("name", exp_id),
            "status": "completed",
            "origin": record.get("origin", origin),
            "research_question": record.get("research_question") or cfg["run"].get("research_question", ""),
            "description": record.get("description") or cfg["run"].get("description", ""),
            "tags": record.get("tags") or cfg["run"].get("tags", []),
            "seed": seed,
            "created_at": record.get("created_at"),
            "started_at": started,
            "completed_at": utc_now(),
            "model": model_info,
            "dataset": dataset_info,
            "config": cfg,
            "config_hash": cfg_digest,
            "training": training_summary,
            "metrics": metrics_by_split,
            "robustness": robustness,
            "summary": summary_out,
            "runtime": runtime,
            "limitations": limitations,
            "artifacts": {
                "checkpoint": f"experiments/{exp_id}/checkpoints/best.pt",
                "config": f"experiments/{exp_id}/config.yaml",
                "history": f"experiments/{exp_id}/history.json",
                "log": f"experiments/{exp_id}/train.log",
                "predictions": f"experiments/{exp_id}/predictions.csv",
                "metrics": {s: f"experiments/{exp_id}/metrics_{s}.json" for s in labeled_eval},
                "figures": figures,
                "figures_index": f"experiments/{exp_id}/figures/index.json",
                "explainability": (f"experiments/{exp_id}/explainability/index.json" if explain_index else None),
                "explainability_entries": len(explain_index["entries"]) if explain_index else 0,
            },
            "error": None,
        }

        # ---------------------------------------------------------- model card + registration
        version = peek_model_version(model_id)
        run_state["model"]["version"] = version
        card = build_model_card(run_state, version=version)
        entry = register_model(
            model_id=model_id, architecture=info["architecture"], family=family, run=run_state,
            checkpoint_src=best_ckpt, model_card_md=card["markdown"], version=version,
        )
        (exp_dir / "MODEL_CARD.md").write_text(card["markdown"], encoding="utf-8")
        run_state["artifacts"]["checkpoint"] = entry["checkpoint"]
        run_state["artifacts"]["model_card"] = entry["model_card_path"]
        run_state["artifacts"]["checkpoint_sha256"] = entry["checkpoint_sha256"]

        # ---------------------------------------------------------- exports
        try:
            exports = export_experiment(run_state, metrics_by_split, figures, exp_dir, robustness=robustness)
            run_state["artifacts"]["exports"] = exports
        except Exception as exc:
            _log(f"[{exp_id}] WARNING export failed: {type(exc).__name__}: {exc}", log_path, verbose)
            run_state["artifacts"]["exports"] = None

        # ---------------------------------------------------------- persist final record
        update_experiment(
            exp_id,
            status="completed",
            completed_at=run_state["completed_at"],
            model=run_state["model"],
            dataset=run_state["dataset"],
            config_hash=cfg_digest,
            training=training_summary,
            metrics=metrics_by_split,
            robustness=robustness,
            summary=summary_out,
            runtime=runtime,
            limitations=limitations,
            artifacts=run_state["artifacts"],
            error=None,
        )
        final = read_json(exp_dir / "run.json")
        _log(f"[{exp_id}] COMPLETED model={model_id} {version} | primary={primary} macro AUROC={pm['macro'].get('auroc')}", log_path, verbose)
        return final

    except Exception as exc:
        tb = traceback.format_exc()
        _log(f"[{exp_id}] FAILED: {type(exc).__name__}: {exc}", log_path, verbose)
        with open(log_path, "a", encoding="utf-8") as fh:
            fh.write(tb + "\n")
        try:
            update_experiment(exp_id, status="failed", error=f"{type(exc).__name__}: {exc}", completed_at=utc_now(), failed_at=utc_now())
        except Exception:
            pass
        return read_json(exp_dir / "run.json") if (exp_dir / "run.json").exists() else {**record, "status": "failed", "error": str(exc)}
