"""
integration_manager.py — Official external API integrations & health checks.

Prefers official APIs over browser automation when configured and authorized.
Never fakes a healthy connection when credentials are missing.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Dict, List


@dataclass(frozen=True)
class ServiceIntegration:
    id: str
    name: str
    category: str
    preferred_mode: str  # "official_api" | "browser_profile"
    required_env: List[str] = field(default_factory=list)
    capabilities: List[str] = field(default_factory=list)


INTEGRATIONS: Dict[str, ServiceIntegration] = {
    "google": ServiceIntegration(
        id="google",
        name="Google (Gmail / Drive)",
        category="workspace",
        preferred_mode="official_api",
        required_env=["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
        capabilities=["Read Gmail summary", "Search Google Drive", "Calendar lookup"],
    ),
    "microsoft": ServiceIntegration(
        id="microsoft",
        name="Microsoft 365 (Outlook / Excel)",
        category="workspace",
        preferred_mode="official_api",
        required_env=["MICROSOFT_OAUTH_CLIENT_ID", "MICROSOFT_OAUTH_CLIENT_SECRET"],
        capabilities=["Outlook email read", "OneDrive/Excel analysis"],
    ),
    "github": ServiceIntegration(
        id="github",
        name="GitHub",
        category="developer",
        preferred_mode="official_api",
        required_env=["GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_CLIENT_SECRET"],
        capabilities=["Inspect repositories", "List issues & PRs", "Check CI status"],
    ),
    "chatgpt_web": ServiceIntegration(
        id="chatgpt_web",
        name="ChatGPT Web",
        category="assistant",
        preferred_mode="browser_profile",
        required_env=[],
        capabilities=["Open in dedicated user-approved browser profile"],
    ),
}


class IntegrationManager:
    def list_integrations(self) -> List[dict]:
        results = []
        for svc in INTEGRATIONS.values():
            missing = [env for env in svc.required_env if not os.environ.get(env, "").strip()]
            results.append(
                {
                    "id": svc.id,
                    "name": svc.name,
                    "category": svc.category,
                    "preferred_mode": svc.preferred_mode,
                    "configured": len(missing) == 0,
                    "missing_env": missing,
                    "capabilities": list(svc.capabilities),
                }
            )
        return results

    def check_health(self, service_id: str) -> dict:
        svc = INTEGRATIONS.get(service_id.lower().strip())
        if not svc:
            return {"id": service_id, "healthy": False, "status": "unknown_service"}
        if svc.preferred_mode == "browser_profile":
            return {
                "id": svc.id,
                "healthy": True,
                "status": "requires_user_browser_profile",
                "mode": "browser_profile",
            }
        missing = [env for env in svc.required_env if not os.environ.get(env, "").strip()]
        if missing:
            return {
                "id": svc.id,
                "healthy": False,
                "status": "not_configured",
                "missing_env": missing,
            }
        return {"id": svc.id, "healthy": True, "status": "configured", "mode": "official_api"}
