#!/usr/bin/env python3
"""Generate the public medical-review packet and review register (2.0, second pass).

Reads the already-verified public reference metadata, case data, volume
metadata, draft-outline metadata, anatomy education notes and lesson catalog.
It never marks anything as reviewed: every row stays "not_reviewed" until a
qualified human reviewer records a real review.

Outputs:
  docs/medical-review-packet.md
  frontend/public/review/orthoscope-medical-review-packet.md
  frontend/public/review/orthoscope-review-register.csv
"""
from __future__ import annotations

import collections
import csv
import io
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE_DATA = ROOT / "frontend" / "lib" / "referenceImagesData.json"
CASES_DATA = ROOT / "frontend" / "lib" / "casesData.json"
VOLUMES_DATA = ROOT / "frontend" / "lib" / "volumes.json"
ANNOTATIONS_DATA = ROOT / "frontend" / "lib" / "annotations.json"
ANATOMY_CONFIG = ROOT / "configs" / "anatomy.json"
ANATOMY_EDUCATION = ROOT / "frontend" / "lib" / "anatomyEducation.json"
LESSONS_TS = ROOT / "frontend" / "lib" / "lessons.data.ts"
DOCS_OUT = ROOT / "docs" / "medical-review-packet.md"
PUBLIC_DIR = ROOT / "frontend" / "public" / "review"
PUBLIC_MD = PUBLIC_DIR / "orthoscope-medical-review-packet.md"
PUBLIC_CSV = PUBLIC_DIR / "orthoscope-review-register.csv"

CONTENT_VERSION = "2.0.0"
CONTENT_DATE = "2026-12-29"
EXPECTED_LESSONS = 18
CSV_COLUMNS = [
    "item_type",
    "item_id",
    "title",
    "content_version",
    "source_or_route",
    "licence_or_status",
    "review_status",
    "reviewer_name",
    "reviewer_qualifications",
    "review_date",
    "decision",
    "corrections",
    "notes",
]
REVIEW_STATUS = "not_reviewed"


def load_lessons() -> list[dict[str, str]]:
    text = LESSONS_TS.read_text(encoding="utf-8")
    pattern = re.compile(
        r'id:\s*"([a-z_]+)",\s*\n\s*order:\s*(\d+),\s*\n\s*title:\s*"([^"]+)",\s*\n\s*shortTitle:\s*"[^"]+",\s*\n\s*level:\s*"([^"]+)",\s*\n\s*minutes:\s*(\d+)'
    )
    lessons: list[dict[str, str]] = []
    for match in pattern.finditer(text):
        lessons.append(
            {
                "id": match.group(1),
                "order": match.group(2),
                "title": match.group(3),
                "level": match.group(4),
                "minutes": match.group(5),
            }
        )
    lessons.sort(key=lambda item: int(item["order"]))
    if len(lessons) != EXPECTED_LESSONS:
        raise RuntimeError(f"Expected {EXPECTED_LESSONS} lessons, found {len(lessons)}")
    return lessons


def _row(
    item_type: str,
    item_id: str,
    title: str,
    source_or_route: str,
    licence_or_status: str,
    notes: str,
) -> dict[str, str]:
    return {
        "item_type": item_type,
        "item_id": item_id,
        "title": title,
        "content_version": CONTENT_VERSION,
        "source_or_route": source_or_route,
        "licence_or_status": licence_or_status,
        "review_status": REVIEW_STATUS,
        "reviewer_name": "",
        "reviewer_qualifications": "",
        "review_date": "",
        "decision": "",
        "corrections": "",
        "notes": notes,
    }


