#!/usr/bin/env python3
"""Generate the public medical-review packet and review register.

Reads the already-verified public reference metadata, anatomy education notes
and lesson catalog. It never marks anything as reviewed: every row stays
"not_reviewed" until a qualified human reviewer records a real review.

Outputs:
  docs/medical-review-packet.md
  frontend/public/review/orthoscope-medical-review-packet.md
  frontend/public/review/orthoscope-review-register.csv
"""
from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE_DATA = ROOT / "frontend" / "lib" / "referenceImagesData.json"
ANATOMY_CONFIG = ROOT / "configs" / "anatomy.json"
ANATOMY_EDUCATION = ROOT / "frontend" / "lib" / "anatomyEducation.json"
LESSONS_TS = ROOT / "frontend" / "lib" / "lessons.data.ts"
DOCS_OUT = ROOT / "docs" / "medical-review-packet.md"
PUBLIC_DIR = ROOT / "frontend" / "public" / "review"
PUBLIC_MD = PUBLIC_DIR / "orthoscope-medical-review-packet.md"
PUBLIC_CSV = PUBLIC_DIR / "orthoscope-review-register.csv"

CONTENT_VERSION = "1.0.0"
CONTENT_DATE = "2026-12-23"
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
    if len(lessons) != 12:
        raise RuntimeError(f"Expected 12 lessons, found {len(lessons)}")
    return lessons


def build_rows() -> tuple[list[dict[str, str]], dict[str, int]]:
    reference = json.loads(REFERENCE_DATA.read_text(encoding="utf-8"))
    anatomy = json.loads(ANATOMY_CONFIG.read_text(encoding="utf-8"))
    education = json.loads(ANATOMY_EDUCATION.read_text(encoding="utf-8"))
    entries = education["entries"]
    lessons = load_lessons()

    rows: list[dict[str, str]] = []
    for image in reference["images"]:
        rows.append(
            {
                "item_type": "reference_image",
                "item_id": image["id"],
                "title": f'{image["title"]} — {image["subtitle"]} ({image["modality"]}, {image["region"]})',
                "content_version": CONTENT_VERSION,
                "source_or_route": f'/reference?image={image["id"]} | {image["sourcePage"]}',
                "licence_or_status": f'{image["license"]} | {image["author"]} | {image["attribution"]}',
                "review_status": REVIEW_STATUS,
                "reviewer_name": "",
                "reviewer_qualifications": "",
                "review_date": "",
                "decision": "",
                "corrections": "",
                "notes": "Check caption, view label, description, caveat and broad structure links. Not a radiological annotation.",
            }
        )
    for stack in reference["stacks"]:
        rows.append(
            {
                "item_type": "reference_stack",
                "item_id": stack["id"],
                "title": f'{stack["title"]} — {stack["subtitle"]} (CT, {stack["sliceCount"]} sampled slices)',
                "content_version": CONTENT_VERSION,
                "source_or_route": f'/reference?stack={stack["id"]} | {stack["sourcePage"]}',
                "licence_or_status": f'{stack["license"]} | {stack["author"]} | {stack["attribution"]}',
                "review_status": REVIEW_STATUS,
                "reviewer_name": "",
                "reviewer_qualifications": "",
                "review_date": "",
                "decision": "",
                "corrections": "",
                "notes": "Check caption, sampling note, description, caveat and broad structure links across the 40-slice sample.",
            }
        )

    names = {item["id"]: item for item in anatomy["structures"]}
    for structure_id in names:
        entry = entries.get(structure_id, {})
        title = f'{names[structure_id]["name"]} — {entry.get("common_name", "")}'.strip(" —")
        rows.append(
            {
                "item_type": "anatomy_entry",
                "item_id": structure_id,
                "title": title,
                "content_version": CONTENT_VERSION,
                "source_or_route": f'/anatomy?structure={structure_id} | configs/anatomy.json + frontend/lib/anatomyEducation.json',
                "licence_or_status": "Project text; educational summary; not medically reviewed",
                "review_status": REVIEW_STATUS,
                "reviewer_name": "",
                "reviewer_qualifications": "",
                "review_date": "",
                "decision": "",
                "corrections": "",
                "notes": "Check name, common name, location, function, articulations, biomechanics, imaging note, activity and references.",
            }
        )

    for lesson in lessons:
        rows.append(
            {
                "item_type": "lesson",
                "item_id": lesson["id"],
                "title": f'{lesson["title"]} ({lesson["level"]}, {lesson["minutes"]} min)',
                "content_version": CONTENT_VERSION,
                "source_or_route": f'/learn#{lesson["id"]} | frontend/lib/lessons.data.ts',
                "licence_or_status": "Project text and interactive activity; educational use; not medically reviewed",
                "review_status": REVIEW_STATUS,
                "reviewer_name": "",
                "reviewer_qualifications": "",
                "review_date": "",
                "decision": "",
                "corrections": "",
                "notes": "Check explanation, activity steps, quiz wording, correct answer, feedback, success note and references.",
            }
        )

    counts = {
        "reference_images": len(reference["images"]),
        "reference_stacks": len(reference["stacks"]),
        "anatomy_entries": len(names),
        "lessons": len(lessons),
        "total": len(rows),
    }
    return rows, counts


