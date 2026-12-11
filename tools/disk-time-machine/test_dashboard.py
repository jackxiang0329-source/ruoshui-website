import tempfile
import unittest
from pathlib import Path
from disk_time_machine import open_db,scan
from snapshot_dashboard import overview,search
from history_maintenance import inspect_history

class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        base=Path(self.tmp.name)
        self.root=base/"data"
        self.root.mkdir()
        self.dbpath=base/"history.sqlite3"
        self.db=open_db(self.dbpath)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_no_snapshot(self):
        self.assertEqual(overview(self.db,self.root)["status"],"no_snapshot")
        self.assertEqual(search(self.db,self.root)["matches"],0)

    def test_overview_and_filters(self):
        (self.root/"论文.tex").write_bytes(b"1234")
        (self.root/"A%_资料.bin").write_bytes(b"abc")
        (self.root/"Axx资料.bin").write_bytes(b"x")
        scan(self.db,self.root,self.dbpath)
        s=overview(self.db,self.root)
        self.assertEqual((s["files"],s["logical_bytes"]),(3,8))
        self.assertEqual(sum(r["logical_bytes"] for r in s["risk_groups"]),8)
        self.assertEqual(search(self.db,self.root,"a%_资料")["matches"],1)
        self.assertEqual(search(self.db,self.root,min_bytes=4)["matches"],1)
        self.assertEqual(search(self.db,self.root,risk="protected")["matches"],1)
        with self.assertRaises(ValueError):
            search(self.db,self.root,risk="invalid")

    def test_history_diagnostics(self):
        (self.root/"file.bin").write_bytes(b"abc")
        scan(self.db,self.root,self.dbpath)
        report=inspect_history(self.dbpath)
        self.assertEqual(report["status"],"ok")
        self.assertEqual((report["snapshots"],report["records"]),(1,1))
        self.assertGreater(report["page_bytes"],0)
        self.assertGreaterEqual(report["unused_page_bytes"],0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM files").fetchone()[0],1)

    def test_paging_stays_on_snapshot(self):
        for i in range(105):
            (self.root/f"file{i:03}.bin").write_bytes(b"x")
        s=scan(self.db,self.root,self.dbpath)
        a=search(self.db,self.root,limit=100)
        (self.root/"extra.bin").write_bytes(b"zz")
        scan(self.db,self.root,self.dbpath)
        b=search(self.db,self.root,limit=100,offset=100,snapshot=s["snapshot"])
        self.assertEqual(a["matches"],105)
        self.assertEqual(b["matches"],105)
        self.assertEqual(len(b["files"]),5)
        self.assertFalse({r["path"] for r in a["files"]}&{r["path"] for r in b["files"]})
        self.assertEqual(search(self.db,self.root)["matches"],106)

class ManifestTests(unittest.TestCase):
    def test_preview_manifest(self):
        import hashlib
        from build_manifest import manifest
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"sample.exe"
            p.write_bytes(b"test artifact")
            m=manifest(p,"a"*40)
            self.assertEqual(m["version"],"1.0.0-rc.12")
            self.assertEqual(m["sha256"],hashlib.sha256(b"test artifact").hexdigest())
            self.assertEqual(m["size_bytes"],13)
            self.assertFalse(m["signed"])
            self.assertEqual(m["channel"],"preview")
            with self.assertRaises(ValueError):
                manifest(p,"invalid")

class MaintenanceTests(unittest.TestCase):
    def test_compact_copy_keeps_source(self):
        from history_maintenance import compact_copy,inspect_history
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            source=base/"history.sqlite3"
            target=base/"compact.sqlite3"
            root=base/"data"
            root.mkdir()
            (root/"one").write_bytes(b"abc")
            db=open_db(source)
            try:
                scan(db,root,source)
                before=source.read_bytes()
                result=compact_copy(source,target)
                self.assertEqual(result["status"],"ok")
                self.assertEqual(source.read_bytes(),before)
                self.assertEqual(inspect_history(target)["records"],1)
                with self.assertRaises(FileExistsError):
                    compact_copy(source,target)
            finally:
                db.close()

    def test_synthetic_stress_fixture(self):
        from stress_history import stress
        result=stress(100)
        self.assertEqual(result["total_rows"],200)
        self.assertGreater(result["database_bytes"],0)

if __name__=="__main__":
    unittest.main()
