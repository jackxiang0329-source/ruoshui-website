import os
import tempfile
import unittest
from pathlib import Path
from disk_time_machine import open_db, scan, storage_summary, trend, classify
from storage_metrics import add_protected, protection_match, normalized

class MetricsTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.base=Path(self.tmp.name)
        self.root=self.base/"files"
        self.root.mkdir()
        self.path=self.base/"history.sqlite3"
        self.db=open_db(self.path)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_protection_boundary(self):
        p=self.root/"project"
        p.mkdir()
        (p/"data.bin").write_bytes(b"abc")
        other=self.root/"project2"
        other.mkdir()
        (other/"data.bin").write_bytes(b"xyz")
        add_protected(self.db,p)
        self.assertFalse(protection_match(other,[normalized(p)]))
        s=scan(self.db,self.root,self.path)
        risks=dict(self.db.execute("SELECT path,risk FROM files WHERE snapshot=?",(s["snapshot"],)))
        self.assertEqual(risks[str(Path("project")/"data.bin")],"protected")
        self.assertEqual(risks[str(Path("project2")/"data.bin")],classify(other/"data.bin"))
        self.assertNotEqual(risks[str(Path("project2")/"data.bin")],"protected")

    def test_detailed_storage(self):
        f=self.root/"data"
        f.write_bytes(b"x"*4096)
        try:
            os.link(f,self.root/"link")
        except OSError as e:
            self.skipTest(str(e))
        result=scan(self.db,self.root,self.path,detailed=True)
        summary=result["storage"]
        self.assertEqual(result["logical_bytes"],8192)
        self.assertEqual(summary["sampled_paths"],2)
        self.assertEqual(summary["identified_paths"],2)
        self.assertEqual(summary["unique_measured_objects"],1)
        self.assertEqual(summary["hardlink_paths"],2)

    def test_missing_storage_not_counted(self):
        (self.root/"data").write_bytes(b"a")
        s=scan(self.db,self.root,self.path)
        self.assertEqual(storage_summary(self.db,s["snapshot"])["sampled_paths"],0)

    def test_trend_uses_only_real_samples(self):
        self.assertEqual(trend(self.db,self.root,30)["status"],"no_snapshot")
        a=scan(self.db,self.root,self.path)
        b=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=finished-7*86400 WHERE id=?",(a["snapshot"],))
        result=trend(self.db,self.root,30)
        self.assertEqual(len(result["points"]),2)
        self.assertEqual(len(trend(self.db,self.root,1)["points"]),1)
        self.assertTrue(all(p["used_bytes"]==p["total_bytes"]-p["free_bytes"] for p in result["points"]))

if __name__=="__main__":
    unittest.main()
