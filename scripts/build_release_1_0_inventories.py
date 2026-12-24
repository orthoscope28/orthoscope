#!/usr/bin/env python3
"""Generate the OrthoScope 1.0 inventory tables from repository data.

Outputs (all under docs/):
  release-1.0-coverage-matrix.csv     54 anatomy structures and their public examples
  release-1.0-region-coverage.csv     15 prioritized regions
  release-1.0-imaging-inventory.csv   19 public reference selections
  release-1.0-imaging-files.csv       99 reference files with bytes and SHA-256
  release-1.0-licence-register.csv    19 reference selections and licence evidence
  release-1.0-lesson-inventory.csv    12 lessons with quiz and activity counts

Reads only public data: frontend/lib/referenceImagesData.json,
frontend/lib/anatomyEducation.json, configs/imaging_availability.json, the
public-build anatomy asset, the reference image files and lessons.data.ts.
"""
from __future__ import annotations

import csv
import glob
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
REF_DATA = json.loads((ROOT / "frontend/lib/referenceImagesData.json").read_text(encoding="utf-8"))
ANATOMY = json.loads((ROOT / "frontend/lib/anatomyEducation.json").read_text(encoding="utf-8"))
AVAIL = json.loads((ROOT / "configs/imaging_availability.json").read_text(encoding="utf-8"))
PUBLIC_REF = ROOT / "frontend/public/reference-images"
BUILD_REF = ROOT / "public-demo/education-build/reference-images"


def write_csv(name: str, fieldnames: list[str], rows: list[dict[str, object]]) -> None:
    with (DOCS / name).open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in fieldnames})
    print(f"wrote docs/{name} ({len(rows)} rows)")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def load_synthetic_examples() -> dict[str, list[str]]:
    files = sorted(glob.glob(str(ROOT / "public-demo/education-build/education-data/assets/anatomy-anatomy-*.json")))
    if not files:
        raise SystemExit("public-build anatomy asset not found; build the static site first")
    data = json.loads(Path(files[0]).read_text(encoding="utf-8"))
    out: dict[str, list[str]] = {}
    for structure in data.get("structures", []):
        cases = [str(c.get("exam_id") or c.get("case_id")) for c in (structure.get("example_cases") or []) if c.get("synthetic", True)]
        if cases:
            out[structure["id"]] = cases
    return out


def licence_basis(item: dict) -> tuple[str, str]:
    licence = item.get("license", "")
    if licence == "Public domain (US medical imaging)":
        return (
            "Public domain under US medical-imaging rules; Wikimedia VRT ticket 2018030210000886; Public Domain Mark 1.0",
            "Public Domain Mark link recorded; VRT ticket recorded in metadata (no separate local text file)",
        )
    if licence == "CC0 1.0":
        return ("CC0 1.0 public-domain dedication; licence verified through the Wikimedia Commons API before download", "/reference-images/licenses/CC0-1.0.txt")
    if licence == "CC BY-SA 4.0":
        return ("CC BY-SA 4.0; unmodified copy; share-alike applies to the image", "/reference-images/licenses/CC-BY-SA-4.0.txt")
    return (licence, "")


