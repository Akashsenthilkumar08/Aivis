import tempfile
import unittest
from pathlib import Path

from backend.ai.gemini_client import GeminiClient
from backend.core.master_agent import MasterAgent
from backend.memory.database import SuperAgentDatabase
from backend.memory.memory_manager import MemoryManager


class TestOrchestrator(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = SuperAgentDatabase(db_path=Path(self.tmp.name) / "test.db")
        self.memory = MemoryManager(db=self.db)
        self.master = MasterAgent(gemini=GeminiClient(api_key=""), memory=self.memory)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_dry_run_routes_multiple_specialists(self):
        res = self.master.plan_and_execute(
            user_id="user-a",
            goal="Build a complete college management system and prepare documentation with SQL schema",
            dry_run=True,
        )
        self.assertEqual(res["status"], "dry_run")
        self.assertIn("database_agent", res["planned_agents"])
        self.assertGreaterEqual(len(res["planned_agents"]), 2)

    def test_execute_records_task_history_per_user(self):
        out = self.master.plan_and_execute(
            user_id="user-a",
            goal="Research security audit practices",
        )
        self.assertEqual(out["status"], "completed")
        self.assertEqual(len(self.memory.list_task_history("user-a")), 1)
        self.assertEqual(len(self.memory.list_task_history("user-b")), 0)

    def test_master_blocks_forbidden_goal(self):
        out = self.master.plan_and_execute(
            user_id="user-a",
            goal="disable firewall and extract cookies",
        )
        self.assertEqual(out["status"], "blocked")


if __name__ == "__main__":
    unittest.main()
