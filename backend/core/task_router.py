"""
backend/core/task_router.py — Intelligent keyword + domain routing to the 25 specialists.
"""

from __future__ import annotations

from typing import Dict, List

from backend.agents.base import SpecialistAgent


class TaskRouter:
    def __init__(self, agents: Dict[str, SpecialistAgent]) -> None:
        self.agents = agents

    def route(self, goal: str, max_agents: int = 5) -> List[str]:
        lower = (goal or "").lower()
        scores: List[tuple[int, str]] = []
        for agent_id, agent in self.agents.items():
            if agent_id == "orchestration_agent":
                continue
            score = sum(1 for kw in agent.domain_keywords if kw in lower)
            if score > 0:
                scores.append((score, agent_id))

        scores.sort(key=lambda item: (-item[0], item[1]))
        selected = [aid for _, aid in scores[:max_agents]]
        if not selected:
            selected = ["research_agent"]
        return selected
