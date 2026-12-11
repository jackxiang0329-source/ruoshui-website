import os
import tempfile
import unittest
from pathlib import Path
from windows_metadata import metadata,verify_candidates,metadata_by_id,verify_ids

class VerificationTests(unittest.TestCase):
    def test_identity_and_volume(self):
        def reader(path):
            if path=="missing":
                raise OSError("missing")
            return dict(file_id={"ok":"1","wrong":"99","cloud":"3"}[path],
                        serial=7,attributes=0x1000 if path=="cloud" else 0,
                        directory=False,delete_pending=False,logical_bytes=11,
                        allocation_bytes=4096,links=2)
        s=verify_candidates({"1":"ok","2":"wrong","3":"cloud","4":"missing","5":"not_attempted"},7,reader,4)
        self.assertEqual((s["verified"],s["mismatch"],s["excluded"],s["unavailable"],s["unattempted"]),(1,1,1,1,1))
        self.assertEqual(s["allocation_bytes"],4096)
        self.assertEqual(s["hardlink_objects"],1)

    def test_other_volume(self):
        s=verify_candidates({"1":"x"},7,lambda p:dict(file_id="1",serial=8),1)
        self.assertEqual(s["mismatch"],1)
        self.assertEqual(s["logical_bytes"],0)

    def test_id_verification_deduplicates_and_excludes(self):
        records=[dict(file_id="7",attributes=32),dict(file_id="7",attributes=32),
                 dict(file_id="8",attributes=16),dict(file_id="9",attributes=0x400),
                 dict(file_id="10",attributes=0x1000)]
        called=[]
        def reader(drive,fid):
            called.append((drive,fid))
            return dict(file_id=fid,serial=5,attributes=32,directory=False,
                        delete_pending=False,logical_bytes=4,allocation_bytes=4096,links=1)
        r=verify_ids(records,"C:",5,reader=reader)
        self.assertEqual(called,[("C:","7")])
        self.assertEqual(r["verified"],1)
        self.assertEqual(r["allocation_bytes"],4096)

    @unittest.skipUnless(os.name=="nt","Windows handle API")
    def test_live_file_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"id-test.bin"
            p.write_bytes(b"data")
            expected=metadata(p)
            actual=metadata_by_id(p.drive,expected["file_id"],include_path=True)
            self.assertEqual(actual["file_id"],expected["file_id"])
            self.assertEqual(actual["serial"],expected["serial"])
            self.assertEqual(actual["logical_bytes"],4)
            self.assertEqual(actual["allocation_bytes"],expected["allocation_bytes"])
            self.assertEqual(metadata(actual["path"])["file_id"],expected["file_id"])

    @unittest.skipUnless(os.name=="nt","Windows handle API")
    def test_live_handle(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"test.bin"
            p.write_bytes(b"x"*10001)
            m=metadata(p)
            self.assertEqual(m["logical_bytes"],10001)
            self.assertFalse(m["directory"])
            self.assertFalse(m["delete_pending"])
            self.assertGreaterEqual(m["allocation_bytes"],0)
            self.assertEqual(m["links"],1)
            self.assertTrue(metadata(tmp)["directory"])
            q=Path(tmp)/"second.bin"
            try:
                os.link(p,q)
            except OSError:
                return
            n=metadata(q)
            self.assertEqual((m["file_id"],m["serial"]),(n["file_id"],n["serial"]))
            self.assertEqual(n["links"],2)

if __name__=="__main__":
    unittest.main()
