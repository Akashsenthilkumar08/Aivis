"""
notification_manager.py — Per-user task, failure, approval, and schedule notifications.
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Dict, List


@dataclass
class AgentNotification:
    id: str
    user_id: str
    kind: str  # "completed" | "failed" | "approval_required" | "scheduled"
    title: str
    message: str
    read: bool = False
    created_at: float = field(default_factory=time.time)


class NotificationManager:
    def __init__(self):
        self._items: Dict[str, AgentNotification] = {}

    def notify(self, user_id: str, kind: str, title: str, message: str) -> AgentNotification:
        allowed = {"completed", "failed", "approval_required", "scheduled"}
        if kind not in allowed:
            raise ValueError(f"Unsupported notification kind: {kind}")
        note = AgentNotification(
            id=str(uuid.uuid4()),
            user_id=user_id,
            kind=kind,
            title=title,
            message=message,
        )
        self._items[note.id] = note
        return note

    def list_for_user(self, user_id: str, unread_only: bool = False) -> List[AgentNotification]:
        return [
            n
            for n in sorted(self._items.values(), key=lambda x: x.created_at, reverse=True)
            if n.user_id == user_id and (not unread_only or not n.read)
        ]

    def mark_read(self, user_id: str, notification_id: str) -> AgentNotification:
        note = self._items.get(notification_id)
        if not note or note.user_id != user_id:
            raise PermissionError("Access denied: notification does not belong to this user.")
        note.read = True
        return note
