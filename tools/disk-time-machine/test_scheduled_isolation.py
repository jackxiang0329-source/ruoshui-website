import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db,scan
from isolation_plan import preview
from scheduled_entry import run,write_report

class ScheduledTests(unittest.TestCase):
    def test_scheduled_report_and_interval(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            root=p/"files"
            root.mkdir()
            (root/"a").write_bytes(b"abc")
            db=p/"history.sqlite3"
            result=run(root,db)
            self.assertEqual(result["status"],"scanned")
            self.assertEqual(result["files"],1)
            self.assertNotIn("root",result)
            self.assertEqual(run(root,db)["status"],"not_due")
            report=p/"state"/"last.json"
            write_report(report,result)
            self.assertEqual(json.loads(report.read_text(encoding="utf-8")),result)
            self.assertEqual(list(report.parent.iterdir()),[report])

    def test_failure_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            result=run(p/"missing",p/"history.sqlite3")
            self.assertEqual(result["status"],"failed")
            self.assertNotIn("root",result)

class IsolationTests(unittest.TestCase):
    def test_preview_never_moves_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"data"
            cache=root/"AppData"/"Local"/"Temp"
            cache.mkdir(parents=True)
            f=cache/"old.tmp"
            f.write_bytes(b"abc")
            old=time.time()-10*86400
            os.utime(f,(old,old))
            rel=str(f.relative_to(root))
            dbpath=Path(tmp)/"history.sqlite3"
            db=open_db(dbpath)
            try:
                scan(db,root,dbpath)
                result=preview(db,root,[rel,rel,"../outside"])
                self.assertEqual(len(result["candidates"]),1)
                self.assertEqual(len(result["blocked"]),1)
                self.assertEqual(result["candidate_logical_bytes"],3)
                self.assertFalse(result["move_authorized"])
                self.assertFalse(result["delete_authorized"])
                self.assertEqual(f.read_bytes(),b"abc")
            finally:
                db.close()

if __name__=="__main__":
    unittest.main()
