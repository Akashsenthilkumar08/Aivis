"""
backend/core/orchestrator.py — Coordinates multi-agent task execution and shared context.
"""

from __future__ import annotations

import uuid
from typing import Any, Dict, List

from backend.agents.base import SpecialistAgent
from backend.ai.context_manager import ContextManager
from backend.core.execution_engine import ExecutionEngine
from backend.core.task_router import TaskRouter
from backend.core.task_scheduler import ScheduledSubtask, TaskScheduler
from backend.security.permission_manager import PermissionManager


class Orchestrator:
    def __init__(
        self,
        agents: Dict[str, SpecialistAgent],
        permissions: PermissionManager,
        context: ContextManager | None = None,
    ) -> None:
        self.agents = agents
        self.router = TaskRouter(agents)
        self.engine = ExecutionEngine(permissions)
        self.scheduler = TaskScheduler()
        self.context = context or ContextManager()

    def orchestrate(
        self,
        *,
        user_id: str,
        goal: str,
        selected_agents: List[str] | None = None,
    ) -> Dict[str, Any]:
        task_id = str(uuid.uuid4())
        self.context.start_task(task_id, goal)

        agent_ids = selected_agents or self.router.route(goal)
        agent_ids = [aid for aid in agent_ids if aid in self.agents] or ["research_agent"]

        subtasks: List[ScheduledSubtask] = [
            ScheduledSubtask(
                id=f"sub_{i+1}",
                agent_id=aid,
                prompt=f"Goal: {goal}\nDeliver your specialist contribution for {self.agents[aid].name}.",
                depends_on=[],
            )
            for i, aid in enumerate(agent_ids)
        ]

        results = self.scheduler.run_plan(
            subtasks,
            lambda st: self.engine.execute_specialist(
                user_id=user_id,
                agent=self.agents[st.agent_id],
                prompt=st.prompt,
            ),
        )

        for r in results:
            self.context.record_output(task_id, r["agent_id"], r)

        all_ok = len(results) > 0 and all(r.get("status") == "completed" for r in results)
        blocked = any(r.get("status") == "blocked" for r in results)
        overall_status = "blocked" if blocked else ("completed" if all_ok else "incomplete")

        return {
            "task_id": task_id,
            "goal": goal,
            "status": overall_status,
            "agents_invoked": agent_ids,
            "results": results,
        }
