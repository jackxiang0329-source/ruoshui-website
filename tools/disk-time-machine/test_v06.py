import os
import sqlite3
from history_backup import backup
import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db,scan
from storage_metrics import add_protected
from safety_review import review
from treemap import rectangles
from risk_catalog import explain

class TreemapTests(unittest.TestCase):
    def test_proportional_area_and_bounds(self):
        entries=[dict(name=str(i),logical_bytes=n) for i,n in enumerate([60,25,15,0])]
        r=rectangles(entries,400,300)
        self.assertEqual(len(r),3)
        self.assertAlmostEqual(sum(e["w"]*e["h"] for e in r),120000)
        for e in r:
            self.assertAlmostEqual(e["w"]*e["h"],1200*e["logical_bytes"])
            self.assertGreaterEqual(e["x"],0)
            self.assertGreaterEqual(e["y"],0)
            self.assertLessEqual(e["x"]+e["w"],400.000001)
            self.assertLessEqual(e["y"]+e["h"],300.000001)
        for i,a in enumerate(r):
            for b in r[i+1:]:
                overlap=max(0,min(a["x"]+a["w"],b["x"]+b["w"])-max(a["x"],b["x"]))*max(0,min(a["y"]+a["h"],b["y"]+b["h"])-max(a["y"],b["y"]))
                self.assertAlmostEqual(overlap,0)

    def test_empty(self):
        self.assertEqual(rectangles([],400,300),[])
        self.assertEqual(rectangles([dict(logical_bytes=10)],0,300),[])

class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        base=Path(self.tmp.name)
        self.root=base/"data"
        self.root.mkdir()
        self.cache=self.root/"AppData"/"Local"/"Temp"
        self.cache.mkdir(parents=True)
        self.file=self.cache/"sample.tmp"
        self.file.write_bytes(b"abc")
        old=time.time()-10*86400
        os.utime(self.file,(old,old))
        self.relative=str(self.file.relative_to(self.root))
        self.dbpath=base/"history.sqlite3"
        self.db=open_db(self.dbpath)
        scan(self.db,self.root,self.dbpath)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_review_does_not_authorize_delete(self):
        result=review(self.db,self.root,self.relative)
        self.assertEqual(result["status"],"manual_review")
        self.assertFalse(result["delete_authorized"])
        self.assertEqual(self.file.read_bytes(),b"abc")

    def test_current_protection_blocks_old_candidate(self):
        add_protected(self.db,self.cache)
        self.assertEqual(review(self.db,self.root,self.relative)["status"],"blocked")

    def test_changed_file_blocked(self):
        self.file.write_bytes(b"changed!")
        self.assertEqual(review(self.db,self.root,self.relative)["status"],"blocked")

    def test_invalid_paths(self):
        for path in ("../outside",str(self.file),"."):
            self.assertEqual(review(self.db,self.root,path)["status"],"blocked")

    def test_hardlink_blocked(self):
        try:
            os.link(self.file,self.cache/"other.tmp")
        except OSError as e:
            self.skipTest(str(e))
        self.assertEqual(review(self.db,self.root,self.relative)["status"],"blocked")

class CatalogTests(unittest.TestCase):
    def test_added_rules(self):
        self.assertEqual(explain(r"C:\Users\u\AppData\Local\NVIDIA\DXCache\a.bin")["risk"],"review_regenerable")
        self.assertEqual(explain(r"D:\Dropbox\cache\a.bin")["risk"],"protected")
        self.assertEqual(explain(r"C:\Users\u\.m2\repository\a.jar")["risk"],"review_required")

class BackupTests(unittest.TestCase):
    def test_backup_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/"source.sqlite3"
            dst=Path(tmp)/"backup.sqlite3"
            db=open_db(src)
            try:
                self.assertEqual(backup(src,dst)["status"],"ok")
                with self.assertRaises(FileExistsError):
                    backup(src,dst)
                copy=sqlite3.connect(dst)
                try:
                    self.assertEqual(copy.execute("PRAGMA quick_check").fetchone(),("ok",))
                finally:
                    copy.close()
            finally:
                db.close()

if __name__=="__main__":
    unittest.main()