def build_markdown(rows: list[dict[str, str]], counts: dict[str, int]) -> str:
    reference_rows = [r for r in rows if r["item_type"] in ("reference_image", "reference_stack")]
    anatomy_rows = [r for r in rows if r["item_type"] == "anatomy_entry"]
    lesson_rows = [r for r in rows if r["item_type"] == "lesson"]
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
    add(f"| Public reference single images (15 X-rays + 2 knee MRI slices) | {sum(1 for r in reference_rows if r['item_type'] == 'reference_image')} | Not reviewed |")
    add(f"| Sampled CT stacks (40 slices each) | {sum(1 for r in reference_rows if r['item_type'] == 'reference_stack')} | Not reviewed |")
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
    add("- The private atlas is excluded from the public build and is not part of this packet.")
    add("")
    add("## Coverage at this version")
    add("")
    add("- 19 public reference selections: 17 single images and 2 sampled CT stacks (80 axial slices total).")
    add("- X-rays: 15 (13 CC0 1.0 by Mikael Häggström, M.D.; 2 cervical spine views in the public domain under US medical-imaging rules, Wikimedia VRT ticket 2018030210000886, UC San Diego Health via Bonepit).")
    add("- MRI: 2 unmodified single knee slices by Ptrump16, CC BY-SA 4.0.")
    add("- CT stacks: 2 by Mikael Häggström, M.D., CC0 1.0 (chest 40 of 118 slices; abdomen/pelvis 40 of 320 slices).")
    add("- Anatomy: 54 entries; 38 have a viewable example; 16 are reference only.")
    add("- Regions: 14 of 15 prioritized regions have a viewable image. Reference only: Skull and jaw.")
    add("- Lessons: 12 (4 beginner, 4 intermediate, 4 advanced), each with an interactive activity and a knowledge check.")
    add("")
    add("## How to review")
    add("")
    add("1. Open the item through the route in the register or the table below.")
    add("2. Check the caption, view label, licence, description, caveat and broad structure links against the source page and standard anatomy references.")
    add("3. Do not treat broad structure links as radiological annotations, measurements or findings.")
    add("4. Record your name, qualifications, review date and one decision per item in the CSV: `approved`, `corrections_required`, or `reject`.")
    add("5. Write concrete corrections in `corrections`. Keep the content version and note the date.")
    add("6. Do not edit the public build directly. Send the completed CSV back through the channel where you received this packet, or use the feedback page and say that a review register is available.")
    add("")
    add("Recommended reviewer background: a qualified radiologist, radiology educator, anatomist or licensed clinician with relevant musculoskeletal imaging experience. OrthoScope does not claim any reviewer until one has agreed in writing and completed a review.")
    add("")
    add("## Reference images and CT stacks")
    add("")
    add("| ID | Item | Source and licence | Status |")
    add("| --- | --- | --- | --- |")
    for row in reference_rows:
        licence = row["licence_or_status"].split(" | ")[0]
        source = "Wikimedia Commons"
        add(f"| `{row['item_id']}` | {row['title']} | {source}; {licence} | Not reviewed |")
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
    print(f"review packet rows={counts['total']} reference={counts['reference_images']}+{counts['reference_stacks']} anatomy={counts['anatomy_entries']} lessons={counts['lessons']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
