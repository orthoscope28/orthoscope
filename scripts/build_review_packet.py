#!/usr/bin/env python3
"""Generate the public medical-review packet and review register (2.0 release candidate).

Reads the already-verified public reference metadata, case data, volume
metadata, draft-outline metadata, anatomy education notes and lesson catalog.
It never marks anything as reviewed: every row starts as "unreviewed" until a
qualified human reviewer records a real review. The workflow states, review
history column and instructions support an exportable reviewer workflow.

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
SUMMARY_OUT = ROOT / "frontend" / "lib" / "reviewRegisterSummary.json"
PUBLIC_DIR = ROOT / "frontend" / "public" / "review"
PUBLIC_MD = PUBLIC_DIR / "orthoscope-medical-review-packet.md"
PUBLIC_CSV = PUBLIC_DIR / "orthoscope-review-register.csv"

CONTENT_VERSION = "2.0.0"
CONTENT_DATE = "2026-12-29"
EXPECTED_LESSONS = 24
CSV_COLUMNS = [
    "item_type",
    "item_id",
    "title",
    "content_version",
    "source_or_route",
    "license_or_status",
    "review_status",
    "reviewer_name",
    "reviewer_qualifications",
    "review_date",
    "decision",
    "corrections",
    "notes",
    "review_history",
]
REVIEW_STATUS = "unreviewed"
WORKFLOW_STATES = ["unreviewed", "awaiting_review", "changes_requested", "revised", "reviewed", "superseded"]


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
        "license_or_status": licence_or_status,
        "review_status": REVIEW_STATUS,
        "reviewer_name": "",
        "reviewer_qualifications": "",
        "review_date": "",
        "decision": "",
        "corrections": "",
        "notes": notes,
        "review_history": "",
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

    ref_by_id = {image["id"]: image for image in reference["images"]}
    for image_id, image_annotations in annotations["images"].items():
        structures = image_annotations.get("structures", [])
        outlines = [item for item in structures if item.get("kind", "outline") != "landmark"]
        landmarks = [item for item in structures if item.get("kind") == "landmark"]
        ref_image = ref_by_id.get(image_id, {})
        region_slug = re.sub(r"[^a-z0-9]+", "-", str(ref_image.get("region", "")).lower()).strip("-")
        route = f"/explore?region={region_slug}&image={image_id}" if region_slug else f"/explore?image={image_id}"
        if landmarks and outlines:
            kind_label = f"{len(outlines)} draft outlines and {len(landmarks)} draft landmark points"
            check = "Check every outline boundary, landmark point position, structure name, display side and registry link. Both outlines and point landmarks are draft, unreviewed teaching aids."
        elif landmarks:
            kind_label = f"{len(landmarks)} draft landmark points"
            check = "Check every landmark point position, structure name, display side (left/right where stated) and registry link. Landmark points mark one location, not an anatomical boundary. Draft and unreviewed."
        else:
            kind_label = f"{len(outlines)} draft outlines"
            check = "Check every outline boundary, structure name and registry link. Outlines are AI-assisted or manual traces, not expert annotations. Draft and unreviewed."
        rows.append(
            _row(
                "draft_annotation",
                f"annotation:{image_id}",
                f'{image_annotations.get("sourceLabel") or image_annotations.get("title", image_id)} — {kind_label}',
                f"{route} | frontend/lib/annotations.json",
                "Project draft outlines / landmark points; unreviewed; not medically reviewed",
                check,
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
                "Check structure names, label grouping, colors, default window and that the 'automatic dataset segmentation, not medically reviewed' text stays visible. Labels are not expert annotations.",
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

    viewable_ids = set()
    for image in reference["images"]:
        viewable_ids.update(image.get("structures", []))
    for stack in reference["stacks"]:
        viewable_ids.update(stack.get("structures", []))
    for image_annotations in annotations["images"].values():
        viewable_ids.update(item.get("registryId", "") for item in image_annotations.get("structures", []))
    for volume in volumes["volumes"]:
        for item in volume.get("structures", []):
            key = item.get("key", "")
            viewable_ids.add(key)
            viewable_ids.add(re.sub(r"_(left|right)$", "", key))
            viewable_ids.add(re.sub(r"_(left|right)(?=_)", "", key))
    for item in anatomy["structures"]:
        if item.get("example_cases"):
            viewable_ids.add(item.get("id", ""))
    anatomy_viewable = sum(1 for structure_id in names if structure_id in viewable_ids)
    counts = {
        "anatomy_viewable": anatomy_viewable,
        "reference_images": len(reference["images"]),
        "reference_stacks": len(reference["stacks"]),
        "draft_annotations": len(annotations["images"]),
        "draft_outline_instances": sum(
            1 for image in annotations["images"].values() for item in image.get("structures", []) if item.get("kind", "outline") != "landmark"
        ),
        "draft_landmark_instances": sum(
            1 for image in annotations["images"].values() for item in image.get("structures", []) if item.get("kind") == "landmark"
        ),
        "volumes": len(volumes["volumes"]),
        "volume_labels": sum(len(volume["structures"]) for volume in volumes["volumes"]),
        "volume_meshes": sum(len(volume.get("meshKeys", [])) for volume in volumes["volumes"]),
        "cases": len(cases["cases"]),
        "case_images": sum(len(case["imageIds"]) for case in cases["cases"]),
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
    anatomy_viewable = counts.get("anatomy_viewable", 0)
    xrays = [r for r in ref_images if "(X-ray," in r["title"]]
    mris = [r for r in ref_images if "(MRI," in r["title"]]
    cts = [r for r in ref_images if "(CT," in r["title"]]
    licences = collections.Counter(r["license_or_status"].split(" | ")[0] for r in ref_images)
    xray_licences = collections.Counter(r["license_or_status"].split(" | ")[0] for r in xrays)
    mri_licences = collections.Counter(r["license_or_status"].split(" | ")[0] for r in mris)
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
    add("**No content has qualified medical review yet.** Every item in the register has `review_status = unreviewed`. No reviewer, qualification, endorsement or affiliation is invented. Only an authorized qualified reviewer can change a row to `reviewed`.")
    add("")
    add("| Content | Items | Review status |")
    add("| --- | ---: | --- |")
    add(f"| Public reference single images ({len(xrays)} X-rays, {len(mris)} MRI slices, {len(cts)} CT slices) | {len(ref_images)} | Not reviewed |")
    add(f"| Sampled CT stacks (40 slices each) | {sum(1 for r in reference_rows if r['item_type'] == 'reference_stack')} | Not reviewed |")
    add(f"| Labeled volumes (automatic dataset segmentations) | {counts['volumes']} | Not reviewed |")
    add(f"| Documented pathology cases | {counts['cases']} | Not reviewed |")
    add(f"| Draft annotation sets on images (outlines and landmark points) | {counts['draft_annotations']} | Not reviewed |")
    add(f"| Anatomy Explorer entries and education notes | {counts['anatomy_entries']} | Not reviewed |")
    add(f"| Interactive lessons | {counts['lessons']} | Not reviewed |")
    add(f"| **Total** | **{counts['total']}** | **Not reviewed** |")
    add("")
    add("Download the editable register: [`orthoscope-review-register.csv`](/review/orthoscope-review-register.csv).")
    add("")
    add("Grouping rule: one register row is one reviewable item, not one image pixel or one label instance. A single draft annotation row therefore covers every outline or landmark point on that image (for example, 10 landmark points on the lateral cervical spine X-ray are one reviewable item). A lesson row covers its explanation, activity, quiz and references. A volume row covers all dataset labels and surfaces in that volume. The count in the register is therefore smaller than the total number of label instances; both numbers are reported separately.")
    add("")
    add("## Medical review workflow")
    add("")
    add("| State | Meaning | Who can set it |")
    add("| --- | --- | --- |")
    add("| `unreviewed` | No review has been recorded for this content version. | Default state |")
    add("| `awaiting_review` | The owner has sent the item to a qualified reviewer and is waiting for a decision. | Owner or coordinator |")
    add("| `changes_requested` | A reviewer requested corrections and listed them in `corrections`. | Authorized reviewer |")
    add("| `revised` | The owner or author changed the content in response; it needs re-review. | Owner or author |")
    add("| `reviewed` | A qualified, authorized reviewer checked this content version and recorded a decision in `decision`, `review_date` and `reviewer_qualifications`. | Authorized qualified reviewer only |")
    add("| `superseded` | A newer content version replaced this item; the earlier record is kept, not deleted. | Owner or coordinator |")
    add("")
    add("- Changing content creates a new `content_version`. Copy the old row into `review_history` (date, version, state, reviewer, decision) and reset `review_status` to `revised` or `unreviewed`; never silently overwrite a review.")
    add("- `decision` values are `approved`, `corrections_required`, `rejected` or blank. `reviewed` requires a non-empty reviewer name or initials, qualifications and review date; the project owner will verify these before any content changes state.")
    add("- Names and qualifications are private in the working register unless the reviewer gives written permission to publish them. No review is automatic, inferred from source licenses, or conferred by feedback.")
    add("- The register can be completed in a spreadsheet and returned through the channel that sent the packet. No reviewer account or login is required, and no patient data belongs in the register.")
    add("")
    add("## What OrthoScope is and is not")
    add("")
    add("- Independent education and research initiative created by Cole Kim.")
    add("- Not a medical device, not a diagnostic system and not clinical decision support.")
    add("- The 3 model exams are computer-generated synthetic knee MRI phantoms. Their heatmaps and metrics check software behavior only and are not clinical evidence.")
    add("- Public reference images are normal-anatomy examples from Wikimedia Commons. They are not DICOM, have no measurements, no model output and no disease labels.")
    add("- Documented pathology cases are public Commons files whose source pages describe the finding. They are teaching examples, kept apart from normal-anatomy references, not a diagnostic case library.")
    add("- Volume labels are the source dataset's automatic segmentations (TotalSegmentator). They are not expert annotations and have not been checked by a clinician for this release. 3D surfaces are simplified teaching aids.")
    add("- Draft outlines are AI-assisted or manual traces by the project. Draft landmark points are manually placed single-location markers using the source image and standard anatomy. Both are unreviewed and may be incomplete or offset from the true anatomy.")
    add("- The private atlas is excluded from the public build and is not part of this packet.")
    add("")
    add("## Coverage at this version")
    add("")
    add(f"- {len(ref_images) + counts['reference_stacks']} public reference selections: {len(ref_images)} single images and {counts['reference_stacks']} sampled CT stacks (80 axial slices total).")
    add(
        f"- X-rays: {len(xrays)} (CC0 1.0: {xray_licences.get('CC0 1.0', 0)}; CC BY-SA 4.0: {xray_licences.get('CC BY-SA 4.0', 0)}; CC BY-SA 3.0: {xray_licences.get('CC BY-SA 3.0', 0)}; "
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
        "- Labeled volumes: 2 from TotalSegmentator, CC BY 4.0: CT torso (case s0147, 70 dataset labels, 12 simplified 3D surfaces) and spine MRI (case s0666, 10 dataset labels, 15 sagittal slices, exact sequence weighting not stated by the source)."
    )
    add(f"- Documented cases: {counts['cases']} cases with {counts['case_images']} images from Wikimedia Commons (CC0 1.0, CC BY-SA 3.0 or CC BY-SA 4.0, plus any public-domain items listed in the register).")
    add(
        f"- Draft annotations: {counts['draft_outline_instances']} outlines and {counts['draft_landmark_instances']} landmark points on {counts['draft_annotations']} images "
        f"({counts['draft_outline_instances'] + counts['draft_landmark_instances']} annotation instances). Every outline and landmark is unreviewed."
    )
    add(f"- Labeled volumes: {counts['volume_labels']} dataset label instances and {counts['volume_meshes']} simplified 3D surfaces.")
    add(f"- Anatomy: {counts['anatomy_entries']} entries; {anatomy_viewable} have a viewable example (reference image, annotated landmark/outline, documented case, volume label or simulated exercise); {counts['anatomy_entries'] - anatomy_viewable} {'is' if counts['anatomy_entries'] - anatomy_viewable == 1 else 'are'} reference only.")
    add("- Regions: 15 of 15 prioritized regions have at least one viewable image, labeled volume or documented case. No region is reference only.")
    add(
        f"- Lessons: {counts['lessons']} ({levels.get('Beginner', 0)} beginner, {levels.get('Intermediate', 0)} intermediate, {levels.get('Advanced', 0)} advanced), each with an interactive activity and a knowledge check."
    )
    add("")
    add("## How to review")
    add("")
    add("1. Open the item through the route in the register or the table below.")
    add("2. Check the caption, view label, license, description, caveat and structure links against the source page and standard anatomy references.")
    add("3. For draft annotations, check the outline boundary or landmark point position, the structure name, left/right laterality where given, and whether a landmark point is on the intended structure. Do not treat landmarks as anatomical boundaries.")
    add("4. For volumes, check structure names, grouping, colors and default window; do not mark automatic dataset labels as expert annotations without independent verification.")
    add("5. For lessons, check explanations, activity steps, quiz wording, the correct answer, feedback, success note and references.")
    add("6. Record your initials or name, qualifications, review date, content version and one decision per row in the CSV: `approved`, `corrections_required`, `rejected`, or leave blank if still unreviewed. Set `review_status` to `reviewed` only when you have completed the check, or to `changes_requested` when corrections are needed.")
    add("7. Write concrete corrections in `corrections`. Keep the content version and note the date. If a row already has a review record, append to `review_history` instead of overwriting it.")
    add("8. Do not edit the public build directly. Send the completed CSV back through the channel where you received this packet, or use the feedback page and say that a review register is available.")
    add("")
    add("Recommended reviewer background: a qualified radiologist, radiology educator, anatomist or licensed clinician with relevant musculoskeletal imaging experience. OrthoScope does not claim any reviewer until one has agreed in writing and completed a review.")
    add("")
    add("## Reference images and CT stacks")
    add("")
    add("| ID | Item | Source and license | Status |")
    add("| --- | --- | --- | --- |")
    for row in reference_rows:
        licence = row["license_or_status"].split(" | ")[0]
        add(f"| `{row['item_id']}` | {row['title']} | Wikimedia Commons; {licence} | Not reviewed |")
    add("")
    add("## Labeled volumes")
    add("")
    add("| ID | Volume | Source and license | Status |")
    add("| --- | --- | --- | --- |")
    for row in volume_rows:
        licence = row["license_or_status"].split(" | ")[0]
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
    add("## Draft annotation sets")
    add("")
    add("| ID | Image | Draft annotations | Status |")
    add("| --- | --- | --- | --- |")
    for row in draft_rows:
        image_ref = row["item_id"].split(":", 1)[1]
        title = row["title"].rsplit(" — ", 1)[0]
        detail = row["title"].rsplit(" — ", 1)[1]
        add(f"| `{image_ref}` | {title} | {detail} | Not reviewed |")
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
    add("- Treating automatic dataset labels, draft outlines, draft landmark points or 3D surfaces as reviewed annotations or measurements.")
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
    summary = {
        "contentVersion": CONTENT_VERSION,
        "prepared": CONTENT_DATE,
        "total": counts["total"],
        "groups": {
            "referenceImages": counts["reference_images"],
            "referenceStacks": counts["reference_stacks"],
            "draftAnnotationSets": counts["draft_annotations"],
            "volumes": counts["volumes"],
            "cases": counts["cases"],
            "anatomyEntries": counts["anatomy_entries"],
            "lessons": counts["lessons"],
        },
        "workflowStates": WORKFLOW_STATES,
    }
    SUMMARY_OUT.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(
        f"review packet rows={counts['total']} reference={counts['reference_images']}+{counts['reference_stacks']} "
        f"volumes={counts['volumes']} cases={counts['cases']} annotations={counts['draft_annotations']} "
        f"anatomy={counts['anatomy_entries']} lessons={counts['lessons']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
