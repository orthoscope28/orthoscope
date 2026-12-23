"""CSV cell hardening: stop spreadsheet programs from treating a cell as a formula.

A cell that starts with = + - @ TAB or CR can run as a formula in common spreadsheet
programs. Plain numbers (for example -0.123) stay untouched.
"""
from __future__ import annotations

import re
from typing import Any

_NUMERIC = re.compile(r"^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?%?$")
_DANGEROUS_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: Any) -> Any:
    """Return a safe CSV cell value. Numbers and booleans keep their type."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return value
    s = str(value)
    stripped = s.lstrip()
    if stripped and stripped[0] in _DANGEROUS_PREFIXES and not _NUMERIC.match(stripped):
        return "'" + s
    return s


def sanitize_row(row: dict, columns: list[str]) -> dict:
    return {k: sanitize_csv_cell(row.get(k)) for k in columns}
