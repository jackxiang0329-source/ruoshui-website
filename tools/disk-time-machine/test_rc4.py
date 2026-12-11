import struct
import tempfile
import time
import unittest
from pathlib import Path
from disk_time_machine import open_db,scan,compare
from history_archive import plan,archive_copy
from ntfs_journal import HEADER,JOURNAL,READ,QUERY,read_window

def record(usn):
    name="x".encode("utf-16-le")
    length=(HEADER.size+len(name)+7)//8*8
    h=HEADER.pack(length,2,0,7,5,usn,0,1,0,0,32,len(name),HEADER.size)
    return h+name+b"\0"*(length-len(h)-len(name))

class JournalWindowTests(unittest.TestCase):
    def setUp(self):
        self.state=dict(journal_id="7",first_usn="10",lowest_valid_usn="10",next_usn="100")
    def reader(self,records,first=10,jid=7,next_usn=150):
        def ioctl(code,payload=b"",size=65536):
            if code==READ:
                return struct.pack("<q",150)+b"".join(record(u) for u in records)
            self.assertEqual(code,QUERY)
            return JOURNAL.pack(jid,first,next_usn,first,2**63-1,1024,64)
        return ioctl

    def test_fixed_boundary(self):
        r=read_window(self.reader([30,99,100,120]),self.state,20,1)
        self.assertEqual(r["status"],"ok")
        self.assertEqual(r["cursor"],"100")
        self.assertEqual([x["usn"] for x in r["records"]],["30","99"])

    def test_rotation_and_truncation(self):
        for kwargs,status in [({"jid":8},"journal_changed"),({"first":21},"history_expired"),({"next_usn":90},"invalid_cursor")]:
            r=read_window(self.reader([30],**kwargs),self.state,20,1)
            self.assertEqual(r["status"],status)
            self.assertEqual(r["cursor"],"20")
            self.assertEqual(r["records"],[])

    def test_disordered_records(self):
        r=read_window(self.reader([40,30]),self.state,20,1)
        self.assertEqual(r["status"],"invalid_records")
        self.assertEqual(r["cursor"],"20")

class ArchiveTests(unittest.TestCase):
    def test_preserve_current_baseline_and_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            root=p/"data"
            root.mkdir()
            (root/"sample.bin").write_bytes(b"abc")
            source=p/"history.sqlite3"
            dest=p/"archive.sqlite3"
            db=open_db(source)
            now=(int(time.time())//86400)*86400+43200
            try:
                ids=[]
                for day,seconds,err in [(500,0,0),(372,0,0),(7,0,0),(0,-20,0),(0,-10,0),(0,0,1)]:
                    s=scan(db,root,source)["snapshot"]
                    ids.append(s)
                    with db:
                        db.execute("UPDATE snapshots SET finished=?,errors=? WHERE id=?",(now-day*86400+seconds,err,s))
                # Preserve incomplete unfinished records as well.
                info=plan(db,400,now)
                self.assertIn(ids[0],info["removable_ids"])
                self.assertIn(ids[3],info["removable_ids"])
                self.assertNotIn(ids[2],info["removable_ids"])
                self.assertNotIn(ids[4],info["removable_ids"])
                self.assertNotIn(ids[5],info["removable_ids"])
                count=db.execute("SELECT count(*) FROM snapshots").fetchone()[0]
                result=archive_copy(source,dest,400,now)
                self.assertEqual(result["removed_snapshots"],len(info["removable_ids"]))
                self.assertEqual(db.execute("SELECT count(*) FROM snapshots").fetchone()[0],count)
                copy=open_db(dest)
                try:
                    self.assertEqual(copy.execute("SELECT count(*) FROM snapshots").fetchone()[0],count-len(info["removable_ids"]))
                    self.assertEqual(copy.execute("PRAGMA foreign_key_check").fetchall(),[])
                    self.assertEqual(compare(copy,root,7)["status"],compare(db,root,7)["status"])
                finally:
                    copy.close()
            finally:
                db.close()

if __name__=="__main__":
    unittest.main()
