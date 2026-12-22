import tempfile
import unittest
from pathlib import Path

from backend.security.audit_logger import AuditLogger, redact_secrets
from backend.security.permission_manager import PermissionManager, SecurityDecision
from backend.security.tool_validator import ToolValidationError, ToolValidator


class TestSecurity(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.pm = PermissionManager()
        self.validator = ToolValidator(allowed_roots=[Path(self.tmp.name)])
        self.audit = AuditLogger()

    def tearDown(self):
        self.tmp.cleanup()

    def test_blocked_actions_and_keywords(self):
        self.assertEqual(self.pm.evaluate("u1", "financial_transaction"), SecurityDecision.BLOCKED)
        self.assertEqual(self.pm.evaluate("u1", "disable_firewall"), SecurityDecision.BLOCKED)
        self.assertEqual(self.pm.evaluate("u1", "generic", "please bypass mfa"), SecurityDecision.BLOCKED)

    def test_approval_required_and_grant_once(self):
        self.assertEqual(self.pm.evaluate("u1", "delete_file"), SecurityDecision.APPROVAL_REQUIRED)
        self.pm.grant_once("u1", "delete_file")
        self.assertEqual(self.pm.evaluate("u1", "delete_file"), SecurityDecision.ALLOWED)
        # Single-use token is consumed
        self.assertEqual(self.pm.evaluate("u1", "delete_file"), SecurityDecision.APPROVAL_REQUIRED)

    def test_emergency_stop_blocks_everything(self):
        self.pm.trigger_emergency_stop()
        self.assertEqual(self.pm.evaluate("u1", "read_file"), SecurityDecision.BLOCKED)
        self.pm.reset_emergency_stop()
        self.assertEqual(self.pm.evaluate("u1", "read_file"), SecurityDecision.ALLOWED)

    def test_path_traversal_blocked(self):
        with self.assertRaises(ToolValidationError):
            self.validator.validate_path(Path(self.tmp.name).parent / "outside.txt")

    def test_audit_redacts_secrets(self):
        entry = self.audit.log("u1", "agent", "call", "ok", "key=AIzaSyDummyKeyValue1234567890")
        self.assertNotIn("AIzaSyDummyKeyValue", entry.detail)
        self.assertIn("[REDACTED]", redact_secrets("Authorization: Bearer abc.def.ghi"))


if __name__ == "__main__":
    unittest.main()
