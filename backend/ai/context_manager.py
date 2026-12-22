"""
backend/ai/context_manager.py — Separates temporary task context from persistent memory.
"""

from __future__ import annotations

from typing import Any, Dict, List


class ContextManager:
    def __init__(self) -> None:
        self._task_contexts: Dict[str, Dict[str, Any]] = {}

    def start_task(self, task_id: str, goal: str) -> Dict[str, Any]:
        ctx: Dict[str, Any] = {
            "task_id": task_id,
            "goal": goal,
            "shared_artifacts": {},
            "step_outputs": [],
            "agent_messages": [],
        }
        self._task_contexts[task_id] = ctx
        return ctx

    def get(self, task_id: str) -> Dict[str, Any]:
        return self._task_contexts.get(task_id, {})

    def record_output(self, task_id: str, agent_id: str, output: Dict[str, Any]) -> None:
        ctx = self._task_contexts.setdefault(
            task_id,
            {"task_id": task_id, "goal": "", "shared_artifacts": {}, "step_outputs": [], "agent_messages": []},
        )
        ctx["step_outputs"].append({"agent_id": agent_id, "output": output})

    def post_agent_message(self, task_id: str, sender: str, recipient: str, content: str) -> None:
        ctx = self._task_contexts.setdefault(
            task_id,
            {"task_id": task_id, "goal": "", "shared_artifacts": {}, "step_outputs": [], "agent_messages": []},
        )
        ctx["agent_messages"].append({"from": sender, "to": recipient, "content": content})

    def clear_task(self, task_id: str) -> None:
        self._task_contexts.pop(task_id, None)

    def summarize_messages(self, task_id: str) -> List[Dict[str, str]]:
        return list(self.get(task_id).get("agent_messages", []))
