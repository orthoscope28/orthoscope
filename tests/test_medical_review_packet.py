"""Tests for the generated medical-review packet and editable review register."""
from __future__ import annotations

import csv
import io
from pathlib import Path

from scripts import build_review_packet as packet

ROOT = Path(__file__).resolve().parents[1]


def _read_rows() -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(packet.PUBLIC_CSV.read_text(encoding="utf-8"))))


def test_register_has_every_public_item_and_none_reviewed():
    rows = _read_rows()
    counts = {
        kind: sum(1 for r in rows if r["item_type"] == kind)
        for kind in ("reference_image", "reference_stack", "draft_annotation", "volume", "case", "anatomy_entry", "lesson")
    }
    assert counts == {
        "reference_image": 42,
        "reference_stack": 2,
        "draft_annotation": 13,
        "volume": 2,
        "case": 19,
        "anatomy_entry": 54,
        "lesson": 24,
    }
    assert len(rows) == 156
    assert all(r["review_status"] == "unreviewed" for r in rows)
    assert "license_or_status" in rows[0] and "review_history" in rows[0]
    annotation_rows = [r for r in rows if r["item_type"] == "draft_annotation"]
    assert sum("landmark points" in r["title"] for r in annotation_rows) == 10
    assert sum(r["title"].endswith("draft outlines") for r in annotation_rows) == 3
    assert all(r["reviewer_name"] == "" and r["reviewer_qualifications"] == "" and r["review_date"] == "" for r in rows)
    assert all(r["content_version"] == "2.0.0" for r in rows)
    assert len({(r["item_type"], r["item_id"]) for r in rows}) == 156
    assert list(rows[0].keys()) == packet.CSV_COLUMNS


def test_generated_files_match_the_generator_and_each_other():
    rows, counts = packet.build_rows()
    markdown = packet.build_markdown(rows, counts)
    csv_text = packet.build_csv(rows)
    assert packet.DOCS_OUT.read_text(encoding="utf-8") == markdown
    assert packet.PUBLIC_MD.read_text(encoding="utf-8") == markdown
    assert packet.PUBLIC_CSV.read_text(encoding="utf-8") == csv_text
    assert counts == {
        "anatomy_viewable": 53,
        "reference_images": 42,
        "reference_stacks": 2,
        "draft_annotations": 13,
        "draft_outline_instances": 22,
        "draft_landmark_instances": 92,
        "volumes": 2,
        "volume_labels": 80,
        "volume_meshes": 12,
        "cases": 19,
        "case_images": 27,
        "anatomy_entries": 54,
        "lessons": 24,
        "total": 156,
    }
    summary = packet.SUMMARY_OUT.read_text(encoding="utf-8")
    assert '"total": 156' in summary
    assert '"workflowStates"' in summary


def test_packet_states_honest_scope_and_no_invented_review():
    text = packet.PUBLIC_MD.read_text(encoding="utf-8")
    for needle in (
        "No content has qualified medical review yet",
        "44 public reference selections",
        "X-rays: 33 (CC0 1.0: 21; CC BY-SA 4.0: 6; CC BY-SA 3.0: 1",
        "MRI slices: 6 (4 CC BY-SA 4.0, 2 CC BY-SA 3.0)",
        "Labeled volumes: 2 from TotalSegmentator",
        "Documented cases: 19 cases with 27 images",
        "Draft annotations: 22 outlines and 92 landmark points on 13 images",
        "15 of 15 prioritized regions",
        "Lessons: 24 (11 beginner, 9 intermediate, 4 advanced)",
        "automatic dataset segmentation",
        "not a diagnostic system",
        "No reviewer, qualification, endorsement or affiliation is invented",
        "Medical review workflow",
        "awaiting_review",
        "changes_requested",
        "superseded",
        "Grouping rule",
        "156",
    ):
        assert needle in text
    # Current counts must be present; stale counts must not.
    for stale in ("not_reviewed", "240", "41 have a viewable", "13 cases with 21 images", "Draft outlines: 22 outlines on 3 X-rays", "18 lessons", "Reference only: Skull and jaw"):
        assert stale not in text


def test_public_copy_is_shipped_in_static_build():
    out = ROOT / "public-demo" / "education-build" / "review"
    assert (out / "orthoscope-medical-review-packet.md").read_text(encoding="utf-8") == packet.PUBLIC_MD.read_text(encoding="utf-8")
    assert (out / "orthoscope-review-register.csv").read_text(encoding="utf-8") == packet.PUBLIC_CSV.read_text(encoding="utf-8")
