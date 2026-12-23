"""Dataset registry, cards and summaries (restricted data never leaves the research environment)."""
from __future__ import annotations

import json
import threading
import time
from pathlib import Path

from backend.config import Settings
from backend.errors import APIError
from research.config import load_dataset_config, load_yaml, resolve_path
from research.data.mrnet import DatasetError, exam_rows, load_dataset_index, summarize_index
from research.data.mura import load_mura_index, mura_exam_rows, summarize_mura_index

ACCESS_NOTES = {
    "public_demo": "Synthetic development fixture; no patient data. Publicly viewable in the demonstration.",
    "restricted_local": "Restricted research dataset available locally. Data access requires the authorized research environment or a research token.",
    "registration_required": "Not present locally. Access must be requested from the data owners; nothing is downloaded automatically.",
}

MAX_FINGERPRINT_ENTRIES = 4000


class DatasetService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._cache: dict[str, dict] = {}
        self._lock = threading.Lock()
        self._extra_config_path = self._quick_profile_config(settings) if settings.dataset_configs is None else None

    @staticmethod
    def _quick_profile_config(settings: Settings) -> Path | None:
        """Expose the quick-profile fixture only in a quick-profile-only checkout.

        A fresh checkout bootstrapped with ``--profile quick`` trains two runs on
        ``synthetic-mrnet-quick``. Without this config entry their cases, summaries and
        overlay slices cannot be opened in the workspace or the overlay lesson. When any
        non-quick experiment is present the quick fixture stays hidden, so the full public
        demo counts only the full synthetic suite.
        """
        quick_path = Path(settings.configs_dir) / "synthetic_mrnet_quick.yaml"
        if not quick_path.exists():
            return None
        exp_dir = Path(settings.experiments_dir)
        if not exp_dir.is_dir():
            return None
        quick_seen = False
        for run_path in exp_dir.glob("exp-*/run.json"):
            try:
                rec = json.loads(run_path.read_text(encoding="utf-8"))
            except Exception:
                continue
            ds = str((rec.get("dataset") or {}).get("id") or "")
            if ds == "synthetic-mrnet-quick":
                quick_seen = True
            elif ds:
                return None
        if not quick_seen:
            return None
        try:
            cfg = load_dataset_config(quick_path)
        except Exception:
            return None
        if not Path(cfg["root"]).is_dir():
            return None
        return quick_path

    # ------------------------------------------------------------------ configs
    def _config_paths(self) -> list[Path]:
        if self.settings.dataset_configs is not None:
            return [Path(p) for p in self.settings.dataset_configs]
        reg = Path(self.settings.configs_dir) / "datasets.yaml"
        out: list[Path] = []
        if reg.exists():
            doc = load_yaml(reg) or {}
            for item in doc.get("datasets", []) or []:
                p = item.get("config") if isinstance(item, dict) else None
                if p:
                    out.append(resolve_path(p))
        if self._extra_config_path is not None and self._extra_config_path not in out:
            out.append(self._extra_config_path)
        return out

    def configs(self) -> list[dict]:
        out: list[dict] = []
        for path in self._config_paths():
            try:
                out.append(load_dataset_config(path))
            except Exception:
                continue
        return out

    def get_config(self, dataset_id: str) -> dict | None:
        for cfg in self.configs():
            if cfg["id"] == dataset_id:
                return cfg
        return None

    def _preprocessing_defaults(self) -> dict:
        p = Path(self.settings.configs_dir) / "preprocessing.yaml"
        if p.exists():
            try:
                pp = (load_yaml(p) or {}).get("preprocessing") or {}
                if pp:
                    return pp
            except Exception:
                pass
        return {
            "intensity": "percentile",
            "percentile": [0.5, 99.5],
            "input_size": 80,
            "max_slices": 9,
            "augment": {"enabled": False},
        }

    # ------------------------------------------------------------------ scanning
    @staticmethod
    def _fingerprint(cfg: dict) -> tuple:
        """Cheap change signature: directory mtimes plus small metadata files (no image reads).

        The cached index stays valid until this signature changes or an authorized caller
        requests an explicit refresh (``POST /api/datasets/{id}/refresh``).
        """
        root = Path(cfg["root"])
        if not root.exists() or not root.is_dir():
            return ("missing", str(root))
        out: list[tuple] = []
        stack: list[tuple[Path, int]] = [(root, 0)]
        try:
            while stack and len(out) < MAX_FINGERPRINT_ENTRIES:
                d, depth = stack.pop()
                try:
                    st = d.stat()
                except OSError:
                    continue
                out.append((str(d.relative_to(root)), st.st_mtime_ns))
                if depth >= 4:
                    continue
                try:
                    for child in sorted(d.iterdir()):
                        if child.is_dir():
                            stack.append((child, depth + 1))
                        elif child.suffix.lower() in (".csv", ".json"):
                            try:
                                cs = child.stat()
                                out.append((str(child.relative_to(root)), cs.st_mtime_ns, cs.st_size))
                            except OSError:
                                pass
                except OSError:
                    continue
        except OSError:
            return ("error", str(root))
        return tuple(sorted(out))

    def _scan(self, cfg: dict, force: bool = False) -> dict:
        key = cfg["id"]
        now = time.time()
        sig = self._fingerprint(cfg)
        with self._lock:
            ent = self._cache.get(key)
            if ent and ent["root"] == cfg["root"] and ent.get("sig") == sig and not force:
                ent["t"] = now
                return ent
        entry: dict = {"root": cfg["root"], "t": now, "sig": sig, "index": None, "summary": None, "error": None, "cfg": cfg}
        root = Path(cfg["root"])
        if not root.exists() or not root.is_dir():
            entry["error"] = "missing_root"
        else:
            try:
                if str(cfg.get("format", "mrnet")).lower() == "mura":
                    index = load_mura_index(cfg)
                    summary = summarize_mura_index(index)
                else:
                    index = load_dataset_index(cfg, full_integrity=False)
                    summary = summarize_index(index)
                if not summary.get("preprocessing_preview"):
                    summary["preprocessing_preview"] = self._preprocessing_defaults()
                entry["index"] = index
                entry["summary"] = summary
            except DatasetError as exc:
                entry["error"] = str(exc)
            except Exception as exc:  # never crash the server because a dataset directory is odd
                entry["error"] = f"{type(exc).__name__}: {exc}"
        with self._lock:
            self._cache[key] = entry
        return entry

    def invalidate(self, dataset_id: str | None = None) -> None:
        with self._lock:
            if dataset_id is None:
                self._cache.clear()
            else:
                self._cache.pop(dataset_id, None)

    def refresh(self, dataset_id: str) -> dict:
        """Explicit re-scan of one dataset after an authorized change (ignores the cache)."""
        cfg = self.get_config(dataset_id)
        if cfg is None:
            raise APIError(404, "not_found", f"Dataset '{dataset_id}' was not found.")
        self.invalidate(dataset_id)
        ent = self._scan(cfg, force=True)
        available = ent["summary"] is not None
        status = "available" if available else ("not_available" if ent["error"] == "missing_root" else "error")
        return {"dataset_id": dataset_id, "refreshed": True, "available": available, "status": status, "error": ent["error"]}

    def get_index(self, dataset_id: str) -> tuple[object | None, dict]:
        cfg = self.get_config(dataset_id)
        if cfg is None:
            raise APIError(404, "not_found", f"Dataset '{dataset_id}' was not found.")
        ent = self._scan(cfg)
        return ent["index"], cfg

    # ------------------------------------------------------------------ cards
    def _card(self, cfg: dict) -> dict:
        ent = self._scan(cfg)
        summary = ent["summary"]
        error = ent["error"]
        available = summary is not None
        public_demo = bool(cfg.get("public_demo"))
        synthetic = bool(cfg.get("synthetic"))
        if available:
            access = "public_demo" if public_demo else "restricted_local"
            status = "available"
        elif error == "missing_root":
            access = "public_demo" if public_demo else "registration_required"
            status = "not_available"
        else:
            access = "public_demo" if public_demo else "registration_required"
            status = "error"
        if status == "not_available":
            src = cfg.get("source") or {}
            where = src.get("page") or src.get("name") or "the data owners"
            status_message = (
                f"Dataset files were not found at {cfg['root']}. Request access from {where}, follow the data use agreement, "
                "and place the extracted files at that path. The platform never downloads restricted data or accepts agreements on your behalf."
            )
        elif status == "error":
            status_message = f"Dataset could not be loaded: {error}"
        else:
            status_message = None
        if available:
            counts = {
                "total_exams": summary["total_exams"],
                "labeled_exams": sum(s["n_labeled"] for s in summary["splits"].values()),
                "splits": {k: v["n_exams"] for k, v in summary["splits"].items()},
            }
            integ = summary["integrity"]
            integrity = {
                "files_ok": integ["files_ok"],
                "files_missing": integ["files_missing"],
                "files_malformed": integ["files_malformed"],
                "full_content_check": integ["full_content_check"],
            }
            disjoint = bool((summary.get("disjointness") or {}).get("disjoint"))
            pp = summary.get("preprocessing_preview")
        else:
            counts = {"total_exams": 0, "labeled_exams": 0, "splits": {}}
            integrity = {"files_ok": 0, "files_missing": 0, "files_malformed": 0, "full_content_check": False}
            disjoint = None
            pp = None
        return {
            "id": cfg["id"],
            "name": cfg["name"],
            "version": str(cfg["version"]),
            "modality": cfg.get("modality", "MRI"),
            "anatomy": cfg.get("anatomy", "knee"),
            "planes": list(cfg["planes"]),
            "labels": list(cfg["labels"]),
            "label_display": cfg.get("label_display") or {},
            "synthetic": synthetic,
            "public_demo": public_demo,
            "status": status,
            "access": access,
            "restricted": not public_demo,
            "access_note": ACCESS_NOTES[access],
            "status_message": status_message,
            "description": cfg.get("description", ""),
            "notes": cfg.get("notes", ""),
            "license": cfg.get("license") or {},
            "source": cfg.get("source") or {},
            "reference_metrics": cfg.get("reference_metrics") or {},
            "counts": counts,
            "integrity": integrity,
            "disjoint": disjoint,
            "summary_available": available,
            "preprocessing_preview": pp,
        }

    def list_cards(self) -> list[dict]:
        return [self._card(cfg) for cfg in self.configs()]

    def get_card(self, dataset_id: str) -> dict | None:
        cfg = self.get_config(dataset_id)
        return self._card(cfg) if cfg else None

    # ------------------------------------------------------------------ summary
    def summary(self, dataset_id: str, research_access: bool, include_exams: bool = True) -> dict:
        cfg = self.get_config(dataset_id)
        if cfg is None:
            raise APIError(404, "not_found", f"Dataset '{dataset_id}' was not found.")
        public_demo = bool(cfg.get("public_demo"))
        ent = self._scan(cfg)
        summary = ent["summary"]
        index = ent["index"]
        if summary is None:
            # A dataset that is not present locally reveals nothing sensitive: return the public card-style message.
            status = "not_available" if ent["error"] == "missing_root" else "error"
            card = self._card(cfg)
            return {
                "dataset_id": cfg["id"],
                "name": cfg["name"],
                "version": str(cfg["version"]),
                "available": False,
                "status": status,
                "access": card["access"],
                "synthetic": bool(cfg.get("synthetic")),
                "public_demo": public_demo,
                "message": card["status_message"],
                "description": cfg.get("description", ""),
                "notes": cfg.get("notes", ""),
                "license": cfg.get("license") or {},
                "source": cfg.get("source") or {},
                "reference_metrics": cfg.get("reference_metrics") or {},
            }
        if not public_demo and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Dataset '{dataset_id}' is a restricted research dataset. Data access requires the authorized local research environment or a research token.",
            )
        payload = dict(summary)
        payload.update(
            {
                "available": True,
                "status": "available",
                "access": "public_demo" if public_demo else "restricted_local",
                "restricted": not public_demo,
                "exams": (
                    (mura_exam_rows(index) if str(cfg.get("format", "mrnet")).lower() == "mura" else exam_rows(index))
                    if (include_exams and index is not None)
                    else []
                ),
                "exams_note": "Per-exam table for authorized research use; no pixel data or patient identifiers are included."
                if include_exams
                else None,
            }
        )
        return payload
