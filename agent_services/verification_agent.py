"""
verification_agent.py — Honest verification of files, API responses, and task completion.
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List


class VerificationAgent:
    def verify_file_created(self, file_path: str | Path, min_bytes: int = 1) -> dict:
        p = Path(file_path)
        exists = p.exists() and p.is_file()
        size = p.stat().st_size if exists else 0
        passed = exists and size >= min_bytes
        return {
            "check": "file_created",
            "target": str(p),
            "verified": passed,
            "size_bytes": size,
            "detail": (
                f"Verified file exists ({size} bytes)."
                if passed
                else "Verification failed: file is missing or smaller than expected."
            ),
        }

    def verify_api_result(self, status_code: int, expected_min: int = 200, expected_max: int = 299) -> dict:
        passed = expected_min <= int(status_code) <= expected_max
        return {
            "check": "api_result",
            "status_code": status_code,
            "verified": passed,
            "detail": (
                f"API call succeeded (HTTP {status_code})."
                if passed
                else f"Verification failed: API returned HTTP {status_code}."
            ),
        }

    def summarize_task(self, checks: List[Dict]) -> dict:
        total = len(checks)
        passed = sum(1 for c in checks if c.get("verified"))
        all_ok = total > 0 and passed == total
        return {
            "completed": all_ok,
            "passed": passed,
            "total": total,
            "status": "verified" if all_ok else "incomplete",
            "checks": checks,
        }
