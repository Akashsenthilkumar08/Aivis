"""
recovery_manager.py — Persistent task checkpoints, retries, cancellation, and recovery.
"""

from __future__ import annotations

import json
import time
import uuid
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Dict, List, Optional


@dataclass
class TaskStepCheckpoint:
    step_id: str
    description: str
    status: str = "pending"  # pending | running | completed | failed | cancelled
    attempts: int = 0
    max_retries: int = 2
    last_error: Optional[str] = None
    updated_at: float = field(default_factory=time.time)


@dataclass
class TaskRecord:
    task_id: str
    user_id: str
    title: str
    dry_run: bool = False
    status: str = "planned"  # planned | running | completed | failed | cancelled
    steps: List[TaskStepCheckpoint] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)


class RecoveryManager:
    def __init__(self, store_path: Optional[str | Path] = None):
        self._store_path = Path(store_path) if store_path else None
        self._tasks: Dict[str, TaskRecord] = {}
        if self._store_path and self._store_path.exists():
            self._load()

    def create_task(
        self,
        user_id: str,
        title: str,
        step_descriptions: List[str],
        dry_run: bool = False,
    ) -> TaskRecord:
        task_id = str(uuid.uuid4())
        steps = [
            TaskStepCheckpoint(step_id=f"step_{i+1}", description=desc)
            for i, desc in enumerate(step_descriptions)
        ]
        record = TaskRecord(
            task_id=task_id,
            user_id=user_id,
            title=title,
            dry_run=dry_run,
            steps=steps,
        )
        self._tasks[task_id] = record
        self._save()
        return record

    def _get_owned(self, user_id: str, task_id: str) -> TaskRecord:
        task = self._tasks.get(task_id)
        if not task or task.user_id != user_id:
            raise PermissionError("Access denied: task does not belong to this user.")
        return task

    def checkpoint_step(
        self,
        user_id: str,
        task_id: str,
        step_id: str,
        status: str,
        error: Optional[str] = None,
    ) -> TaskRecord:
        task = self._get_owned(user_id, task_id)
        for step in task.steps:
            if step.step_id == step_id:
                if status == "running":
                    step.attempts += 1
                step.status = status
                step.last_error = error
                step.updated_at = time.time()
                break
        task.updated_at = time.time()
        if all(s.status == "completed" for s in task.steps):
            task.status = "completed"
        elif status == "failed":
            task.status = "failed"
        elif status == "cancelled":
            task.status = "cancelled"
        else:
            task.status = "running"
        self._save()
        return task

    def can_retry_step(self, user_id: str, task_id: str, step_id: str) -> bool:
        task = self._get_owned(user_id, task_id)
        for step in task.steps:
            if step.step_id == step_id:
                return step.status == "failed" and step.attempts <= step.max_retries
        return False

    def resume_interrupted(self, user_id: str, task_id: str) -> List[TaskStepCheckpoint]:
        task = self._get_owned(user_id, task_id)
        return [s for s in task.steps if s.status != "completed"]

    def cancel_task(self, user_id: str, task_id: str) -> TaskRecord:
        task = self._get_owned(user_id, task_id)
        task.status = "cancelled"
        for step in task.steps:
            if step.status in {"pending", "running"}:
                step.status = "cancelled"
                step.updated_at = time.time()
        task.updated_at = time.time()
        self._save()
        return task

    def _save(self) -> None:
        if not self._store_path:
            return
        self._store_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {k: asdict(v) for k, v in self._tasks.items()}
        self._store_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _load(self) -> None:
        raw = json.loads(self._store_path.read_text(encoding="utf-8"))
        for k, v in raw.items():
            steps = [TaskStepCheckpoint(**s) for s in v.pop("steps", [])]
            self._tasks[k] = TaskRecord(**v, steps=steps)
