import struct
import unittest
from ntfs_journal import HEADER
from mft_index import enumerate_records,candidate_paths,ENUM,REQUEST

def record(fid,parent,name,attrs=32):
    return dict(file_id=str(fid),parent_id=str(parent),name=name,attributes=attrs)

def binary_record(fid,parent,name,attrs=32):
    raw=name.encode("utf-16-le")
    n=(HEADER.size+len(raw)+7)//8*8
    h=HEADER.pack(n,2,0,fid,parent,1,0,0,0,0,attrs,len(raw),HEADER.size)
    return h+raw+b"\0"*(n-len(h)-len(raw))

class MftTests(unittest.TestCase):
    def test_enumeration_bounds_and_cursor(self):
        calls=[]
        def ioctl(code,payload,size):
            calls.append(REQUEST.unpack(payload))
            self.assertEqual(code,ENUM)
            self.assertEqual(size,65536)
            return struct.pack("<Q",10)+binary_record(8,5,"测试.txt")
        result=enumerate_records(ioctl,1)
        self.assertEqual(calls[0][0],0)
        self.assertEqual(result["cursor"],"10")
        self.assertEqual(result["status"],"partial")
        self.assertEqual(result["records"][0]["name"],"测试.txt")

    def test_unsigned_cursor(self):
        result=enumerate_records(lambda *a,**k:struct.pack("<Q",2**63+3),1)
        self.assertEqual(result["cursor"],str(2**63+3))

    def test_eof_and_stall(self):
        def eof(*a,**k):
            e=OSError("EOF")
            e.winerror=38
            raise e
        self.assertTrue(enumerate_records(eof)["eof"])
        self.assertEqual(enumerate_records(lambda *a,**k:struct.pack("<Q",0))["status"],"stalled")

    def test_mapping_and_invalid_paths(self):
        records=[record(5,5,".",16),record(6,5,"项目",16),record(7,6,"论文.tex"),
                 record(8,99,"orphan"),record(9,10,"cycle",16),record(10,9,"cycle",16),
                 record(11,5,".."),record(12,5,"junction",0x410),record(13,12,"child"),
                 record(14,7,"not_directory"),record(15,5,"a:b")]
        result=candidate_paths(records,"C:",5)
        self.assertEqual(result,{"5":"C:\\","6":"C:\\项目","7":"C:\\项目\\论文.tex"})

    def test_ambiguous_identity_and_full_reference(self):
        r=[record(5,5,".",16),record(6,5,"one",16),record(6,5,"two",16),
           record(7,6,"child"),record(8,5+(1<<48),"wrong_sequence")]
        self.assertEqual(candidate_paths(r,"C:",5),{"5":"C:\\"})
        self.assertEqual(candidate_paths(r,"C:",999),{})

class VerifiedRootTests(unittest.TestCase):
    def test_missing_root_only_with_verified_anchor(self):
        records=[record(6,5,"project",16),record(7,6,"paper.tex"),record(8,5,"root.bin"),record(9,99,"orphan")]
        self.assertEqual(candidate_paths(records,"C:",5),{})
        self.assertEqual(candidate_paths(records,"C:",5,verified_root=True),{"6":r"C:\project","7":r"C:\project\paper.tex","8":r"C:\root.bin"})

    def test_conflicting_root_rejected(self):
        for attrs in (32,0x410):
            records=[record(5,5,".",attrs),record(6,5,"file")]
            self.assertEqual(candidate_paths(records,"C:",5,verified_root=True),{})

    def test_full_identity_required(self):
        root=(1<<48)+5
        records=[record(6,5,"wrong"),record(7,root,"right")]
        self.assertEqual(candidate_paths(records,"C:",root,verified_root=True),{"7":r"C:\right"})

class ExpandedCatalogTests(unittest.TestCase):
    def test_rule_count_and_priority(self):
        from risk_catalog import RULES,explain
        self.assertEqual(len(RULES),102)
        self.assertEqual(len({r[0] for r in RULES}),102)
        self.assertEqual(explain(r"C:\Users\u\AppData\Local\uv\cache\foo")["risk"],"review_regenerable")
        self.assertEqual(explain(r"C:\Users\u\Documents\AppData\Local\uv\cache\foo")["risk"],"protected")
        self.assertEqual(explain(r"C:\Users\u\AppData\Roaming\Anki2\data")["risk"],"protected")
        self.assertEqual(explain(r"D:\Research\Zotero\file")["risk"],"protected")

if __name__=="__main__":
    unittest.main()