def main() -> int:
    stacks = REF_DATA["stacks"]
    images = REF_DATA["images"]
    selections: list[tuple[str, dict]] = [("ct_stack", s) for s in stacks] + [("single_image", i) for i in images]

    structures: dict[str, list[str]] = {}
    for kind, item in selections:
        for sid in item.get("structures", []):
            structures.setdefault(sid, []).append(item["id"])
    synthetic = load_synthetic_examples()
    region_membership: dict[str, list[dict]] = {}
    for region in AVAIL["regions"]:
        for sid in region["structure_ids"]:
            region_membership.setdefault(sid, []).append(region)

    # 1. Coverage matrix
    cov_rows: list[dict[str, object]] = []
    for sid, edu in ANATOMY["entries"].items():
        regions = region_membership.get(sid, [])
        refs = structures.get(sid, [])
        knee = synthetic.get(sid, [])
        viewable = bool(refs or knee)
        cov_rows.append(
            {
                "structure_id": sid,
                "common_name": edu["common_name"],
                "region_ids": "; ".join(r["id"] for r in regions) or "unassigned",
                "region_names": "; ".join(r["name"] for r in regions) or "Unassigned (not in a prioritized region)",
                "synthetic_knee_mri_examples": len(knee),
                "synthetic_knee_exam_ids": "; ".join(knee),
                "public_reference_image_count": len(refs),
                "public_reference_selections": "; ".join(refs),
                "viewable_example": "yes" if viewable else "no",
                "status": "viewable (reference image or synthetic knee example)" if viewable else "reference only - no viewable example",
                "public_notes": edu.get("imaging_examples", ""),
            }
        )
    write_csv(
        "release-1.0-coverage-matrix.csv",
        ["structure_id", "common_name", "region_ids", "region_names", "synthetic_knee_mri_examples", "synthetic_knee_exam_ids", "public_reference_image_count", "public_reference_selections", "viewable_example", "status", "public_notes"],
        cov_rows,
    )

    # 2. Region coverage
    region_rows: list[dict[str, object]] = []
    for region in AVAIL["regions"]:
        with_ref = [sid for sid in region["structure_ids"] if structures.get(sid)]
        with_view = [sid for sid in region["structure_ids"] if structures.get(sid) or synthetic.get(sid)]
        region_rows.append(
            {
                "priority": region["priority"],
                "region_id": region["id"],
                "region_name": region["name"],
                "viewable_in_public_build": "yes" if region["available"] else "no",
                "modality_summary": region.get("modality") or "none public",
                "category": region.get("category") or "reference_only",
                "structure_count": len(region["structure_ids"]),
                "structures_with_public_reference": len(with_ref),
                "structures_with_viewable_example": len(with_view),
                "selections_with_any_mapped_region_structure": "; ".join(sorted({rid for sid in region["structure_ids"] for rid in structures.get(sid, [])})),
                "public_note": region.get("detail", ""),
            }
        )
    write_csv(
        "release-1.0-region-coverage.csv",
        ["priority", "region_id", "region_name", "viewable_in_public_build", "modality_summary", "category", "structure_count", "structures_with_public_reference", "structures_with_viewable_example", "selections_with_any_mapped_region_structure", "public_note"],
        region_rows,
    )

    # 3. Imaging inventory
    inv_rows: list[dict[str, object]] = []
    file_rows: list[dict[str, object]] = []
    for kind, item in selections:
        if kind == "ct_stack":
            paths = [PUBLIC_REF / p.replace("/reference-images/", "") for p in item["slices"]]
            total_bytes = sum(p.stat().st_size for p in paths)
            file_pattern = f"/reference-images/stacks/{item['id']}/slice-01.jpg .. slice-{len(paths):02d}.jpg"
            view_path = f"/reference/?stack={item['id']}"
            source_slice_numbers = ";".join(str(n) for n in item.get("sourceSliceNumbers", []))
            source_slices_total = item.get("sourceSlicesTotal", "")
            original_url = ""
            for idx, path in enumerate(paths, start=1):
                rel = path.relative_to(PUBLIC_REF).as_posix()
                file_rows.append({"relative_path": rel, "kind": "ct_slice", "selection_id": item["id"], "slice": idx, "bytes": path.stat().st_size, "sha256": sha256_file(path), "present_in_build": "yes" if (BUILD_REF / rel).is_file() and (BUILD_REF / rel).stat().st_size == path.stat().st_size else "no"})
        else:
            rel = item["file"].replace("/reference-images/", "")
            path = PUBLIC_REF / rel
            total_bytes = path.stat().st_size
            file_pattern = item["file"]
            view_path = f"/reference/?image={item['id']}"
            source_slice_numbers = ""
            source_slices_total = ""
            original_url = item.get("originalUrl", "")
            file_rows.append({"relative_path": rel, "kind": item["modality"].lower(), "selection_id": item["id"], "slice": 1, "bytes": path.stat().st_size, "sha256": sha256_file(path), "present_in_build": "yes" if (BUILD_REF / rel).is_file() and (BUILD_REF / rel).stat().st_size == path.stat().st_size else "no"})
        inv_rows.append(
            {
                "selection_id": item["id"],
                "kind": "ct_stack" if kind == "ct_stack" else "single_image",
                "title": item["title"],
                "subtitle": item["subtitle"],
                "region": item["region"],
                "modality": item["modality"],
                "author": item["author"],
                "licence": item["license"],
                "width_px": item["width"],
                "height_px": item["height"],
                "slice_count": len(item["slices"]) if kind == "ct_stack" else 1,
                "file_count": len(paths) if kind == "ct_stack" else 1,
                "total_bytes": total_bytes,
                "file_pattern": file_pattern,
                "source_slices_total": source_slices_total,
                "source_slice_numbers": source_slice_numbers,
                "view_path": view_path,
                "source_page": item["sourcePage"],
                "source_file": item["sourceFile"],
                "original_url": original_url,
                "changes": item["changes"],
                "mapped_structure_ids": "; ".join(item.get("structures", [])),
                "caveat": item.get("note", ""),
            }
        )
    write_csv(
        "release-1.0-imaging-inventory.csv",
        ["selection_id", "kind", "title", "subtitle", "region", "modality", "author", "licence", "width_px", "height_px", "slice_count", "file_count", "total_bytes", "file_pattern", "source_slices_total", "source_slice_numbers", "view_path", "source_page", "source_file", "original_url", "changes", "mapped_structure_ids", "caveat"],
        inv_rows,
    )

    # 4. All reference files (assets + licence texts)
    for path in sorted((PUBLIC_REF / "licenses").glob("*")):
        rel = path.relative_to(PUBLIC_REF).as_posix()
        file_rows.append({"relative_path": rel, "kind": "licence_text", "selection_id": "licence_text", "slice": "", "bytes": path.stat().st_size, "sha256": sha256_file(path), "present_in_build": "yes" if (BUILD_REF / rel).is_file() and (BUILD_REF / rel).stat().st_size == path.stat().st_size else "no"})
    file_rows.sort(key=lambda r: str(r["relative_path"]))
    write_csv("release-1.0-imaging-files.csv", ["relative_path", "kind", "selection_id", "slice", "bytes", "sha256", "present_in_build"], file_rows)

    # 5. Licence register
    lic_rows: list[dict[str, object]] = []
    for kind, item in selections:
        basis, local_text = licence_basis(item)
        lic_rows.append(
            {
                "selection_id": item["id"],
                "kind": "ct_stack" if kind == "ct_stack" else "single_image",
                "title": f"{item['title']} - {item['subtitle']}",
                "author": item["author"],
                "licence": item["license"],
                "licence_url": item["licenseUrl"],
                "licence_basis": basis,
                "attribution": item["attribution"],
                "source_page": item["sourcePage"],
                "source_file": item["sourceFile"],
                "original_url": item.get("originalUrl", ""),
                "changes": item["changes"],
                "local_licence_text": local_text,
                "review_status": "not_medically_reviewed",
            }
        )
    write_csv(
        "release-1.0-licence-register.csv",
        ["selection_id", "kind", "title", "author", "licence", "licence_url", "licence_basis", "attribution", "source_page", "source_file", "original_url", "changes", "local_licence_text", "review_status"],
        lic_rows,
    )

    # 6. Lesson inventory
    source = (ROOT / "frontend/lib/lessons.data.ts").read_text(encoding="utf-8")
    blocks = re.split(r'\n  \{\n    id: "', source)[1:]
    lesson_rows: list[dict[str, object]] = []
    for block in blocks:
        lid = block.split('"', 1)[0]

        def grab(key: str, pattern: str = r'"([^"]*)"') -> str:
            m = re.search(r"\n    " + key + r":\s*" + pattern, block)
            return m.group(1) if m else ""

        objective = re.search(r'\n    objective:\s*\n?\s*"([^"]*)"', block)
        opts = re.search(r"options: \[(.*?)\n      \],", block, re.S)
        steps = re.search(r"activitySteps: \[(.*?)\n    \],", block, re.S)
        refs = re.search(r"\n    references: \[(.*?)\n    \],", block, re.S)
        lesson_rows.append(
            {
                "order": int(grab("order", r"(\d+)")),
                "lesson_id": lid,
                "title": grab("title"),
                "short_title": grab("shortTitle"),
                "level": grab("level"),
                "minutes": int(grab("minutes", r"(\d+)")),
                "quiz_questions": 1,
                "quiz_options": len(re.findall(r'\{ id: "', opts.group(1))) if opts else 0,
                "activity_steps": len(re.findall(r'^\s+"', steps.group(1), re.M)) if steps else 0,
                "references": len(re.findall(r"label:", refs.group(1))) if refs else 0,
                "deep_link": f"/learn/#{lid}",
                "objective": objective.group(1) if objective else "",
            }
        )
    lesson_rows.sort(key=lambda r: int(r["order"]))
    write_csv(
        "release-1.0-lesson-inventory.csv",
        ["order", "lesson_id", "title", "short_title", "level", "minutes", "quiz_questions", "quiz_options", "activity_steps", "references", "deep_link", "objective"],
        lesson_rows,
    )

    # Summary for the report / checks
    viewable = [r for r in cov_rows if r["viewable_example"] == "yes"]
    ref_only = [r for r in cov_rows if r["viewable_example"] == "no"]
    print(f"structures: {len(cov_rows)}, viewable: {len(viewable)}, reference_only: {len(ref_only)}")
    print("reference_only:", ", ".join(f"{r['common_name']} ({r['structure_id']})" for r in ref_only))
    print(f"regions viewable: {sum(1 for r in region_rows if r['viewable_in_public_build'] == 'yes')}/{len(region_rows)}")
    print(f"selections: {len(inv_rows)}; files: {len(file_rows)}; bytes: {sum(int(f['bytes']) for f in file_rows)}; all in build: {all(f['present_in_build'] == 'yes' for f in file_rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
