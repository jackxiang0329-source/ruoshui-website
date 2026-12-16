import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("prepare_apt", Path(__file__).with_name("prepare-rhmath-ubuntu-apt.py"))
apt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(apt)


class QuarantineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.directory = self.root / "sources.list.d"
        self.directory.mkdir()
        self.ubuntu = self.directory / "ubuntu.sources"
        self.ubuntu.write_text("Types: deb\nURIs: http://archive.ubuntu.com/ubuntu\nSuites: noble\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n")
        self.original = self.ubuntu.read_bytes()

    def tearDown(self):
        self.assertEqual(self.ubuntu.read_bytes(), self.original)

    def write(self, name, text):
        path = self.directory / name
        path.write_text(text)
        return path

    def test_list_and_idempotence(self):
        p = self.write("microsoft-prod.list", f"deb [signed-by=/etc/apt/keyrings/microsoft.gpg] {apt.TARGET}/ noble main\n")
        raw = p.read_bytes()
        self.assertEqual(apt.quarantine(self.root), 1)
        self.assertFalse(p.exists())
        self.assertEqual(p.with_name(p.name + ".disabled-rhmath").read_bytes(), raw)
        self.assertEqual(apt.quarantine(self.root), 0)

    def test_deb822(self):
        p = self.write("microsoft.sources", f"Types: deb\nURIs: {apt.TARGET}\nSuites: noble\nComponents: main\nSigned-By: /key\n")
        self.assertEqual(apt.quarantine(self.root), 1)
        self.assertFalse(p.exists())

    def test_absent_and_other_microsoft_feed(self):
        p = self.write("other.list", "deb https://packages.microsoft.com/repos/azure-cli noble main\n")
        self.assertEqual(apt.quarantine(self.root), 0)
        self.assertTrue(p.exists())

    def test_mixed_list(self):
        p = self.write("mixed.list", f"deb {apt.TARGET} noble main\ndeb http://archive.ubuntu.com/ubuntu noble main\n")
        with self.assertRaises(ValueError):
            apt.quarantine(self.root)
        self.assertTrue(p.exists())

    def test_mixed_deb822_stanzas_and_continuation(self):
        for content in (f"Types: deb\nURIs: {apt.TARGET}\n\nTypes: deb\nURIs: http://archive.ubuntu.com/ubuntu\n", f"Types: deb\nURIs: {apt.TARGET}\n http://archive.ubuntu.com/ubuntu\n"):
            p = self.write("mixed.sources", content)
            with self.assertRaises(ValueError):
                apt.quarantine(self.root)
            self.assertTrue(p.exists())

    def test_shared_main_refused(self):
        (self.root / "sources.list").write_text(f"deb {apt.TARGET} noble main\n")
        with self.assertRaises(ValueError):
            apt.quarantine(self.root)

    def test_backup_conflict(self):
        p = self.write("microsoft.list", f"deb {apt.TARGET} noble main\n")
        self.write(p.name + ".disabled-rhmath", "existing")
        with self.assertRaises(ValueError):
            apt.quarantine(self.root)
        self.assertTrue(p.exists())

    def test_symlink_refused(self):
        p = self.root / "outside.list"
        p.write_text(f"deb {apt.TARGET} noble main\n")
        (self.directory / "microsoft.list").symlink_to(p)
        with self.assertRaises(ValueError):
            apt.quarantine(self.root)
        self.assertTrue(p.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
