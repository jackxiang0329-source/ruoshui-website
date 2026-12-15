import json
import tempfile
import unittest
from pathlib import Path
from acceptance import self_check,main

class AcceptanceTests(unittest.TestCase):
    def test_end_to_end(self):
        r=self_check()
        self.assertEqual(r["status"],"ok")
        self.assertEqual(r["count"],9)
        self.assertEqual(len(set(r["checks"])),9)

    def test_report_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"result.json"
            self.assertEqual(main([str(p)]),0)
            before=p.read_bytes()
            self.assertEqual(json.loads(before)["count"],9)
            with self.assertRaises(FileExistsError):
                main([str(p)])
            self.assertEqual(p.read_bytes(),before)
