"""
backend/core/task_scheduler.py — Dependency-aware sequential and parallel task scheduler.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Callable, Dict, List


@dataclass
class ScheduledSubtask:
    id: str
    agent_id: str
    prompt: str
    depends_on: List[str] = field(default_factory=list)


class TaskScheduler:
    def __init__(self, max_workers: int = 4) -> None:
        self.max_workers = max_workers

    def run_plan(
        self,
        subtasks: List[ScheduledSubtask],
        executor_fn: Callable[[ScheduledSubtask], Dict],
    ) -> List[Dict]:
        pending = {t.id: t for t in subtasks}
        completed: Dict[str, Dict] = {}
        results: List[Dict] = []

        while pending:
            ready = [
                t for t in pending.values() if all(dep in completed for dep in t.depends_on)
            ]
            if not ready:
                # Cycle or unsatisfied dependency guard
                for t in pending.values():
                    results.append({"id": t.id, "agent_id": t.agent_id, "status": "failed", "error": "Unresolved dependency"})
                break

            with ThreadPoolExecutor(max_workers=min(self.max_workers, len(ready))) as pool:
                batch = list(pool.map(executor_fn, ready))

            for task_obj, res in zip(ready, batch):
                completed[task_obj.id] = res
                results.append(res)
                pending.pop(task_obj.id, None)

        return results
