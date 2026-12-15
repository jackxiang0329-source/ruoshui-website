import json
import tempfile
import unittest
from pathlib import Path
from build_manifest import manifest
from verify_release import verify

class ReleaseVerifyTests(unittest.TestCase):
    def test_valid_and_changed_payload(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe=Path(tmp)/"sample.exe"
            m=Path(tmp)/"version.json"
            exe.write_bytes(b"abc")
            m.write_text(json.dumps(manifest(exe,"a"*40)),encoding="utf-8")
            self.assertEqual(verify(exe,m)["status"],"match")
            exe.write_bytes(b"abd")
            self.assertEqual(verify(exe,m)["status"],"mismatch")

    def test_bad_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe=Path(tmp)/"sample.exe"
            m=Path(tmp)/"version.json"
            exe.write_bytes(b"abc")
            data=manifest(exe,"a"*40)
            for patch in ({"filename":"other.exe"},{"size_bytes":True},{"sha256":"bad"},{"channel":"stable"}):
                m.write_text(json.dumps(dict(data,**patch)),encoding="utf-8")
                with self.assertRaises(ValueError):
                    verify(exe,m)

if __name__=="__main__":
    unittest.main()
