"""
backend/memory/memory_manager.py — User-approved persistent memory & project history.
"""

from __future__ import annotations

import json
import time
import uuid
from typing import Any, Dict, List, Optional

from backend.memory.database import SuperAgentDatabase


class MemoryManager:
    def __init__(self, db: Optional[SuperAgentDatabase] = None) -> None:
        self.db = db or SuperAgentDatabase()

    def save_memory(
        self,
        user_id: str,
        category: str,
        key: str,
        value: str,
        approved: bool = True,
    ) -> Dict[str, Any]:
        now = time.time()
        mem_id = str(uuid.uuid4())
        self.db.conn.execute(
            """
            INSERT INTO memories (id, user_id, category, key, value, approved, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (mem_id, user_id, category.strip(), key.strip(), value.strip(), 1 if approved else 0, now, now),
        )
        self.db.conn.commit()
        return {"id": mem_id, "user_id": user_id, "category": category, "key": key, "value": value}

    def list_memories(self, user_id: str, category: Optional[str] = None) -> List[Dict[str, Any]]:
        if category:
            rows = self.db.conn.execute(
                "SELECT * FROM memories WHERE user_id = ? AND category = ? ORDER BY updated_at DESC",
                (user_id, category),
            ).fetchall()
        else:
            rows = self.db.conn.execute(
                "SELECT * FROM memories WHERE user_id = ? ORDER BY updated_at DESC",
                (user_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    def delete_memory(self, user_id: str, memory_id: str) -> bool:
        cur = self.db.conn.execute(
            "DELETE FROM memories WHERE id = ? AND user_id = ?",
            (memory_id, user_id),
        )
        self.db.conn.commit()
        return cur.rowcount > 0

    def create_project(self, user_id: str, name: str, goal: str, plan: Dict[str, Any]) -> Dict[str, Any]:
        now = time.time()
        project_id = str(uuid.uuid4())
        self.db.conn.execute(
            """
            INSERT INTO projects (id, user_id, name, goal, status, plan_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'planned', ?, ?, ?)
            """,
            (project_id, user_id, name.strip(), goal.strip(), json.dumps(plan), now, now),
        )
        self.db.conn.commit()
        return {
            "id": project_id,
            "user_id": user_id,
            "name": name,
            "goal": goal,
            "status": "planned",
            "plan": plan,
            "created_at": now,
            "updated_at": now,
        }

    def list_projects(self, user_id: str) -> List[Dict[str, Any]]:
        rows = self.db.conn.execute(
            "SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC",
            (user_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["plan"] = json.loads(d.pop("plan_json", "{}"))
            out.append(d)
        return out

    def record_task(
        self,
        user_id: str,
        goal: str,
        status: str,
        summary: str,
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = time.time()
        task_id = str(uuid.uuid4())
        self.db.conn.execute(
            """
            INSERT INTO task_history (id, user_id, project_id, goal, status, summary, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (task_id, user_id, project_id, goal, status, summary, now),
        )
        self.db.conn.commit()
        return {"id": task_id, "user_id": user_id, "status": status, "summary": summary, "created_at": now}

    def list_task_history(self, user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        rows = self.db.conn.execute(
            "SELECT * FROM task_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]
