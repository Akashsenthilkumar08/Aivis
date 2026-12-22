"""
backend/automation/browser_control.py — Safe Playwright/browser launch helpers.
"""

from __future__ import annotations

import importlib.util
from typing import Dict


def get_browser_capabilities() -> Dict[str, bool]:
    return {"playwright": bool(importlib.util.find_spec("playwright"))}


def validate_navigation_url(url: str) -> Dict[str, object]:
    cleaned = (url or "").strip()
    if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
        return {"ok": False, "error": "Only http:// and https:// URLs are allowed."}
    return {"ok": True, "url": cleaned}
