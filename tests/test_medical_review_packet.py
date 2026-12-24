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
    counts = {kind: sum(1 for r in rows if r["item_type"] == kind) for kind in ("reference_image", "reference_stack", "anatomy_entry", "lesson")}
    assert counts == {"reference_image": 17, "reference_stack": 2, "anatomy_entry": 54, "lesson": 12}
    assert len(rows) == 85
    assert all(r["review_status"] == "not_reviewed" for r in rows)
    assert all(r["reviewer_name"] == "" and r["reviewer_qualifications"] == "" and r["review_date"] == "" for r in rows)
    assert all(r["content_version"] == "1.0.0" for r in rows)
    assert len({r["item_id"] for r in rows}) == 85
    assert list(rows[0].keys()) == packet.CSV_COLUMNS


def test_generated_files_match_the_generator_and_each_other():
    rows, counts = packet.build_rows()
    markdown = packet.build_markdown(rows, counts)
    csv_text = packet.build_csv(rows)
    assert packet.DOCS_OUT.read_text(encoding="utf-8") == markdown
    assert packet.PUBLIC_MD.read_text(encoding="utf-8") == markdown
    assert packet.PUBLIC_CSV.read_text(encoding="utf-8") == csv_text
    assert counts == {"reference_images": 17, "reference_stacks": 2, "anatomy_entries": 54, "lessons": 12, "total": 85}


def test_packet_states_honest_scope_and_no_invented_review():
    text = packet.PUBLIC_MD.read_text(encoding="utf-8")
    for needle in (
        "No content has qualified medical review yet",
        "19 public reference selections",
        "15 (13 CC0 1.0",
        "2 unmodified single knee slices",
        "14 of 15 prioritized regions",
        "Reference only: Skull and jaw",
        "not a diagnostic system",
        "No reviewer, qualification, endorsement or affiliation is invented",
    ):
        assert needle in text
    # Current counts must be present; stale counts must not.
    for stale in ("13 X-rays", "36 of 54", "13 of 15", "cervical spine and skull and jaw"):
        assert stale not in text


def test_public_copy_is_shipped_in_static_build():
    out = ROOT / "public-demo" / "education-build" / "review"
    assert (out / "orthoscope-medical-review-packet.md").read_text(encoding="utf-8") == packet.PUBLIC_MD.read_text(encoding="utf-8")
    assert (out / "orthoscope-review-register.csv").read_text(encoding="utf-8") == packet.PUBLIC_CSV.read_text(encoding="utf-8")
