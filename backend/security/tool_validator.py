"""
backend/security/tool_validator.py — Strict allowlist & workspace path validator.
Prevents arbitrary shell execution and directory traversal outside approved roots.
"""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, List, Set

from backend.config import settings


class ToolValidationError(PermissionError):
    pass


class ToolValidator:
    def __init__(self, allowed_roots: Iterable[Path] | None = None) -> None:
        self._roots: List[Path] = [
            p.resolve() for p in (allowed_roots if allowed_roots is not None else settings.get_allowed_roots())
        ]

    def validate_tool_allowed(self, tool_name: str, allowlist: Set[str]) -> None:
        if tool_name not in allowlist:
            raise ToolValidationError(f"Tool '{tool_name}' is not in the explicit allowlist.")

    def validate_path(self, target_path: str | Path) -> Path:
        resolved = Path(target_path).expanduser().resolve()
        for root in self._roots:
            try:
                resolved.relative_to(root)
                return resolved
            except ValueError:
                continue
        raise ToolValidationError(
            f"Path '{resolved}' is outside approved workspace directories."
        )

    def validate_command_safe(self, command: str) -> None:
        lower = (command or "").strip().lower()
        forbidden = ("rm -rf /", "del /f /s /q c:\\", "format ", "netsh advfirewall", "set-mppreference -disablerealtime")
        for frag in forbidden:
            if frag in lower:
                raise ToolValidationError(f"Command blocked by security policy: contains '{frag}'.")
