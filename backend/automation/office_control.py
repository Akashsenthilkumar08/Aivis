"""
backend/automation/office_control.py — Honest Microsoft Office capability & document export helpers.
"""

from __future__ import annotations

import importlib.util
from typing import Dict


def get_office_capabilities() -> Dict[str, bool]:
    return {
        "pywin32": bool(importlib.util.find_spec("win32com")),
        "python_docx": bool(importlib.util.find_spec("docx")),
        "openpyxl": bool(importlib.util.find_spec("openpyxl")),
        "python_pptx": bool(importlib.util.find_spec("pptx")),
    }
