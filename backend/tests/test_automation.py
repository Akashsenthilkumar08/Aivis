import tempfile
import unittest
from pathlib import Path

from backend.automation.browser_control import validate_navigation_url
from backend.automation.file_manager import WorkspaceFileManager
from backend.automation.windows_control import launch_allowed_app
from backend.security.tool_validator import ToolValidationError, ToolValidator


class TestAutomation(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.validator = ToolValidator(allowed_roots=[Path(self.tmp.name)])
        self.fm = WorkspaceFileManager(validator=self.validator)

    def tearDown(self):
        self.tmp.cleanup()

    def test_workspace_file_crud_and_boundary(self):
        target = Path(self.tmp.name) / "hello.txt"
        written = self.fm.write_file(target, "hello aivis")
        self.assertTrue(written["written"])
        read = self.fm.read_file(target)
        self.assertEqual(read["content"], "hello aivis")
        listed = self.fm.list_dir(self.tmp.name)
        self.assertIn("hello.txt", listed["entries"])
        deleted = self.fm.delete_file(target)
        self.assertTrue(deleted["deleted"])

        with self.assertRaises(ToolValidationError):
            self.fm.write_file(Path(self.tmp.name).parent / "escape.txt", "no")

    def test_rejects_unlisted_app_launch(self):
        res = launch_allowed_app("unknown_danger_app")
        self.assertFalse(res["launched"])

    def test_url_validation(self):
        self.assertTrue(validate_navigation_url("https://github.com")["ok"])
        self.assertFalse(validate_navigation_url("javascript:alert(1)")["ok"])


if __name__ == "__main__":
    unittest.main()
