"""
oauth_manager.py — Real OAuth 2.0 + PKCE (S256) manager for Google, Microsoft, and GitHub.

- Generates real PKCE code_verifier / code_challenge (S256) and CSRF state tokens.
- Validates state strictly per user_id to prevent CSRF or cross-account hijacking.
- Detects token expiration accurately.
- Never fakes or mocks a connected account when OAuth client credentials are missing.
"""

from __future__ import annotations

import base64
import hashlib
import os
import secrets
import time
import urllib.parse
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass(frozen=True)
class OAuthProviderConfig:
    provider: str
    display_name: str
    auth_url: str
    token_url: str
    revoke_url: Optional[str]
    client_id_env: str
    client_secret_env: str
    default_scopes: List[str] = field(default_factory=list)


PROVIDERS: Dict[str, OAuthProviderConfig] = {
    "google": OAuthProviderConfig(
        provider="google",
        display_name="Google",
        auth_url="https://accounts.google.com/o/oauth2/v2/auth",
        token_url="https://oauth2.googleapis.com/token",
        revoke_url="https://oauth2.googleapis.com/revoke",
        client_id_env="GOOGLE_OAUTH_CLIENT_ID",
        client_secret_env="GOOGLE_OAUTH_CLIENT_SECRET",
        default_scopes=["openid", "email", "profile"],
    ),
    "microsoft": OAuthProviderConfig(
        provider="microsoft",
        display_name="Microsoft",
        auth_url="https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        token_url="https://login.microsoftonline.com/common/oauth2/v2.0/token",
        revoke_url=None,
        client_id_env="MICROSOFT_OAUTH_CLIENT_ID",
        client_secret_env="MICROSOFT_OAUTH_CLIENT_SECRET",
        default_scopes=["openid", "email", "profile", "offline_access"],
    ),
    "github": OAuthProviderConfig(
        provider="github",
        display_name="GitHub",
        auth_url="https://github.com/login/oauth/authorize",
        token_url="https://github.com/login/oauth/access_token",
        revoke_url=None,
        client_id_env="GITHUB_OAUTH_CLIENT_ID",
        client_secret_env="GITHUB_OAUTH_CLIENT_SECRET",
        default_scopes=["read:user", "user:email"],
    ),
}


@dataclass
class PendingOAuthState:
    state: str
    user_id: str
    provider: str
    code_verifier: str
    redirect_uri: str
    scopes: List[str]
    created_at: float


def _generate_pkce_pair() -> tuple[str, str]:
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode("ascii")
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def is_token_expired(token_data: Optional[dict], skew_seconds: int = 60) -> bool:
    if not token_data:
        return True
    expires_at = token_data.get("expires_at")
    if expires_at is None:
        return False
    return time.time() + skew_seconds >= float(expires_at)


class OAuthManager:
    def __init__(self, state_ttl_seconds: int = 600):
        self._pending: Dict[str, PendingOAuthState] = {}
        self._state_ttl = state_ttl_seconds

    def list_providers(self) -> List[dict]:
        items = []
        for cfg in PROVIDERS.values():
            client_id = os.environ.get(cfg.client_id_env, "").strip()
            items.append(
                {
                    "provider": cfg.provider,
                    "display_name": cfg.display_name,
                    "configured": bool(client_id),
                    "default_scopes": list(cfg.default_scopes),
                    "required_env": [cfg.client_id_env, cfg.client_secret_env],
                }
            )
        return items

    def start_authorization(
        self,
        user_id: str,
        provider: str,
        redirect_uri: str,
        scopes: Optional[List[str]] = None,
    ) -> dict:
        key = provider.lower().strip()
        cfg = PROVIDERS.get(key)
        if not cfg:
            raise ValueError(f"Unsupported OAuth provider: {provider}")

        client_id = os.environ.get(cfg.client_id_env, "").strip()
        if not client_id:
            raise RuntimeError(
                f"{cfg.display_name} OAuth is not configured. "
                f"Set {cfg.client_id_env} and {cfg.client_secret_env} on the server."
            )

        verifier, challenge = _generate_pkce_pair()
        state = secrets.token_urlsafe(24)
        requested_scopes = scopes or list(cfg.default_scopes)

        self._prune_expired_states()
        self._pending[state] = PendingOAuthState(
            state=state,
            user_id=user_id,
            provider=key,
            code_verifier=verifier,
            redirect_uri=redirect_uri,
            scopes=requested_scopes,
            created_at=time.time(),
        )

        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": " ".join(requested_scopes),
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
        if key == "google":
            params["access_type"] = "offline"
            params["prompt"] = "consent"

        return {
            "provider": key,
            "state": state,
            "authorization_url": f"{cfg.auth_url}?{urllib.parse.urlencode(params)}",
            "scopes": requested_scopes,
        }

    def consume_state(self, state: str, expected_user_id: str) -> PendingOAuthState:
        self._prune_expired_states()
        pending = self._pending.pop(state, None)
        if not pending:
            raise ValueError("Invalid or expired OAuth state.")
        if pending.user_id != expected_user_id:
            raise PermissionError("OAuth state does not belong to the authenticated user.")
        return pending

    def _prune_expired_states(self) -> None:
        cutoff = time.time() - self._state_ttl
        expired = [k for k, v in self._pending.items() if v.created_at < cutoff]
        for k in expired:
            del self._pending[k]
