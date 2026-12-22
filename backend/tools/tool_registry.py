"""
backend/tools/tool_registry.py — Explicit allowlisted tool registry gated by PermissionManager.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable, Dict, List

from backend.security.audit_logger import AuditLogger
from backend.security.permission_manager import PermissionManager, SecurityDecision
from backend.security.tool_validator import ToolValidationError, ToolValidator


@dataclass
class RegisteredTool:
    name: str
    description: str
    action_type: str
    handler: Callable[..., Dict[str, Any]]
    requires_approval: bool = False


class ToolRegistry:
    def __init__(
        self,
        permission_manager: PermissionManager | None = None,
        validator: ToolValidator | None = None,
        audit_logger: AuditLogger | None = None,
    ) -> None:
        self.permissions = permission_manager or PermissionManager()
        self.validator = validator or ToolValidator()
        self.audit = audit_logger or AuditLogger()
        self._tools: Dict[str, RegisteredTool] = {}

    def register(self, tool: RegisteredTool) -> None:
        self._tools[tool.name] = tool

    def list_tools(self) -> List[Dict[str, Any]]:
        return [
            {
                "name": t.name,
                "description": t.description,
                "action_type": t.action_type,
                "requires_approval": t.requires_approval,
            }
            for t in self._tools.values()
        ]

    def execute(
        self,
        *,
        user_id: str,
        actor: str,
        tool_name: str,
        kwargs: Dict[str, Any] | None = None,
    ) -> Dict[str, Any]:
        args = kwargs or {}
        try:
            self.validator.validate_tool_allowed(tool_name, set(self._tools.keys()))
        except ToolValidationError as exc:
            self.audit.log(user_id, actor, tool_name, "blocked", str(exc))
            return {"ok": False, "status": "blocked", "error": str(exc)}

        tool = self._tools[tool_name]
        decision = self.permissions.evaluate(user_id, tool.action_type, str(args))
        if decision == SecurityDecision.BLOCKED:
            self.audit.log(user_id, actor, tool_name, "blocked", "Denied by security manager.")
            return {"ok": False, "status": "blocked", "error": f"Tool '{tool_name}' is blocked by security policy."}

        if decision == SecurityDecision.APPROVAL_REQUIRED:
            self.audit.log(user_id, actor, tool_name, "approval_required", "Explicit user approval required.")
            return {
                "ok": False,
                "status": "approval_required",
                "error": f"Tool '{tool_name}' requires explicit user approval before executing.",
            }

        try:
            result = tool.handler(**args)
            self.audit.log(user_id, actor, tool_name, "executed", f"Completed {tool_name}")
            return {"ok": True, "status": "executed", "result": result}
        except Exception as exc:
            self.audit.log(user_id, actor, tool_name, "failed", str(exc))
            return {"ok": False, "status": "failed", "error": str(exc)}
