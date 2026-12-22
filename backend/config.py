"""
backend/config.py — Environment-driven configuration for AIVIS / NEXUS AI.
Never exposes API keys to the frontend. Uses Google Gemini exclusively.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List


def _load_dotenv_if_present() -> None:
    try:
        from dotenv import load_dotenv  # type: ignore
        load_dotenv()
    except ImportError:
        pass


_load_dotenv_if_present()


@dataclass(frozen=True)
class Settings:
    app_name: str = "AIVIS Universal Super-Agent"
    version: str = "2.0.0"

    # Google Gemini API (server-side ONLY — no Ollama, no OpenAI)
    gemini_api_key: str = field(default_factory=lambda: os.environ.get("GEMINI_API_KEY", "").strip())
    gemini_default_model: str = field(
        default_factory=lambda: os.environ.get("GEMINI_AGENT_MODEL", "gemini-3.5-flash-lite").strip()
    )
    gemini_reasoning_model: str = field(
        default_factory=lambda: os.environ.get("GEMINI_REASONING_MODEL", "gemini-2.5-pro").strip()
    )
    gemini_vision_model: str = field(
        default_factory=lambda: os.environ.get("GEMINI_VISION_MODEL", "gemini-3.5-flash-lite").strip()
    )

    # Storage & Workspaces
    base_dir: Path = field(default_factory=lambda: Path(os.environ.get("AIVIS_BASE_DIR", Path.cwd())))
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("AIVIS_DATA_DIR", Path.cwd() / "data")))
    workspace_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("AIVIS_WORKSPACE_DIR", Path.cwd() / "workspace"))
    )
    db_path: Path = field(
        default_factory=lambda: Path(os.environ.get("AIVIS_DB_PATH", Path.cwd() / "data" / "nexus_superagent.db"))
    )

    # Security boundaries
    max_task_steps: int = field(default_factory=lambda: int(os.environ.get("AIVIS_MAX_TASK_STEPS", "25")))
    max_retries_per_step: int = field(default_factory=lambda: int(os.environ.get("AIVIS_MAX_RETRIES", "2")))
    allowed_roots: List[Path] = field(default_factory=list)

    def get_allowed_roots(self) -> List[Path]:
        if self.allowed_roots:
            return [p.resolve() for p in self.allowed_roots]
        return [self.workspace_dir.resolve(), self.data_dir.resolve()]


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
settings.workspace_dir.mkdir(parents=True, exist_ok=True)