def build_rows() -> tuple[list[dict[str, str]], dict[str, int]]:
    reference = json.loads(REFERENCE_DATA.read_text(encoding="utf-8"))
    cases = json.loads(CASES_DATA.read_text(encoding="utf-8"))
    volumes = json.loads(VOLUMES_DATA.read_text(encoding="utf-8"))
    annotations = json.loads(ANNOTATIONS_DATA.read_text(encoding="utf-8"))
    anatomy = json.loads(ANATOMY_CONFIG.read_text(encoding="utf-8"))
    education = json.loads(ANATOMY_EDUCATION.read_text(encoding="utf-8"))
    entries = education["entries"]
    lessons = load_lessons()

    rows: list[dict[str, str]] = []
    for image in reference["images"]:
        rows.append(
            _row(
                "reference_image",
                image["id"],
                f'{image["title"]} — {image["subtitle"]} ({image["modality"]}, {image["region"]})',
                f'/reference?image={image["id"]} | {image["sourcePage"]}',
                f'{image["license"]} | {image["author"]} | {image["attribution"]}',
                "Check caption, view label, description, caveat and broad structure links. Not a radiological annotation.",
            )
        )
    for stack in reference["stacks"]:
        rows.append(
            _row(
                "reference_stack",
                stack["id"],
                f'{stack["title"]} — {stack["subtitle"]} (CT, {stack["sliceCount"]} sampled slices)',
                f'/reference?stack={stack["id"]} | {stack["sourcePage"]}',
                f'{stack["license"]} | {stack["author"]} | {stack["attribution"]}',
                "Check caption, sampling note, description, caveat and broad structure links across the 40-slice sample.",
            )
        )

    for image_id, image_annotations in annotations["images"].items():
        structures = image_annotations.get("structures", [])
        rows.append(
            _row(
                "draft_annotation",
                f"outline:{image_id}",
                f'{image_annotations.get("title", image_id)} — {len(structures)} draft outlines',
                f"/explore?image={image_id} | frontend/lib/annotations.json",
                "Project draft outlines; unreviewed; not medically reviewed",
                "Check every outline name, boundary and registry link. Outlines are AI-assisted or manual traces, not expert annotations. Marked as draft in the UI.",
            )
        )

    for volume in volumes["volumes"]:
        labels = len(volume["structures"])
        extra = f', {len(volume.get("meshKeys", []))} requested 3D surfaces' if volume.get("meshes") else ""
        rows.append(
            _row(
                "volume",
                volume["id"],
                f'{volume["title"]} ({volume["modality"]}, {labels} dataset labels{extra})',
                f'/explore?volume={volume["id"]} | {volume["sourceUrl"]}',
                f'{volume["license"]} | {volume["author"]} | automatic dataset segmentation',
                "Check structure names, label grouping, colours, default window and that the 'automatic dataset segmentation, not medically reviewed' text stays visible. Labels are not expert annotations.",
            )
        )

    for case in cases["cases"]:
        rows.append(
            _row(
                "case",
                case["id"],
                f'{case["title"]} ({case["region"]}; {len(case["imageIds"])} images)',
                f'/cases#{case["id"]} | {"; ".join(case["imageIds"])}',
                "Wikimedia Commons source files; " + case["disclosure"],
                "Check title, summary, findings, points to notice, image pairing, disclosure and that 'not medically reviewed' is shown. Kept separate from normal-anatomy references.",
            )
        )

    names = {item["id"]: item for item in anatomy["structures"]}
    for structure_id in names:
        entry = entries.get(structure_id, {})
        title = f'{names[structure_id]["name"]} — {entry.get("common_name", "")}'.strip(" —")
        rows.append(
            _row(
                "anatomy_entry",
                structure_id,
                title,
                f"/anatomy?structure={structure_id} | configs/anatomy.json + frontend/lib/anatomyEducation.json",
                "Project text; educational summary; not medically reviewed",
                "Check name, common name, location, function, articulations, biomechanics, imaging note, activity and references.",
            )
        )

    for lesson in lessons:
        rows.append(
            _row(
                "lesson",
                lesson["id"],
                f'{lesson["title"]} ({lesson["level"]}, {lesson["minutes"]} min)',
                f'/learn#{lesson["id"]} | frontend/lib/lessons.data.ts',
                "Project text and interactive activity; educational use; not medically reviewed",
                "Check explanation, activity steps, quiz wording, correct answer, feedback, success note and references.",
            )
        )

    counts = {
        "reference_images": len(reference["images"]),
        "reference_stacks": len(reference["stacks"]),
        "draft_annotations": len(annotations["images"]),
        "volumes": len(volumes["volumes"]),
        "cases": len(cases["cases"]),
        "anatomy_entries": len(names),
        "lessons": len(lessons),
        "total": len(rows),
    }
    return rows, counts


