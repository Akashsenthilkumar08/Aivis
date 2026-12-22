"""
account_manager.py — Per-user external account registry, permission scopes, and audit logs.

Strict isolation guarantees:
- Every record is bound to an authenticated user_id.
- Cross-account reads/updates/revocations raise PermissionError.
- Never stores or returns raw passwords or access tokens.
- Emails are masked for display (e.g. a***h@gmail.com).
"""

from __future__ import annotations

import re
import time
import uuid
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from .oauth_manager import is_token_expired
from .secure_vault import SecureVault

_SECRET_RE = re.compile(
    r"(bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)",
    re.IGNORECASE,
)


def mask_email(email: str) -> str:
    if not email or "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked = local[0] + "*"
    else:
        masked = f"{local[0]}{'*' * min(4, len(local) - 2)}{local[-1]}"
    return f"{masked}@{domain}"


def redact_audit_text(text: str) -> str:
    return _SECRET_RE.sub("[REDACTED]", text or "")


@dataclass
class ConnectedAccount:
    id: str
    user_id: str
    provider: str
    account_identifier: str  # masked email or handle
    scopes: List[str] = field(default_factory=list)
    status: str = "connected"  # connected | expired | disconnected | revoked
    agent_enabled: bool = True
    connected_at: float = field(default_factory=time.time)
    last_verified_at: Optional[float] = None


@dataclass
class AuditEvent:
    id: str
    user_id: str
    action: str
    service: str
    status: str
    detail: str
    timestamp: float = field(default_factory=time.time)


class AccountManager:
    def __init__(self, vault: Optional[SecureVault] = None):
        self._vault = vault or SecureVault()
        self._accounts: Dict[str, ConnectedAccount] = {}
        self._audit_logs: List[AuditEvent] = []

    def _log(self, user_id: str, action: str, service: str, status: str, detail: str) -> None:
        self._audit_logs.append(
            AuditEvent(
                id=str(uuid.uuid4()),
                user_id=user_id,
                action=action,
                service=service,
                status=status,
                detail=redact_audit_text(detail),
            )
        )

    def connect_account(
        self,
        user_id: str,
        provider: str,
        email: str,
        scopes: List[str],
        token_data: dict,
    ) -> ConnectedAccount:
        if not user_id:
            raise ValueError("user_id is required.")
        account_id = str(uuid.uuid4())
        # Store tokens ONLY in the encrypted vault — never in memory registry or logs
        self._vault.store_tokens(user_id, account_id, token_data)
        record = ConnectedAccount(
            id=account_id,
            user_id=user_id,
            provider=provider.lower().strip(),
            account_identifier=mask_email(email) if "@" in email else email,
            scopes=list(scopes),
            status="expired" if is_token_expired(token_data) else "connected",
            agent_enabled=True,
            last_verified_at=time.time(),
        )
        self._accounts[account_id] = record
        self._log(user_id, "account.connected", provider, "ok", f"Connected {record.account_identifier}")
        return record

    def list_accounts(self, user_id: str) -> List[ConnectedAccount]:
        result: List[ConnectedAccount] = []
        for acct in self._accounts.values():
            if acct.user_id != user_id:
                continue
            tokens = self._vault.load_tokens(user_id, acct.id)
            if acct.status == "connected" and is_token_expired(tokens):
                acct.status = "expired"
            result.append(acct)
        return result

    def _get_owned(self, user_id: str, account_id: str) -> ConnectedAccount:
        acct = self._accounts.get(account_id)
        if not acct or acct.user_id != user_id:
            self._log(user_id, "account.unauthorized_access", account_id, "denied", "Cross-account access blocked")
            raise PermissionError("Access denied: account does not belong to the authenticated user.")
        return acct

    def set_agent_access(self, user_id: str, account_id: str, enabled: bool) -> ConnectedAccount:
        acct = self._get_owned(user_id, account_id)
        acct.agent_enabled = bool(enabled)
        self._log(
            user_id,
            "account.agent_access_updated",
            acct.provider,
            "ok",
            f"Agent access set to {acct.agent_enabled} for {acct.account_identifier}",
        )
        return acct

    def disconnect_account(self, user_id: str, account_id: str, revoke: bool = False) -> ConnectedAccount:
        acct = self._get_owned(user_id, account_id)
        self._vault.delete_tokens(user_id, account_id)
        acct.status = "revoked" if revoke else "disconnected"
        acct.agent_enabled = False
        if revoke:
            acct.scopes = []
        self._log(
            user_id,
            "account.revoked" if revoke else "account.disconnected",
            acct.provider,
            "ok",
            f"{acct.status} {acct.account_identifier}",
        )
        return acct

    def get_audit_logs(self, user_id: str) -> List[AuditEvent]:
        return [e for e in self._audit_logs if e.user_id == user_id]
