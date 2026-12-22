"""
backend/core/master_agent.py — Central AIVIS Master AI Agent wiring Gemini, 25 specialists,
security policy, tool registry, and persistent SQLite memory.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from backend.agents.registry import build_specialist_registry
from backend.ai.gemini_client import GeminiClient
from backend.automation.browser_control import get_browser_capabilities, validate_navigation_url
from backend.automation.file_manager import WorkspaceFileManager
from backend.automation.office_control import get_office_capabilities
from backend.automation.screenshot_manager import capture_screenshot_to
from backend.automation.windows_control import get_automation_capabilities, launch_allowed_app
from backend.core.orchestrator import Orchestrator
from backend.memory.memory_manager import MemoryManager
from backend.security.audit_logger import AuditLogger
from backend.security.permission_manager import PermissionManager, SecurityDecision
from backend.security.tool_validator import ToolValidator
from backend.tools.tool_registry import RegisteredTool, ToolRegistry


class MasterAgent:
    def __init__(
        self,
        *,
        gemini: Optional[GeminiClient] = None,
        memory: Optional[MemoryManager] = None,
    ) -> None:
        self.gemini = gemini or GeminiClient()
        self.permissions = PermissionManager()
        self.validator = ToolValidator()
        self.audit = AuditLogger()
        self.tools = ToolRegistry(self.permissions, self.validator, self.audit)
        self.files = WorkspaceFileManager(self.validator)
        self.memory = memory or MemoryManager()

        self._register_default_tools()
        self.agents = build_specialist_registry(self.gemini, self.tools)
        self.orchestrator = Orchestrator(self.agents, self.permissions)

    def _register_default_tools(self) -> None:
        self.tools.register(
            RegisteredTool("workspace_write", "Write a file inside workspace/", "write_file", self.files.write_file)
        )
        self.tools.register(
            RegisteredTool("workspace_read", "Read a file inside workspace/", "read_file", self.files.read_file)
        )
        self.tools.register(
            RegisteredTool("workspace_list", "List directory inside workspace/", "list_dir", self.files.list_dir)
        )
        self.tools.register(
            RegisteredTool(
                "workspace_delete",
                "Delete a file inside workspace/ (requires approval)",
                "delete_file",
                self.files.delete_file,
                requires_approval=True,
            )
        )
        self.tools.register(
            RegisteredTool("launch_app", "Launch an allowlisted Windows app", "launch_app", launch_allowed_app)
        )
        self.tools.register(
            RegisteredTool(
                "capture_screenshot",
                "Capture desktop screenshot into workspace/",
                "capture_screenshot",
                lambda output_path: capture_screenshot_to(output_path, self.validator),
            )
        )
        self.tools.register(
            RegisteredTool("validate_url", "Validate http/https URL", "validate_url", validate_navigation_url)
        )
        self.tools.register(
            RegisteredTool("browser_capabilities", "Inspect browser automation libs", "read_caps", get_browser_capabilities)
        )
        self.tools.register(
            RegisteredTool("office_capabilities", "Inspect Office automation libs", "read_caps", get_office_capabilities)
        )

    def plan_and_execute(
        self,
        *,
        user_id: str,
        goal: str,
        selected_agents: Optional[List[str]] = None,
        dry_run: bool = False,
    ) -> Dict[str, Any]:
        decision = self.permissions.evaluate(user_id, "master_plan", goal)
        if decision == SecurityDecision.BLOCKED:
            self.audit.log(user_id, "master_agent", "plan_and_execute", "blocked", f"Blocked goal: {goal[:120]}")
            return {
                "status": "blocked",
                "goal": goal,
                "error": "Goal blocked by independent security manager (or emergency stop active).",
                "results": [],
            }

        if dry_run:
            routed = selected_agents or self.orchestrator.router.route(goal)
            return {
                "status": "dry_run",
                "goal": goal,
                "planned_agents": routed,
                "results": [],
            }

        outcome = self.orchestrator.orchestrate(user_id=user_id, goal=goal, selected_agents=selected_agents)
        summary = f"Status: {outcome['status']} | Specialists: {', '.join(outcome['agents_invoked'])}"
        self.memory.record_task(user_id, goal, outcome["status"], summary)
        self.audit.log(user_id, "master_agent", "plan_and_execute", outcome["status"], summary)
        return outcome

    def status(self) -> Dict[str, Any]:
        return {
            "app": "AIVIS Universal Super-Agent",
            "gemini_configured": self.gemini.configured,
            "gemini_model": self.gemini.default_model,
            "specialist_count": len(self.agents),
            "tool_count": len(self.tools.list_tools()),
            "emergency_stopped": self.permissions.emergency_stopped,
            "automation": get_automation_capabilities(),
            "browser": get_browser_capabilities(),
            "office": get_office_capabilities(),
        }
