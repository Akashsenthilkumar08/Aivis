"""
backend/automation/windows_control.py — Windows 10/11 application & UI automation wrapper.
Uses allowlisted app names and gracefully reports missing optional libraries.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
from typing import Dict

ALLOWED_APPS: Dict[str, str] = {
    "notepad": "notepad.exe",
    "explorer": "explorer.exe",
    "calculator": "calc.exe",
    "vscode": "code",
    "chrome": r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "edge": r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "word": "winword.exe",
    "excel": "excel.exe",
    "powerpoint": "powerpnt.exe",
    "settings": "ms-settings:",
}


def launch_allowed_app(app_key: str) -> Dict[str, object]:
    key = app_key.strip().lower()
    target = ALLOWED_APPS.get(key)
    if not target:
        return {"launched": False, "app": app_key, "error": f"App '{app_key}' is not in the allowlist."}
    if sys.platform != "win32":
        return {"launched": False, "app": key, "error": "Windows desktop launch requires Windows 10/11."}
    try:
        if target.startswith("ms-"):
            subprocess.Popen(["cmd", "/c", "start", "", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            resolved = target if shutil.which(target) or "\\" in target else target
            subprocess.Popen([resolved], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return {"launched": True, "app": key, "target": target}
    except Exception as exc:
        return {"launched": False, "app": key, "error": str(exc)}


def get_automation_capabilities() -> Dict[str, bool]:
    import importlib.util

    return {
        "windows_platform": sys.platform == "win32",
        "pyautogui": bool(importlib.util.find_spec("pyautogui")),
        "pywinauto": bool(importlib.util.find_spec("pywinauto")),
        "pywin32": bool(importlib.util.find_spec("win32com")),
    }
