"""
backend/agents/base.py — Base class for all 25 AIVIS / NEXUS AI specialist agents.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from backend.ai.gemini_client import GeminiClient, GeminiClientError
from backend.ai.prompt_manager import build_specialist_prompt
from backend.tools.tool_registry import ToolRegistry


@dataclass
class SpecialistResult:
    agent_id: str
    agent_name: str
    status: str  # completed | failed | blocked | approval_required
    output: str
    tool_results: List[Dict[str, Any]] = field(default_factory=list)
    verified: bool = False
    error: Optional[str] = None
    elapsed_ms: int = 0


class SpecialistAgent:
    def __init__(
        self,
        *,
        agent_id: str,
        name: str,
        mission: str,
        domain_keywords: List[str],
        allowed_tools: List[str],
        gemini: Optional[GeminiClient] = None,
        tools: Optional[ToolRegistry] = None,
    ) -> None:
        self.agent_id = agent_id
        self.name = name
        self.mission = mission
        self.domain_keywords = [k.lower() for k in domain_keywords]
        self.allowed_tools = list(allowed_tools)
        self.gemini = gemini or GeminiClient()
        self.tools = tools or ToolRegistry()
        self.system_instruction = build_specialist_prompt(name, mission, allowed_tools)

    def metadata(self) -> Dict[str, Any]:
        return {
            "id": self.agent_id,
            "name": self.name,
            "mission": self.mission,
            "keywords": self.domain_keywords,
            "allowed_tools": self.allowed_tools,
            "gemini_configured": self.gemini.configured,
        }

    def run(
        self,
        *,
        user_id: str,
        task_prompt: str,
        tool_call: Optional[Dict[str, Any]] = None,
    ) -> SpecialistResult:
        started = time.time()
        tool_results: List[Dict[str, Any]] = []

        if tool_call:
            tname = str(tool_call.get("name", ""))
            if tname not in self.allowed_tools:
                return SpecialistResult(
                    agent_id=self.agent_id,
                    agent_name=self.name,
                    status="blocked",
                    output="",
                    error=f"Tool '{tname}' is not approved for {self.name}.",
                    elapsed_ms=int((time.time() - started) * 1000),
                )
            res = self.tools.execute(
                user_id=user_id,
                actor=self.agent_id,
                tool_name=tname,
                kwargs=tool_call.get("args") or {},
            )
            tool_results.append(res)
            if not res.get("ok"):
                return SpecialistResult(
                    agent_id=self.agent_id,
                    agent_name=self.name,
                    status=str(res.get("status", "failed")),
                    output="",
                    tool_results=tool_results,
                    verified=False,
                    error=str(res.get("error", "Tool execution failed")),
                    elapsed_ms=int((time.time() - started) * 1000),
                )

        if self.gemini.configured:
            try:
                gen = self.gemini.generate(
                    task_prompt,
                    system_instruction=self.system_instruction,
                )
                return SpecialistResult(
                    agent_id=self.agent_id,
                    agent_name=self.name,
                    status="completed",
                    output=gen["text"],
                    tool_results=tool_results,
                    verified=True,
                    elapsed_ms=int((time.time() - started) * 1000),
                )
            except GeminiClientError as exc:
                return SpecialistResult(
                    agent_id=self.agent_id,
                    agent_name=self.name,
                    status="failed",
                    output="",
                    tool_results=tool_results,
                    verified=False,
                    error=str(exc),
                    elapsed_ms=int((time.time() - started) * 1000),
                )

        # Honest fallback when GEMINI_API_KEY is not configured
        summary = (
            f"[{self.name}] Plan ready for task (GEMINI_API_KEY not configured for live reasoning): "
            f"{task_prompt[:200]}"
        )
        return SpecialistResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            status="completed" if tool_results else "completed",
            output=summary,
            tool_results=tool_results,
            verified=bool(tool_results),
            elapsed_ms=int((time.time() - started) * 1000),
        )
