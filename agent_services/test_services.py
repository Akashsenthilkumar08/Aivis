"""
Automated security & functional tests for AIVIS / NEXUS AI agent_services.
Run: python -m unittest agent_services/test_services.py -v
"""

import os
import tempfile
import time
import unittest
from pathlib import Path

from agent_services.account_manager import AccountManager, mask_email, redact_audit_text
from agent_services.browser_session_manager import BrowserSessionManager
from agent_services.integration_manager import IntegrationManager
from agent_services.notification_manager import NotificationManager
from agent_services.oauth_manager import OAuthManager, is_token_expired
from agent_services.recovery_manager import RecoveryManager
from agent_services.secure_vault import SecureVault
from agent_services.verification_agent import VerificationAgent


class TestAgentServices(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["AIVIS_VAULT_FORCE_FILE"] = "1"
        self.vault = SecureVault(fallback_dir=self.tmp.name, master_key="test-master-key-32-chars")

    def tearDown(self):
        self.tmp.cleanup()

    def test_vault_encrypts_tokens_and_rejects_raw_passwords(self):
        with self.assertRaises(ValueError):
            self.vault.store_tokens("user-a", "acct-1", {"password": "raw-password-forbidden"})

        self.vault.store_tokens("user-a", "acct-1", {"access_token": "tok_secret_123", "expires_at": time.time() + 3600})
        loaded_a = self.vault.load_tokens("user-a", "acct-1")
        self.assertEqual(loaded_a["access_token"], "tok_secret_123")
        # Cross-user read returns None
        self.assertIsNone(self.vault.load_tokens("user-b", "acct-1"))
        # Delete works
        self.assertTrue(self.vault.delete_tokens("user-a", "acct-1"))
        self.assertIsNone(self.vault.load_tokens("user-a", "acct-1"))

    def test_oauth_pkce_and_expiration(self):
        os.environ["GOOGLE_OAUTH_CLIENT_ID"] = "google-test-client-id"
        oauth = OAuthManager()
        auth = oauth.start_authorization("user-a", "google", "http://localhost:9000/cb")
        self.assertIn("code_challenge_method=S256", auth["authorization_url"])
        self.assertIn("accounts.google.com", auth["authorization_url"])
        # Cross-user state consumption must be denied
        with self.assertRaises(PermissionError):
            oauth.consume_state(auth["state"], "user-b")
        # Expired token detection
        self.assertTrue(is_token_expired({"expires_at": time.time() - 10}))
        self.assertFalse(is_token_expired({"expires_at": time.time() + 600}))
        del os.environ["GOOGLE_OAUTH_CLIENT_ID"]

    def test_account_isolation_masking_and_revocation(self):
        mgr = AccountManager(vault=self.vault)
        acct_a = mgr.connect_account(
            "user-a",
            "google",
            "akash.kumar@gmail.com",
            ["openid", "email"],
            {"access_token": "tok_a", "expires_at": time.time() + 3600},
        )
        self.assertEqual(mask_email("akash.kumar@gmail.com"), "a****r@gmail.com")
        self.assertEqual(len(mgr.list_accounts("user-a")), 1)
        self.assertEqual(len(mgr.list_accounts("user-b")), 0)

        with self.assertRaises(PermissionError):
            mgr.disconnect_account("user-b", acct_a.id)

        revoked = mgr.disconnect_account("user-a", acct_a.id, revoke=True)
        self.assertEqual(revoked.status, "revoked")
        self.assertFalse(revoked.agent_enabled)
        self.assertEqual(revoked.scopes, [])
        self.assertNotIn("tok_a", str(mgr.get_audit_logs("user-a")))
        self.assertEqual(redact_audit_text("Authorization: Bearer abc.def.ghi"), "Authorization: [REDACTED]")

    def test_browser_profile_isolation(self):
        bm = BrowserSessionManager(base_dir=Path(self.tmp.name) / "profiles")
        p_a = bm.register_profile("user-a", "Work Chrome", "chrome", ["github.com"])
        self.assertEqual(len(bm.list_profiles("user-a")), 1)
        self.assertEqual(len(bm.list_profiles("user-b")), 0)
        with self.assertRaises(PermissionError):
            bm.get_owned_profile("user-b", p_a.id)

    def test_recovery_checkpoints_and_honest_verification(self):
        store = Path(self.tmp.name) / "tasks.json"
        rec = RecoveryManager(store_path=store)
        task = rec.create_task("user-a", "Summarize Gmail", ["Check auth", "Fetch unread", "Verify"], dry_run=True)
        rec.checkpoint_step("user-a", task.task_id, "step_1", "completed")
        rec.checkpoint_step("user-a", task.task_id, "step_2", "failed", error="Timeout")
        self.assertTrue(rec.can_retry_step("user-a", task.task_id, "step_2"))
        remaining = rec.resume_interrupted("user-a", task.task_id)
        self.assertEqual(len(remaining), 2)

        with self.assertRaises(PermissionError):
            rec.cancel_task("user-b", task.task_id)

        # Verification honesty
        va = VerificationAgent()
        out_file = Path(self.tmp.name) / "report.txt"
        out_file.write_text("ok", encoding="utf-8")
        c1 = va.verify_file_created(out_file)
        c2 = va.verify_api_result(503)
        summary = va.summarize_task([c1, c2])
        self.assertFalse(summary["completed"])
        self.assertEqual(summary["status"], "incomplete")

    def test_integrations_and_notifications(self):
        im = IntegrationManager()
        svcs = im.list_integrations()
        self.assertTrue(any(s["id"] == "github" for s in svcs))

        nm = NotificationManager()
        note = nm.notify("user-a", "approval_required", "Approve Email", "Send summary email?")
        self.assertEqual(len(nm.list_for_user("user-b")), 0)
        with self.assertRaises(PermissionError):
            nm.mark_read("user-b", note.id)
        nm.mark_read("user-a", note.id)
        self.assertEqual(len(nm.list_for_user("user-a", unread_only=True)), 0)


if __name__ == "__main__":
    unittest.main()
