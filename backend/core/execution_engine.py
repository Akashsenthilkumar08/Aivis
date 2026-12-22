"""
backend/core/execution_engine.py — Executes specialist tasks with retries and security gates.
"""

from __future__ import annotations

from typing import Any, Dict

from backend.agents.base import SpecialistAgent
from backend.config import settings
from backend.security.permission_manager import PermissionManager, SecurityDecision


class ExecutionEngine:
    def __init__(self, permissions: PermissionManager, max_retries: int | None = None) -> None:
        self.permissions = permissions
        self.max_retries = max_retries if max_retries is not None else settings.max_retries_per_step

    def execute_specialist(
        self,
        *,
        user_id: str,
        agent: SpecialistAgent,
        prompt: str,
    ) -> Dict[str, Any]:
        decision = self.permissions.evaluate(user_id, "agent_task", prompt)
        if decision == SecurityDecision.BLOCKED:
            return {
                "agent_id": agent.agent_id,
                "agent_name": agent.name,
                "status": "blocked",
                "output": "",
                "verified": False,
                "error": "Blocked by security policy or emergency stop.",
            }

        last_err = None
        for attempt in range(1, self.max_retries + 2):
            res = agent.run(user_id=user_id, task_prompt=prompt)
            if res.status == "completed":
                return {
                    "agent_id": res.agent_id,
                    "agent_name": res.agent_name,
                    "status": res.status,
                    "output": res.output,
                    "tool_results": res.tool_results,
                    "verified": res.verified,
                    "attempts": attempt,
                    "elapsed_ms": res.elapsed_ms,
                }
            last_err = res.error
            if res.status in {"blocked", "approval_required"}:
                break

        return {
            "agent_id": agent.agent_id,
            "agent_name": agent.name,
            "status": "failed",
            "output": "",
            "verified": False,
            "error": last_err or "Specialist execution failed.",
        }
