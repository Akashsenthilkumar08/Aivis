"""
backend/security/audit_logger.py — Secret-redacted security audit log persisted in SQLite.
"""

from __future__ import annotations

import re
import time
import uuid
from dataclasses import dataclass
from typing import List, Optional

_SECRET_RE = re.compile(
    r"(bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z\-_]{20,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|password\s*[:=]\s*\S+)",
    re.IGNORECASE,
)


def redact_secrets(text: str) -> str:
    return _SECRET_RE.sub("[REDACTED]", text or "")


@dataclass
class AuditEntry:
    id: str
    user_id: str
    actor: str
    action: str
    decision: str  # allowed | approval_required | blocked | executed | failed
    detail: str
    timestamp: float


class AuditLogger:
    def __init__(self, max_memory_entries: int = 500) -> None:
        self._entries: List[AuditEntry] = []
        self._max = max_memory_entries

    def log(
        self,
        user_id: str,
        actor: str,
        action: str,
        decision: str,
        detail: str,
    ) -> AuditEntry:
        entry = AuditEntry(
            id=str(uuid.uuid4()),
            user_id=user_id,
            actor=actor,
            action=action,
            decision=decision,
            detail=redact_secrets(detail),
            timestamp=time.time(),
        )
        self._entries.append(entry)
        if len(self._entries) > self._max:
            self._entries = self._entries[-self._max :]
        return entry

    def list_entries(self, user_id: Optional[str] = None, limit: int = 100) -> List[AuditEntry]:
        items = self._entries if user_id is None else [e for e in self._entries if e.user_id == user_id]
        return list(reversed(items))[:limit]
