"""
backend/automation/file_manager.py — Workspace-restricted file operations.
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List

from backend.security.tool_validator import ToolValidator


class WorkspaceFileManager:
    def __init__(self, validator: ToolValidator | None = None) -> None:
        self.validator = validator or ToolValidator()

    def write_file(self, path: str | Path, content: str) -> Dict[str, object]:
        safe = self.validator.validate_path(path)
        safe.parent.mkdir(parents=True, exist_ok=True)
        safe.write_text(content, encoding="utf-8")
        return {"path": str(safe), "size_bytes": safe.stat().st_size, "written": True}

    def read_file(self, path: str | Path) -> Dict[str, object]:
        safe = self.validator.validate_path(path)
        if not safe.exists() or not safe.is_file():
            raise FileNotFoundError(f"File not found: {safe}")
        return {"path": str(safe), "content": safe.read_text(encoding="utf-8")}

    def list_dir(self, path: str | Path) -> Dict[str, object]:
        safe = self.validator.validate_path(path)
        if not safe.exists():
            return {"path": str(safe), "entries": []}
        entries: List[str] = sorted(p.name for p in safe.iterdir())
        return {"path": str(safe), "entries": entries}

    def delete_file(self, path: str | Path) -> Dict[str, object]:
        safe = self.validator.validate_path(path)
        if not safe.exists():
            return {"path": str(safe), "deleted": False, "reason": "not_found"}
        safe.unlink()
        return {"path": str(safe), "deleted": True}
