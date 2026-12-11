import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db, scan
from analysis_views import directory_view, growth_alert, retention_preview
from daily_scan import daily

class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.base=Path(self.tmp.name)
        self.root=self.base/"data"
        self.root.mkdir()
        self.path=self.base/"history.sqlite3"
        self.db=open_db(self.path)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_directory_totals(self):
        a=self.root/"alpha"
        a.mkdir()
        (a/"one").write_bytes(b"1234")
        (self.root/"file").write_bytes(b"123")
        scan(self.db,self.root,self.path)
        top=directory_view(self.db,self.root,limit=1)
        self.assertEqual(top["logical_bytes"],7)
        self.assertEqual(top["entries"][0]["name"],"alpha")
        self.assertEqual(top["other_bytes"],3)
        child=directory_view(self.db,self.root,"alpha")
        self.assertEqual(child["logical_bytes"],4)
        self.assertEqual(child["entries"][0]["kind"],"file")
        with self.assertRaises(ValueError):
            directory_view(self.db,self.root,"../other")

    def test_prefix_boundary_and_literal_wildcards(self):
        for name,n in (("alpha",2),("alpha2",7),("100%_资料",3),("100ab资料",9)):
            d=self.root/name
            d.mkdir()
            (d/"x").write_bytes(b"x"*n)
        scan(self.db,self.root,self.path)
        self.assertEqual(directory_view(self.db,self.root,"alpha")["logical_bytes"],2)
        self.assertEqual(directory_view(self.db,self.root,"100%_资料")["logical_bytes"],3)

    def test_retention_preview_only(self):
        a=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE snapshots SET finished=? WHERE id=?",(int(time.time())-401*86400,a["snapshot"]))
        b=scan(self.db,self.root,self.path)
        result=retention_preview(self.db)
        self.assertEqual(result["candidate_count"],1)
        self.assertEqual(result["candidates"][0]["id"],a["snapshot"])
        self.assertEqual(self.db.execute("SELECT count(*) FROM snapshots").fetchone()[0],2)
        with self.assertRaises(ValueError):
            retention_preview(self.db,30)

    def test_growth_alert(self):
        self.assertEqual(growth_alert(self.db,self.root)["status"],"insufficient_history")
        a=scan(self.db,self.root,self.path)
        b=scan(self.db,self.root,self.path)
        with self.db:
            self.db.execute("UPDATE volume_samples SET device='x',total=1000,free=900 WHERE snapshot=?",(a["snapshot"],))
            self.db.execute("UPDATE volume_samples SET device='x',total=1000,free=700 WHERE snapshot=?",(b["snapshot"],))
        result=growth_alert(self.db,self.root,100)
        self.assertEqual(result["status"],"alert")
        self.assertEqual(result["delta_bytes"],200)

    def test_daily_interval(self):
        self.assertEqual(daily(self.db,self.root,self.path)["status"],"scanned")
        self.assertEqual(daily(self.db,self.root,self.path)["status"],"not_due")
        self.assertEqual(self.db.execute("SELECT count(*) FROM snapshots").fetchone()[0],1)

if __name__=="__main__":
    unittest.main()
