import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from build_manifest import manifest
from disk_time_machine import open_db
from incremental_shadow import shadow

class ShadowTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.db=open_db(Path(self.tmp.name)/"db.sqlite3")
        self.root=r"C:\data"
        with self.db:
            self.db.executemany("INSERT INTO snapshots(id,root,started,finished) VALUES (?,?,?,?)",
                [(1,self.root,1,2),(2,self.root,3,4)])
            self.db.executemany("INSERT INTO files VALUES (?,?,?,?,?)",
                [(1,"a.bin",3,1,"unknown"),(2,"a.bin",5,2,"unknown")])
        self.before=dict(status="ok",volume_serial=7,journal_id="8",next_usn="100")
        self.window=dict(self.before,next_usn="110",cursor="110",
            records=[dict(usn="101",file_id="9",reason=2,attributes=32)])
        self.m=dict(file_id="9",serial=7,directory=False,delete_pending=False,
            attributes=32,links=1,logical_bytes=5,allocation_bytes=4096,path=r"C:\data\a.bin")

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def run_shadow(self,canonical=None,changed_root=False):
        root_meta=dict(file_id="100",serial=7,directory=True,delete_pending=False,attributes=16,path=canonical or self.root)
        calls=[]
        def root_reader(p,include_path=False):
            calls.append(p)
            return dict(root_meta,file_id="101" if changed_root and len(calls)>1 else "100")
        with patch("incremental_shadow.root_key",return_value=self.root):
            return shadow(self.db,self.root,1,2,self.before,self.window,
                reader=lambda *a,**k:self.m,path_reader=lambda p:self.m,root_reader=root_reader)

    def test_matching_length_delta(self):
        result=self.run_shadow()
        self.assertEqual(result["status"],"shadow_match")
        self.assertEqual(result["logical_delta"],2)
        self.assertFalse(result["incremental_written"])
        self.assertEqual(self.db.execute("SELECT count(*) FROM snapshots").fetchone()[0],2)

    def test_root_alias_requires_identity(self):
        self.m["path"]=r"C:\long folder\a.bin"
        self.assertEqual(self.run_shadow(canonical=r"C:\long folder")["status"],"shadow_match")
        self.assertEqual(self.run_shadow(canonical=r"C:\long folder",changed_root=True)["reason"],"root_identity")

    def test_sibling_and_other_volume_fallback(self):
        for p in (r"C:\data2\a.bin",r"D:\data\a.bin",r"C:\data\..\other\a.bin"):
            self.m["path"]=p
            self.assertEqual(self.run_shadow()["reason"],"outside_root")

    def test_structural_event_falls_back(self):
        self.window["records"][0]["reason"]=0x100
        self.assertEqual(self.run_shadow()["reason"],"structural_or_unsupported_event")

    def test_missing_event_detected(self):
        with self.db:
            self.db.execute("INSERT INTO files VALUES (2,'missing.bin',99,1,'unknown')")
        self.assertEqual(self.run_shadow()["reason"],"full_scan_disagreement")

    def test_link_and_incomplete_scan_fallback(self):
        self.m["links"]=2
        self.assertEqual(self.run_shadow()["reason"],"identity_or_link")
        with self.db:
            self.db.execute("UPDATE snapshots SET skipped=1 WHERE id=1")
        self.assertEqual(self.run_shadow()["reason"],"incomplete_baseline_or_current")

class EncodingTests(unittest.TestCase):
    def test_release_cli_legacy_encoding(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe=Path(tmp)/"sample.exe"
            m=Path(tmp)/"version.json"
            exe.write_bytes(b"abc")
            m.write_text(json.dumps(manifest(exe,"a"*40)),encoding="utf-8")
            env=dict(os.environ,PYTHONIOENCODING="cp1252")
            p=subprocess.run([sys.executable,str(Path(__file__).with_name("verify_release.py")),
                str(exe),str(m)],env=env,capture_output=True,check=True)
            self.assertEqual(json.loads(p.stdout)["status"],"match")

if __name__=="__main__":
    unittest.main()
