"""Tests for the synthetic-only public demo bundle builder and container seeding.

Covers scripts/prepare_public_demo.py (allowlist, provenance, manifest hashes,
atomic activation, prior release preserved) and scripts/seed_public_demo.py
(hash verification before copying, copy-if-absent, rejection of partial bundles).
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "prepare_public_demo.py"
SEED_SCRIPT = ROOT / "scripts" / "seed_public_demo.py"


def _write(path: Path, text: str = "x") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _run(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, *args], capture_output=True, text=True)


def _fake_repo(root: Path) -> None:
    exp = root / "experiments"
    exp.mkdir(parents=True)
    registry = {
        "next_id": 7,
        "experiments": [
            {"id": "exp-0001", "name": "Synthetic run", "status": "completed", "model": {"id": "m1"}, "dataset": {"id": "synthetic-mrnet"}},
            {"id": "exp-0002", "name": "Real-data run", "status": "completed", "model": {"id": "m2"}, "dataset": {"id": "mrnet"}},
            {"id": "exp-0003", "name": "Missing record", "status": "queued"},
            {"id": "exp-0004", "name": "Registry/run id mismatch", "status": "completed"},
            {"id": "exp-0005", "name": "Non-allowlisted dataset id", "status": "completed"},
            {"id": "exp-0006", "name": "Still running", "status": "completed"},
        ],
    }
    _write(exp / "registry.json", json.dumps(registry))
    # Synthetic experiment with assets, weights, logs and SVG duplicates.
    _write(
        exp / "exp-0001" / "run.json",
        json.dumps({"id": "exp-0001", "status": "completed", "dataset": {"id": "synthetic-mrnet", "synthetic": True}, "model": {"id": "m1", "version": "v1"}}),
    )
    _write(exp / "exp-0001" / "metrics_test.json", "{}")
    _write(exp / "exp-0001" / "predictions.csv", "split,exam_id\n")
    _write(exp / "exp-0001" / "train.log", "/home/someone/private path")
    _write(exp / "exp-0001" / "checkpoints" / "best.pt", "weights")
    _write(exp / "exp-0001" / "explainability" / "233_abnormal_sagittal.png", "png")
    _write(exp / "exp-0001" / "explainability" / "233_abnormal_sagittal.svg", "svg")
    _write(exp / "exp-0001" / "explainability" / "233_abnormal_sagittal.npz", "npz")
    _write(exp / "exp-0001" / "explainability" / "index.json", "{}")
    _write(exp / "exp-0001" / "figures" / "loss_curves.png", "png")
    _write(exp / "exp-0001" / "figures" / "loss_curves.svg", "svg")
    _write(exp / "exp-0001" / "figures" / "index.json", "[]")
    _write(exp / "exp-0001" / "exports" / "exp-0001_summary.pdf", "pdf")
    _write(exp / "exp-0001" / "exports" / "exp-0001_config.yaml", "run: {}")
    _write(exp / "exp-0001" / "exports" / "unrelated.txt", "do not copy")
    # Non-synthetic experiment that must never be copied.
    _write(
        exp / "exp-0002" / "run.json",
        json.dumps({"id": "exp-0002", "status": "completed", "dataset": {"id": "mrnet", "synthetic": False}, "model": {"id": "m2", "version": "v1"}}),
    )
    _write(exp / "exp-0002" / "secret_patient_derived.csv", "do not copy")
    # Registry entry exp-0004 points at a run.json whose internal id does not match.
    _write(
        exp / "exp-0004" / "run.json",
        json.dumps({"id": "exp-9999", "status": "completed", "dataset": {"id": "synthetic-mrnet", "synthetic": True}, "model": {"id": "m4", "version": "v1"}}),
    )
    # Synthetic flag alone is not enough: the dataset id must be allowlisted.
    _write(
        exp / "exp-0005" / "run.json",
        json.dumps({"id": "exp-0005", "status": "completed", "dataset": {"id": "custom-unknown", "synthetic": True}, "model": {"id": "m5", "version": "v1"}}),
    )
    # run.json still running must be excluded even if the registry entry says completed.
    _write(
        exp / "exp-0006" / "run.json",
        json.dumps({"id": "exp-0006", "status": "running", "dataset": {"id": "synthetic-mrnet", "synthetic": True}, "model": {"id": "m6", "version": "v1"}}),
    )
    _write(exp / "comparisons" / "latest.json", json.dumps({"ids": ["exp-0001", "exp-0002"]}))
    # Models: one card for the synthetic run and one for the excluded run.
    _write(
        root / "models" / "registry.json",
        json.dumps({"models": [{"model_id": "m1", "version": "v1", "run_id": "exp-0001"}, {"model_id": "m2", "version": "v1", "run_id": "exp-0002"}]}),
    )
    _write(root / "models" / "m1" / "v1" / "MODEL_CARD.md", "# card")
    _write(root / "models" / "m1" / "v1" / "model.pt", "weights")
    _write(root / "models" / "m2" / "v1" / "MODEL_CARD.md", "# other")
    # Datasets and private state must never be touched.
    _write(root / "data" / "orthoscope.db", "private")


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_bundle_includes_only_allowed_synthetic_files_and_hashes(tmp_path):
    _fake_repo(tmp_path)
    out = tmp_path / "out"
    res = _run([str(SCRIPT), "--root", str(tmp_path), "--out", str(out)])
    assert res.returncode == 0, res.stderr
    assert (out / "experiments" / "exp-0001" / "run.json").is_file()
    assert (out / "experiments" / "exp-0001" / "explainability" / "233_abnormal_sagittal.png").is_file()
    assert (out / "experiments" / "exp-0001" / "explainability" / "233_abnormal_sagittal.npz").is_file()
    assert (out / "experiments" / "exp-0001" / "figures" / "loss_curves.png").is_file()
    assert (out / "experiments" / "exp-0001" / "figures" / "index.json").is_file()
    assert (out / "experiments" / "exp-0001" / "exports" / "exp-0001_summary.pdf").is_file()
    assert (out / "experiments" / "exp-0001" / "exports" / "exp-0001_config.yaml").is_file()
    # Weights, SVG duplicates, logs and non-allowlisted files are omitted.
    assert not (out / "experiments" / "exp-0001" / "checkpoints").exists()
    assert not list(out.rglob("*.pt"))
    assert not list(out.rglob("*.svg"))
    assert not list(out.rglob("*.log"))
    assert not (out / "experiments" / "exp-0001" / "exports" / "unrelated.txt").exists()
    # Non-synthetic, missing and bad-provenance experiments are excluded; registry is filtered.
    for exp_id in ("exp-0002", "exp-0003", "exp-0004", "exp-0005", "exp-0006"):
        assert not (out / "experiments" / exp_id).exists(), exp_id
    filtered = json.loads((out / "experiments" / "registry.json").read_text(encoding="utf-8"))
    assert [e["id"] for e in filtered["experiments"]] == ["exp-0001"]
    assert filtered["next_id"] == 7
    # Saved comparisons are skipped when every experiment in the folder is not included.
    assert not (out / "experiments" / "comparisons").exists()
    # Only the synthetic run's model card is copied, without weights.
    mreg = json.loads((out / "models" / "registry.json").read_text(encoding="utf-8"))
    assert [m["model_id"] for m in mreg["models"]] == ["m1"]
    assert (out / "models" / "m1" / "v1" / "MODEL_CARD.md").is_file()
    assert not (out / "models" / "m1" / "v1" / "model.pt").exists()
    assert not (out / "models" / "m2").exists()
    # Private state is never included, and the manifest holds no source paths.
    assert not (out / "data").exists()
    manifest_text = (out / "MANIFEST.json").read_text(encoding="utf-8")
    manifest = json.loads(manifest_text)
    assert manifest["manifest_version"] == 2
    assert manifest["synthetic_only"] is True
    assert manifest["experiment_ids"] == ["exp-0001"]
    assert manifest["comparisons_included"] is False
    assert manifest["files"] == len(manifest["file_hashes"])
    assert [e["id"] for e in manifest["excluded"]] == ["exp-0002", "exp-0003", "exp-0004", "exp-0005", "exp-0006"]
    reasons = {e["id"]: e["reason"] for e in manifest["excluded"]}
    assert "provenance mismatch" in reasons["exp-0004"]
    assert "allowlisted synthetic" in reasons["exp-0005"]
    assert "not completed" in reasons["exp-0006"]
    assert str(tmp_path) not in manifest_text
    assert "do not copy" not in "".join(p.read_text(encoding="utf-8", errors="ignore") for p in out.rglob("*") if p.is_file())
    # Every payload file is hashed in the manifest with the correct sha256 and size.
    for rel, meta in manifest["file_hashes"].items():
        assert len(meta["sha256"]) == 64
        assert meta["bytes"] == (out / rel).stat().st_size
        assert _sha256(out / rel) == meta["sha256"]
    assert "experiments/exp-0001/run.json" in manifest["file_hashes"]
    assert "models/m1/v1/MODEL_CARD.md" in manifest["file_hashes"]
    # No staging folder is left behind.
    assert not list(tmp_path.glob(".out.staging-*"))


def test_rebuild_preserves_readme_and_previous_bundle_atomically(tmp_path):
    _fake_repo(tmp_path)
    out = tmp_path / "out"
    _write(out / "README.md", "# tracked readme\n")
    assert _run([str(SCRIPT), "--root", str(tmp_path), "--out", str(out)]).returncode == 0
    assert (out / "README.md").read_text(encoding="utf-8") == "# tracked readme\n"
    _write(out / "experiments" / "old-marker.txt", "from first build")
    res = _run([str(SCRIPT), "--root", str(tmp_path), "--out", str(out)])
    assert res.returncode == 0, res.stderr
    # The new bundle has the tracked README and no leftover marker; the old one is kept as <out>.previous.
    assert (out / "README.md").read_text(encoding="utf-8") == "# tracked readme\n"
    assert not (out / "experiments" / "old-marker.txt").exists()
    previous = tmp_path / "out.previous"
    assert previous.is_dir()
    assert (previous / "experiments" / "old-marker.txt").read_text(encoding="utf-8") == "from first build"
    assert not list(tmp_path.glob(".out.staging-*"))


def test_bundle_refuses_when_no_synthetic_experiment_exists(tmp_path):
    exp = tmp_path / "experiments"
    _write(exp / "registry.json", json.dumps({"next_id": 2, "experiments": [{"id": "exp-0001", "status": "completed"}]}))
    _write(exp / "exp-0001" / "run.json", json.dumps({"id": "exp-0001", "status": "completed", "dataset": {"synthetic": False}}))
    res = _run([str(SCRIPT), "--root", str(tmp_path)])
    assert res.returncode != 0
    assert "No synthetic experiments" in res.stderr or "No synthetic experiments" in res.stdout
    assert not (tmp_path / "public-demo").exists()


def test_seed_verifies_hashes_and_never_overwrites_existing_files(tmp_path):
    _fake_repo(tmp_path / "repo")
    repo = tmp_path / "repo"
    bundle = tmp_path / "public-demo"
    assert _run([str(SCRIPT), "--root", str(repo), "--out", str(bundle)]).returncode == 0

    exp_dir = tmp_path / "target_experiments"
    models_dir = tmp_path / "target_models"
    res = _run([str(SEED_SCRIPT), "--bundle", str(bundle), "--experiments-dir", str(exp_dir), "--models-dir", str(models_dir)])
    assert res.returncode == 0, res.stderr
    assert (exp_dir / "exp-0001" / "run.json").is_file()
    assert (exp_dir / "registry.json").is_file()
    assert (models_dir / "m1" / "v1" / "MODEL_CARD.md").is_file()
    assert (exp_dir / ".public-demo-seeded").is_file()
    assert not list(exp_dir.glob(".public-demo-staging-*"))

    # A second start keeps existing files (including a local edit to the registry) and does not duplicate.
    custom = '{"next_id": 2, "experiments": []}'
    (exp_dir / "registry.json").write_text(custom, encoding="utf-8")
    res2 = _run([str(SEED_SCRIPT), "--bundle", str(bundle), "--experiments-dir", str(exp_dir), "--models-dir", str(models_dir)])
    assert res2.returncode == 0, res2.stderr
    assert "kept" in res2.stdout
    assert (exp_dir / "registry.json").read_text(encoding="utf-8") == custom
    assert (tmp_path / "target_experiments" / "exp-0001" / "run.json").read_text(encoding="utf-8") == json.dumps(
        {"id": "exp-0001", "status": "completed", "dataset": {"id": "synthetic-mrnet", "synthetic": True}, "model": {"id": "m1", "version": "v1"}}
    )

    # A tampered bundle is rejected before anything is copied into a fresh target.
    tampered = bundle / "experiments" / "exp-0001" / "metrics_test.json"
    tampered.write_text("tampered", encoding="utf-8")
    fresh_exp = tmp_path / "fresh_experiments"
    fresh_models = tmp_path / "fresh_models"
    res3 = _run([str(SEED_SCRIPT), "--bundle", str(bundle), "--experiments-dir", str(fresh_exp), "--models-dir", str(fresh_models)])
    assert res3.returncode == 3
    assert "checksum mismatch" in res3.stderr
    assert not (fresh_exp / "exp-0001").exists()
    assert not (fresh_exp / ".public-demo-seeded").exists()

    # A missing file is also rejected.
    tampered.unlink()
    res4 = _run([str(SEED_SCRIPT), "--bundle", str(bundle), "--experiments-dir", str(fresh_exp), "--models-dir", str(fresh_models)])
    assert res4.returncode == 3
    assert "missing file" in res4.stderr
    assert not fresh_exp.exists() or not (fresh_exp / "exp-0001").exists()


def test_seed_without_bundle_is_a_noop(tmp_path):
    exp_dir = tmp_path / "experiments"
    res = _run([str(SEED_SCRIPT), "--bundle", str(tmp_path / "no-bundle"), "--experiments-dir", str(exp_dir), "--models-dir", str(tmp_path / "models")])
    assert res.returncode == 0
    assert not exp_dir.exists()


def test_models_dir_env_override(monkeypatch, tmp_path):
    from backend.config import Settings

    monkeypatch.setenv("ORTHOSCOPE_MODELS_DIR", str(tmp_path / "m"))
    assert Settings.from_env().models_dir == tmp_path / "m"
