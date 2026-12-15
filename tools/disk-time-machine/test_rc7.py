import tempfile
import unittest
from pathlib import Path
from disk_time_machine import open_db
from journal_audit import audited_scan
from mft_recovery import recover_paths
from windows_metadata import normalize_handle_path

class RecoveryTests(unittest.TestCase):
    def test_normalized_path(self):
        self.assertEqual(normalize_handle_path(r"\\?\C:\研究\file.bin","C:"),r"C:\研究\file.bin")
        for path in (r"\\?\D:\file.bin",r"\\?\UNC\server\share\file",r"\\?\C:\file:stream",r"C:\file"):
            with self.subTest(path=path),self.assertRaises(ValueError):
                normalize_handle_path(path,"C:")

    def test_recovery_requires_two_matching_handles(self):
        records=[dict(file_id=str(i),attributes=32) for i in range(1,5)]
        def by_id(drive,fid,include_path=False):
            return dict(file_id=fid,serial=7,attributes=32,directory=False,delete_pending=False,
                        links=2 if fid=="3" else 1,logical_bytes=5,allocation_bytes=4096,
                        path="C:\\file"+fid)
        def by_path(p):
            fid=p[-1]
            r=by_id("C:",fid)
            if fid=="2":
                r["file_id"]="999"
            return r
        result=recover_paths(records,{"4":r"C:\already"},"C:",7,reader=by_id,path_reader=by_path)
        self.assertEqual(result["paths"],{"1":r"C:\file1"})
        self.assertEqual((result["attempted"],result["mismatch"],result["excluded"]),(3,1,1))

class AuditTests(unittest.TestCase):
    def test_audit_does_not_replace_scan(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            root=p/"data"
            root.mkdir()
            (root/"a.bin").write_bytes(b"123")
            dbpath=p/"history.sqlite3"
            db=open_db(dbpath)
            before=dict(status="ok",volume_serial=7,journal_id="8",next_usn="100")
            for after,status in [
                (dict(before,next_usn="110",cursor="110",records=[{"usn":"101"}]),"observed_events"),
                (dict(before,next_usn="110",cursor="105",records=[],status="partial"),"partial_window"),
                (dict(before,status="history_expired"),"history_expired"),
                (dict(before,next_usn="110",cursor="110",records=[{"usn":"110"}]),"invalid_window"),
            ]:
                result=audited_scan(db,root,dbpath,drive="C:",reader=lambda *args:before if len(args)==1 else after)
                self.assertEqual(result["journal_audit"]["status"],status)
                self.assertEqual(result["logical_bytes"],3)
            self.assertEqual(db.execute("SELECT count(*) FROM snapshot_journal_audit").fetchone()[0],4)
            self.assertEqual(db.execute("SELECT count(*) FROM files").fetchone()[0],4)
            db.close()

    def test_unavailable_still_scans(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            root=p/"data"
            root.mkdir()
            dbpath=p/"history.sqlite3"
            db=open_db(dbpath)
            try:
                r=audited_scan(db,root,dbpath,drive="C:",reader=lambda *a:{"status":"unavailable"})
                self.assertEqual(r["journal_audit"]["status"],"baseline_unavailable")
                self.assertEqual(r["files"],0)
            finally:
                db.close()

if __name__=="__main__":
    unittest.main()
