import os
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db,scan
from daily_scan import daily
from safety_review import review

class Rc11Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        base=Path(self.tmp.name)
        self.root=base/"data"
        self.root.mkdir()
        self.path=base/"history.sqlite3"
        self.db=open_db(self.path)
    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_daily_busy_and_retry(self):
        other=open_db(self.path)
        try:
            self.db.execute("PRAGMA busy_timeout=0")
            other.execute("BEGIN IMMEDIATE")
            self.assertEqual(daily(self.db,self.root,self.path)["status"],"busy")
            self.assertFalse(self.db.in_transaction)
            other.rollback()
            self.assertEqual(daily(self.db,self.root,self.path)["status"],"scanned")
            self.assertEqual(daily(self.db,self.root,self.path)["status"],"not_due")
            self.assertEqual(self.db.execute("SELECT count(*) FROM snapshots").fetchone()[0],1)
        finally:
            other.close()

    def test_clock_changed(self):
        scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=?",(int(time.time())+86400,))
        self.assertEqual(daily(self.db,self.root,self.path)["status"],"clock_changed")
        self.assertFalse(self.db.in_transaction)

    def test_review_rejects_partial_and_mismatched_identity(self):
        p=self.root/"AppData"/"Local"/"Temp"/"cache.tmp"
        p.parent.mkdir(parents=True)
        p.write_bytes(b"abc")
        old=time.time()-10*86400
        os.utime(p,(old,old))
        rel=str(p.relative_to(self.root))
        s=scan(self.db,self.root,self.path,detailed=True)
        with self.db:
            self.db.execute("UPDATE snapshots SET skipped=1 WHERE id=?",(s["snapshot"],))
        self.assertEqual(review(self.db,self.root,rel)["status"],"blocked")
        with self.db:
            self.db.execute("UPDATE snapshots SET skipped=0 WHERE id=?",(s["snapshot"],))
            self.db.execute("UPDATE file_metrics SET identity='different' WHERE snapshot=?",(s["snapshot"],))
        self.assertEqual(review(self.db,self.root,rel)["status"],"blocked")
        self.assertEqual(p.read_bytes(),b"abc")

if __name__=="__main__":
    unittest.main()
