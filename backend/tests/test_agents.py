import unittest
from pathlib import Path
import tempfile

from backend.agents.registry import SPECIALIST_DEFS, build_specialist_registry
from backend.ai.gemini_client import GeminiClient
from backend.security.audit_logger import AuditLogger
from backend.security.permission_manager import PermissionManager
from backend.security.tool_validator import ToolValidator
from backend.tools.tool_registry import ToolRegistry


class TestSpecialistAgents(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.gemini = GeminiClient(api_key="")
        self.validator = ToolValidator(allowed_roots=[Path(self.tmp.name)])
        self.tools = ToolRegistry(PermissionManager(), self.validator, AuditLogger())
        self.agents = build_specialist_registry(self.gemini, self.tools)

    def tearDown(self):
        self.tmp.cleanup()

    def test_exact_25_specialists_registered(self):
        self.assertEqual(len(SPECIALIST_DEFS), 25)
        self.assertEqual(len(self.agents), 25)

    def test_specialist_blocks_disallowed_tool(self):
        agent = self.agents["voice_agent"]
        res = agent.run(
            user_id="user-1",
            task_prompt="Try to delete a file",
            tool_call={"name": "workspace_delete", "args": {"path": "x.txt"}},
        )
        self.assertEqual(res.status, "blocked")
        self.assertFalse(res.verified)

    def test_specialist_honestly_reports_missing_gemini_key(self):
        agent = self.agents["research_agent"]
        res = agent.run(user_id="user-1", task_prompt="Research AI agents")
        self.assertEqual(res.status, "completed")
        self.assertIn("GEMINI_API_KEY not configured", res.output)


if __name__ == "__main__":
    unittest.main()
