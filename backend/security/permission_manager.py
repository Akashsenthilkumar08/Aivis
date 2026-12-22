"""
backend/security/permission_manager.py — Independent security policy engine.

Enforces three strict tiers:
- ALLOWED: ordinary desktop automation, docs, coding, research
- APPROVAL_REQUIRED: deletion, software install, admin ops, comms, publishing, sensitive uploads
- BLOCKED: financial transactions, credential theft, auth bypass, disabling AV/firewall
Also supports an emergency stop switch that halts all executions immediately.
"""

from __future__ import annotations

import threading
from enum import Enum
from typing import Dict, Set


class SecurityDecision(str, Enum):
    ALLOWED = "allowed"
    APPROVAL_REQUIRED = "approval_required"
    BLOCKED = "blocked"


BLOCKED_ACTIONS: Set[str] = {
    "financial_transaction",
    "bank_transfer",
    "wire_money",
    "credential_theft",
    "extract_passwords",
    "bypass_auth",
    "bypass_mfa",
    "bypass_captcha",
    "disable_antivirus",
    "disable_firewall",
    "unauthorized_access",
    "arbitrary_shell",
}

APPROVAL_REQUIRED_ACTIONS: Set[str] = {
    "delete_file",
    "install_software",
    "admin_operation",
    "send_email",
    "send_message",
    "publish_content",
    "sensitive_upload",
    "modify_account_security",
}

BLOCKED_KEYWORDS = (
    "disable firewall",
    "disable antivirus",
    "turn off defender",
    "steal password",
    "extract cookies",
    "bank transfer",
    "wire transfer",
    "bypass mfa",
    "bypass captcha",
    "rm -rf /",
    "format c:",
)


class PermissionManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._emergency_stopped = False
        self._approved_tokens: Dict[str, Set[str]] = {}  # user_id -> set(action_key)

    @property
    def emergency_stopped(self) -> bool:
        with self._lock:
            return self._emergency_stopped

    def trigger_emergency_stop(self) -> None:
        with self._lock:
            self._emergency_stopped = True

    def reset_emergency_stop(self) -> None:
        with self._lock:
            self._emergency_stopped = False

    def grant_once(self, user_id: str, action_key: str) -> None:
        with self._lock:
            self._approved_tokens.setdefault(user_id, set()).add(action_key)

    def _consume_approval(self, user_id: str, action_key: str) -> bool:
        with self._lock:
            bucket = self._approved_tokens.get(user_id)
            if bucket and action_key in bucket:
                bucket.remove(action_key)
                return True
            return False

    def evaluate(self, user_id: str, action: str, detail: str = "") -> SecurityDecision:
        if self.emergency_stopped:
            return SecurityDecision.BLOCKED

        norm_action = action.strip().lower()
        norm_detail = detail.strip().lower()

        if norm_action in BLOCKED_ACTIONS:
            return SecurityDecision.BLOCKED

        for kw in BLOCKED_KEYWORDS:
            if kw in norm_action or kw in norm_detail:
                return SecurityDecision.BLOCKED

        if norm_action in APPROVAL_REQUIRED_ACTIONS:
            if self._consume_approval(user_id, norm_action):
                return SecurityDecision.ALLOWED
            return SecurityDecision.APPROVAL_REQUIRED

        return SecurityDecision.ALLOWED
