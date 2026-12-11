import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from build_manifest import manifest,VERSION
from prepare_preview_release import prepare,EXPECTED_JOBS,EXE_CHECKS,GUI_CHECKS

class PreviewGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.base=Path(self.tmp.name)
        self.art=self.base/"artifact"
        self.art.mkdir()
        exe=self.art/"RuoshuiDiskTimeMachine.exe"
        exe.write_bytes(b"test-only")
        self.commit="a"*40
        m=manifest(exe,self.commit)
        (self.art/"version.json").write_text(json.dumps(m),encoding="utf-8")
        (self.art/"SHA256SUMS.txt").write_text(m["sha256"]+"  "+exe.name+"\n",encoding="ascii")
        (self.art/"acceptance.json").write_text(json.dumps(dict(status="ok",count=9,checks=sorted(EXE_CHECKS))),encoding="utf-8")
        self.gui=self.base/"gui.json"
        self.gui.write_text(json.dumps(dict(status="ok",count=9,checks=sorted(GUI_CHECKS))),encoding="utf-8")
        self.run=dict(id=123,head_sha=self.commit,status="completed",conclusion="success",
                      event="push",head_branch="feat/disk-time-machine-readonly",path=".github/workflows/disk-time-machine-test.yml")
        self.jobs=dict(total_count=7,jobs=[dict(name=n,status="completed",conclusion="success") for n in sorted(EXPECTED_JOBS)])
        self.out=self.base/"preview.zip"

    def tearDown(self):
        self.tmp.cleanup()

    def prepare(self):
        return prepare(self.art,self.gui,self.run,self.jobs,self.commit,123,VERSION,self.out)

    def test_valid_and_exclusive_zip(self):
        self.assertEqual(self.prepare()["status"],"prepared")
        with zipfile.ZipFile(self.out) as z:
            self.assertEqual(len(z.namelist()),6)
            self.assertEqual(json.loads(z.read("release-source.json"))["commit"],self.commit)
        with self.assertRaises(FileExistsError):
            self.prepare()

    def test_failed_job_rejected(self):
        self.jobs["jobs"][0]["conclusion"]="failure"
        with self.assertRaises(ValueError):
            self.prepare()
        self.assertFalse(self.out.exists())

    def test_wrong_commit_rejected(self):
        self.run["head_sha"]="b"*40
        with self.assertRaises(ValueError):
            self.prepare()

    def test_modified_binary_rejected(self):
        (self.art/"RuoshuiDiskTimeMachine.exe").write_bytes(b"tampered!")
        with self.assertRaises(ValueError):
            self.prepare()

    def test_incomplete_report_rejected(self):
        self.gui.write_text('{"status":"ok","count":9,"checks":[]}',encoding="utf-8")
        with self.assertRaises(ValueError):
            self.prepare()

if __name__=="__main__":
    unittest.main()