def build_markdown(rows: list[dict[str, str]], counts: dict[str, int]) -> str:
    reference_rows = [r for r in rows if r["item_type"] in ("reference_image", "reference_stack")]
    volume_rows = [r for r in rows if r["item_type"] == "volume"]
    case_rows = [r for r in rows if r["item_type"] == "case"]
    draft_rows = [r for r in rows if r["item_type"] == "draft_annotation"]
    anatomy_rows = [r for r in rows if r["item_type"] == "anatomy_entry"]
    lesson_rows = [r for r in rows if r["item_type"] == "lesson"]

    ref_images = [r for r in rows if r["item_type"] == "reference_image"]
    xrays = [r for r in ref_images if "(X-ray," in r["title"]]
    mris = [r for r in ref_images if "(MRI," in r["title"]]
    cts = [r for r in ref_images if "(CT," in r["title"]]
    licences = collections.Counter(r["licence_or_status"].split(" | ")[0] for r in ref_images)
    xray_licences = collections.Counter(r["licence_or_status"].split(" | ")[0] for r in xrays)
    mri_licences = collections.Counter(r["licence_or_status"].split(" | ")[0] for r in mris)
    levels = collections.Counter()
    for row in lesson_rows:
        match = re.search(r" \((Beginner|Intermediate|Advanced),", row["title"])
        if match:
            levels[match.group(1)] += 1

    lines: list[str] = []
    add = lines.append
    add("# OrthoScope Medical Review Packet")
    add("")
    add(f"Content version: {CONTENT_VERSION} · Prepared: {CONTENT_DATE} · Route: `/educators#review-packet`")
    add("")
    add("## Current review status")
    add("")
    add("**No content has qualified medical review yet.** Every item in the register has `review_status = not_reviewed`. No reviewer, qualification, endorsement or affiliation is invented.")
    add("")
    add("| Content | Items | Review status |")
    add("| --- | ---: | --- |")
    add(f"| Public reference single images ({len(xrays)} X-rays, {len(mris)} MRI slices, {len(cts)} CT slices) | {len(ref_images)} | Not reviewed |")
    add(f"| Sampled CT stacks (40 slices each) | {sum(1 for r in reference_rows if r['item_type'] == 'reference_stack')} | Not reviewed |")
    add(f"| Labelled volumes (automatic dataset segmentations) | {counts['volumes']} | Not reviewed |")
    add(f"| Documented pathology cases | {counts['cases']} | Not reviewed |")
    add(f"| Draft outline sets on X-rays | {counts['draft_annotations']} | Not reviewed |")
    add(f"| Anatomy Explorer entries and education notes | {counts['anatomy_entries']} | Not reviewed |")
    add(f"| Interactive lessons | {counts['lessons']} | Not reviewed |")
    add(f"| **Total** | **{counts['total']}** | **Not reviewed** |")
    add("")
    add("Download the editable register: [`orthoscope-review-register.csv`](/review/orthoscope-review-register.csv).")
    add("")
    add("## What OrthoScope is and is not")
    add("")
    add("- Independent education and research initiative created by Cole Kim.")
    add("- Not a medical device, not a diagnostic system and not clinical decision support.")
    add("- The 3 model exams are computer-generated synthetic knee MRI phantoms. Their heatmaps and metrics check software behaviour only and are not clinical evidence.")
    add("- Public reference images are normal-anatomy examples from Wikimedia Commons. They are not DICOM, have no measurements, no model output and no disease labels.")
    add("- Documented pathology cases are public Commons files whose source pages describe the finding. They are teaching examples, kept apart from normal-anatomy references, not a diagnostic case library.")
    add("- Volume labels are the source dataset's automatic segmentations (TotalSegmentator). They are not expert annotations and have not been checked by a clinician for this release. 3D surfaces are simplified teaching aids.")
    add("- Draft outlines on X-rays are AI-assisted or manual traces by the project. They are unreviewed and may be incomplete or offset.")
    add("- The private atlas is excluded from the public build and is not part of this packet.")
    add("")
    add("## Coverage at this version")
    add("")
    add(f"- {len(ref_images) + counts['reference_stacks']} public reference selections: {len(ref_images)} single images and {counts['reference_stacks']} sampled CT stacks (80 axial slices total).")
    add(
        f"- X-rays: {len(xrays)} (CC0 1.0: {xray_licences.get('CC0 1.0', 0)}; CC BY-SA 4.0: {xray_licences.get('CC BY-SA 4.0', 0)}; "
        f"public domain US medical imaging: {xray_licences.get('Public domain (US medical imaging)', 0) + xray_licences.get('Public domain (US medical imaging, VRT permission)', 0)}; "
        f"public domain historical print: {xray_licences.get('Public domain', 0)}; CC BY 4.0: {xray_licences.get('CC BY 4.0', 0)}). "
        "The 3 public-domain US medical-imaging views are from UC San Diego Health (Wikimedia VRT ticket 2018030210000886)."
    )
    add(
        f"- MRI slices: {len(mris)} ({mri_licences.get('CC BY-SA 4.0', 0)} CC BY-SA 4.0, {mri_licences.get('CC BY-SA 3.0', 0)} CC BY-SA 3.0): two knee, two brain and two shoulder labrum variants."
    )
    add(f"- CT slices: {len(cts)} single head CT slices, CC0 1.0.")
    add("- CT stacks: 2 by Mikael Häggström, M.D., CC0 1.0 (chest 40 of 118 slices; abdomen/pelvis 40 of 320 slices).")
    add(
        "- Labelled volumes: 2 from TotalSegmentator, CC BY 4.0: CT torso (case s0147, 70 dataset labels, 12 simplified 3D surfaces) and spine MRI (case s0666, 10 dataset labels, 15 sagittal slices, exact sequence weighting not stated by the source)."
    )
    add(f"- Documented cases: {counts['cases']} cases with 21 images from Wikimedia Commons (CC0 1.0, CC BY-SA 3.0 or CC BY-SA 4.0).")
    add(f"- Draft outlines: {sum(int(re.search(r'(\d+) draft outlines', r['title']).group(1)) for r in draft_rows)} outlines on {counts['draft_annotations']} X-rays (knee AP, knee lateral, hand dorsoplantar).")
    add("- Anatomy: 54 entries; 41 have a viewable example; 13 are reference only.")
    add("- Regions: 15 of 15 prioritized regions have at least one viewable image, labelled volume or documented case. No region is reference only.")
    add(
        f"- Lessons: {counts['lessons']} ({levels.get('Beginner', 0)} beginner, {levels.get('Intermediate', 0)} intermediate, {levels.get('Advanced', 0)} advanced), each with an interactive activity and a knowledge check."
    )
    add("")
    add("## How to review")
    add("")
    add("1. Open the item through the route in the register or the table below.")
    add("2. Check the caption, view label, licence, description, caveat and broad structure links against the source page and standard anatomy references.")
    add("3. Do not treat broad structure links, dataset labels or draft outlines as verified radiological annotations, measurements or findings.")
    add("4. For volumes, check structure names, grouping, colours and default window; do not mark automatic dataset labels as expert annotations without independent verification.")
    add("5. Record your name, qualifications, review date and one decision per item in the CSV: `approved`, `corrections_required`, or `reject`.")
    add("6. Write concrete corrections in `corrections`. Keep the content version and note the date.")
    add("7. Do not edit the public build directly. Send the completed CSV back through the channel where you received this packet, or use the feedback page and say that a review register is available.")
    add("")
    add("Recommended reviewer background: a qualified radiologist, radiology educator, anatomist or licensed clinician with relevant musculoskeletal imaging experience. OrthoScope does not claim any reviewer until one has agreed in writing and completed a review.")
    add("")
    add("## Reference images and CT stacks")
    add("")
    add("| ID | Item | Source and licence | Status |")
    add("| --- | --- | --- | --- |")
    for row in reference_rows:
        licence = row["licence_or_status"].split(" | ")[0]
        add(f"| `{row['item_id']}` | {row['title']} | Wikimedia Commons; {licence} | Not reviewed |")
    add("")
    add("## Labelled volumes")
    add("")
    add("| ID | Volume | Source and licence | Status |")
    add("| --- | --- | --- | --- |")
    for row in volume_rows:
        licence = row["licence_or_status"].split(" | ")[0]
        source = row["source_or_route"].split(" | ")[-1]
        add(f"| `{row['item_id']}` | {row['title']} | {source}; {licence}; automatic dataset segmentation | Not reviewed |")
    add("")
    add("## Documented pathology cases")
    add("")
    add("| ID | Case | Region | Status |")
    add("| --- | --- | --- | --- |")
    for row in case_rows:
        region = row["title"].rsplit("(", 1)[-1].split(";")[0]
        title = row["title"].rsplit(" (", 1)[0]
        add(f"| `{row['item_id']}` | {title} | {region} | Not reviewed |")
    add("")
    add("## Draft outline sets")
    add("")
    add("| ID | Image | Outlines | Status |")
    add("| --- | --- | ---: | --- |")
    for row in draft_rows:
        image_ref = row["item_id"].split(":", 1)[1]
        title = row["title"].rsplit(" — ", 1)[0]
        count = re.search(r"(\d+) draft outlines", row["title"]).group(1)
        add(f"| `{image_ref}` | {title} | {count} | Not reviewed |")
    add("")
    add("## Anatomy entries")
    add("")
    add("| ID | Entry | Status |")
    add("| --- | --- | --- |")
    for row in anatomy_rows:
        add(f"| `{row['item_id']}` | {row['title']} | Not reviewed |")
    add("")
    add("## Lessons")
    add("")
    add("| ID | Lesson | Level | Status |")
    add("| --- | --- | --- | --- |")
    for row in lesson_rows:
        title = row["title"]
        match = re.search(r" \((Beginner|Intermediate|Advanced),", title)
        level = match.group(1) if match else ""
        short_title = title.split(" (")[0]
        add(f"| `{row['item_id']}` | {short_title} | {level} | Not reviewed |")
    add("")
    add("## Out of scope for this packet")
    add("")
    add("- Diagnostic interpretation, clinical validation, reader-study performance and treatment advice.")
    add("- Treating automatic dataset labels, draft outlines or 3D surfaces as reviewed annotations or measurements.")
    add("- The private owner-preview atlas, restricted datasets (MRNet, MURA, VerSe, FracAtlas, GRAZPEDWRI-DX and others) and any real patient records.")
    add("- Synthetic model metrics and heatmaps: these are explained in `/about#methods` and `/compare` and are not clinical claims.")
    add("- Endorsement or marketing use of a reviewer's name. Written permission is required before naming any reviewer publicly.")
    add("")
    add("## Files")
    add("")
    add("- This packet: `/review/orthoscope-medical-review-packet.md`")
    add("- Review register: `/review/orthoscope-review-register.csv`")
    add("- Reference image provenance: `docs/reference-images.md` (source repository)")
    add("- Dataset permission tracker: `docs/dataset-permissions.md` (source repository)")
    add("")
    return "\n".join(lines)


def build_csv(rows: list[dict[str, str]]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS, lineterminator="\n")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return buffer.getvalue()


def main() -> int:
    rows, counts = build_rows()
    markdown = build_markdown(rows, counts)
    csv_text = build_csv(rows)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_OUT.write_text(markdown, encoding="utf-8")
    PUBLIC_MD.write_text(markdown, encoding="utf-8")
    PUBLIC_CSV.write_text(csv_text, encoding="utf-8")
    print(
        f"review packet rows={counts['total']} reference={counts['reference_images']}+{counts['reference_stacks']} "
        f"volumes={counts['volumes']} cases={counts['cases']} drafts={counts['draft_annotations']} "
        f"anatomy={counts['anatomy_entries']} lessons={counts['lessons']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
