"""
browser_session_manager.py — Dedicated, user-approved isolated Chrome/Edge profile manager.

Security rules:
- Only uses dedicated, isolated profiles explicitly created/approved for AIVIS.
- Never extracts passwords or cookies from unrelated browser profiles.
- Never bypasses MFA, CAPTCHA, or authentication challenges.
- Strictly isolates profiles by user_id.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional


@dataclass
class ApprovedBrowserProfile:
    id: str
    user_id: str
    label: str
    browser: str  # "chrome" | "edge"
    profile_dir: str
    approved_domains: List[str] = field(default_factory=list)
    session_status: str = "unverified"  # unverified | active | expired | auth_required


def find_browser_executable(browser: str) -> Optional[str]:
    b = browser.lower().strip()
    if sys.platform == "win32":
        candidates = {
            "chrome": [
                r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            ],
            "edge": [
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            ],
        }.get(b, [])
        for path in candidates:
            if os.path.exists(path):
                return path
    return shutil.which("google-chrome" if b == "chrome" else "microsoft-edge")


class BrowserSessionManager:
    def __init__(self, base_dir: Optional[str | Path] = None):
        self._base_dir = Path(base_dir) if base_dir else Path.home() / ".aivis-profiles"
        self._profiles: Dict[str, ApprovedBrowserProfile] = {}

    def register_profile(
        self,
        user_id: str,
        label: str,
        browser: str = "chrome",
        approved_domains: Optional[List[str]] = None,
    ) -> ApprovedBrowserProfile:
        b = browser.lower().strip()
        if b not in {"chrome", "edge"}:
            raise ValueError("Only 'chrome' and 'edge' profiles are supported.")
        profile_id = str(uuid.uuid4())
        safe_user = "".join(c for c in user_id if c.isalnum() or c in "-_")
        profile_dir = self._base_dir / safe_user / profile_id
        profile_dir.mkdir(parents=True, exist_ok=True)
        record = ApprovedBrowserProfile(
            id=profile_id,
            user_id=user_id,
            label=label.strip() or f"{b.title()} Profile",
            browser=b,
            profile_dir=str(profile_dir),
            approved_domains=[d.lower().strip() for d in (approved_domains or []) if d.strip()],
        )
        self._profiles[profile_id] = record
        return record

    def list_profiles(self, user_id: str) -> List[ApprovedBrowserProfile]:
        return [p for p in self._profiles.values() if p.user_id == user_id]

    def get_owned_profile(self, user_id: str, profile_id: str) -> ApprovedBrowserProfile:
        profile = self._profiles.get(profile_id)
        if not profile or profile.user_id != user_id:
            raise PermissionError("Access denied: browser profile does not belong to this user.")
        return profile

    def open_url(self, user_id: str, profile_id: str, url: str) -> dict:
        profile = self.get_owned_profile(user_id, profile_id)
        if not (url.startswith("https://") or url.startswith("http://")):
            raise ValueError("Only http:// and https:// URLs are permitted.")
        exe = find_browser_executable(profile.browser)
        if not exe:
            return {
                "launched": False,
                "reason": f"{profile.browser.title()} executable not found on this host.",
                "profile_id": profile.id,
            }
        subprocess.Popen(
            [exe, f"--user-data-dir={profile.profile_dir}", "--no-first-run", url],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return {
            "launched": True,
            "profile_id": profile.id,
            "browser": profile.browser,
            "url": url,
            "note": "Opened in dedicated isolated profile. MFA/CAPTCHA must be completed by the user if prompted.",
        }
