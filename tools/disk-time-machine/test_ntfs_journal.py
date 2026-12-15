import struct
import unittest
from ntfs_journal import HEADER, parse_records, checkpoint_status, normalize_drive, inspect

class JournalTests(unittest.TestCase):
    def record(self, name="测试.txt"):
        raw=name.encode("utf-16-le")
        length=(HEADER.size+len(raw)+7)//8*8
        header=HEADER.pack(length,2,0,123,456,10,20,0x100,0,0,32,len(raw),HEADER.size)
        return header+raw+b"\0"*(length-len(header)-len(raw))

    def test_unicode_record(self):
        cursor,records,unknown=parse_records(struct.pack("<q",99)+self.record())
        self.assertEqual(cursor,99)
        self.assertEqual(records[0]["name"],"测试.txt")
        self.assertEqual(records[0]["file_id"],"123")
        self.assertEqual(unknown,0)

    def test_malformed(self):
        for data in (b"",struct.pack("<qIHH",99,0,2,0),struct.pack("<q",99)+self.record()[:-1]):
            with self.subTest(data=data),self.assertRaises(ValueError):
                parse_records(data)

    def test_unknown_version(self):
        cursor,records,unknown=parse_records(struct.pack("<qIHH",99,8,3,0))
        self.assertEqual((cursor,records,unknown),(99,[],1))

    def test_cursor_guards(self):
        state=dict(journal_id="7",first_usn="20",lowest_valid_usn="30",next_usn="100")
        self.assertEqual(checkpoint_status(state,"6",50),"journal_changed")
        self.assertEqual(checkpoint_status(state,"7",25),"history_expired")
        self.assertEqual(checkpoint_status(state,"7",101),"invalid_cursor")
        self.assertEqual(checkpoint_status(state,"7",30),"ok")

    def test_drive_validation(self):
        self.assertEqual(normalize_drive("c:\\"),"C:")
        for path in ("C:foo","\\\\server\\share","/",""):
            with self.assertRaises(ValueError):
                normalize_drive(path)

    def test_unavailable_drive(self):
        self.assertEqual(inspect("invalid")["status"],"unavailable")

if __name__=="__main__":
    unittest.main()
