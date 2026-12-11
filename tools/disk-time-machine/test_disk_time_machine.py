import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db, scan, compare, recent, classify, PERIODS

class DiskTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.root = self.base / "data"
        self.root.mkdir()
        self.path = self.base / "history.sqlite3"
        self.db = open_db(self.path)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_all_periods_missing(self):
        scan(self.db,self.root,self.path)
        for days in PERIODS:
            self.assertEqual(compare(self.db,self.root,days)["status"],"insufficient_history")

    def test_delta(self):
        (self.root/"grow").write_bytes(b"123")
        (self.root/"gone").write_bytes(b"12")
        first = scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400 WHERE id=?",(first["snapshot"],))
        (self.root/"grow").write_bytes(b"12345")
        (self.root/"gone").unlink()
        (self.root/"new").write_bytes(b"1234")
        scan(self.db,self.root,self.path)
        report = compare(self.db,self.root,7)
        self.assertEqual(report["status"],"ok")
        self.assertEqual(report["net_bytes"],4)
        self.assertEqual(report["added_bytes"],4)
        self.assertEqual(report["removed_bytes"],2)
        self.assertEqual(report["expanded_bytes"],2)
        self.assertEqual(len(report["top_changes"]),3)

    def test_incomplete_scan(self):
        first=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400,errors=1 WHERE id=?",(first["snapshot"],))
        scan(self.db,self.root,self.path)
        self.assertEqual(compare(self.db,self.root,7)["status"],"incomplete_scan")

    def test_volume_delta_on_incomplete_scan(self):
        first=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400,errors=1 WHERE id=?",(first["snapshot"],))
        second=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE volume_samples SET device='test',total=1000,free=800 WHERE snapshot=?",(first["snapshot"],))
            self.db.execute("UPDATE volume_samples SET device='test',total=1000,free=700 WHERE snapshot=?",(second["snapshot"],))
        report=compare(self.db,self.root,7)
        self.assertEqual(report["status"],"incomplete_scan")
        self.assertEqual(report["volume_used_delta_bytes"],100)
        self.assertNotIn("removed_bytes",report)

    def test_coverage_change(self):
        first=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400,skipped=999 WHERE id=?",(first["snapshot"],))
        scan(self.db,self.root,self.path)
        self.assertEqual(compare(self.db,self.root,7)["status"],"coverage_changed")

    def test_equal_skip_counts_different_paths(self):
        a=scan(self.db,self.root,self.path)
        b=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400 WHERE id=?",(a["snapshot"],))
            self.db.execute("UPDATE snapshots SET skipped=1 WHERE id IN (?,?)",(a["snapshot"],b["snapshot"]))
            self.db.executemany("INSERT INTO scan_exclusions VALUES (?,?,?)",
                [(a["snapshot"],"first","reparse"),(b["snapshot"],"second","reparse")])
        self.assertEqual(compare(self.db,self.root,7)["status"],"coverage_changed")
        with self.db:
            self.db.execute("UPDATE scan_exclusions SET path='first' WHERE snapshot=?",(b["snapshot"],))
        self.assertEqual(compare(self.db,self.root,7)["status"],"ok")
        with self.db:
            self.db.execute("DELETE FROM scan_coverage WHERE snapshot=?",(a["snapshot"],))
        self.assertEqual(compare(self.db,self.root,7)["status"],"coverage_unknown")

    def test_database_exclusion_recorded(self):
        path=self.root/"local.sqlite3"
        db=open_db(path)
        try:
            result=scan(db,self.root,path)
            self.assertTrue(result["partial"])
            self.assertIn(("local.sqlite3","history_database"),
                db.execute("SELECT path,reason FROM scan_exclusions WHERE snapshot=?",(result["snapshot"],)).fetchall())
        finally:
            db.close()

    def test_recent(self):
        (self.root/"notes.tex").write_text("abc",encoding="utf-8")
        scan(self.db,self.root,self.path)
        report=recent(self.db,self.root,7)
        self.assertEqual(report["top_files"][0]["risk"],"protected")
        self.assertEqual(report["top_files"][0]["logical_bytes"],3)

    def test_protection(self):
        self.assertEqual(classify(str(Path("repo")/".git"/"objects"/"aa")),"protected")
        self.assertEqual(classify(str(Path("Windows")/"anything")),"protected")
        self.assertEqual(classify(str(Path("repo")/".env.local")),"protected")
        self.assertEqual(classify("random.bin"),"unknown")
        self.assertEqual(classify(str(Path("AppData")/"Local"/"Temp"/"foo.tmp")),"review_temp")

if __name__=="__main__":
    unittest.main()
