"""
backend/automation/screenshot_manager.py — Screenshot capability check and workspace save helper.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Dict

from backend.security.tool_validator import ToolValidator


def can_capture_screenshot() -> bool:
    return bool(importlib.util.find_spec("PIL")) and bool(importlib.util.find_spec("pyautogui"))


def capture_screenshot_to(output_path: str | Path, validator: ToolValidator | None = None) -> Dict[str, object]:
    v = validator or ToolValidator()
    safe = v.validate_path(output_path)
    if not can_capture_screenshot():
        return {
            "captured": False,
            "path": str(safe),
            "error": "Screenshot libraries (pyautogui + pillow) are not installed. Run: pip install pyautogui pillow",
        }
    import pyautogui  # type: ignore

    safe.parent.mkdir(parents=True, exist_ok=True)
    img = pyautogui.screenshot()
    img.save(str(safe))
    return {"captured": True, "path": str(safe), "size_bytes": safe.stat().st_size}
