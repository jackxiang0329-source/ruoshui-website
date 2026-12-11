import sqlite3
import unittest
from journal_tracker import poll
from risk_catalog import explain

class TrackerTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.state=dict(status="ok",volume_serial=42,journal_id="7",next_usn="100")
        self.assertEqual(poll(self.db,"C:",lambda *a:self.state)["status"],"initialized")

    def tearDown(self):
        self.db.close()

    def cursor(self):
        return self.db.execute("SELECT cursor FROM journal_checkpoints").fetchone()[0]

    def test_atomic_advance(self):
        batch=dict(self.state,next_usn="120",cursor="120",records=[{"usn":"101","reason":256},{"usn":"102","reason":256}])
        result=poll(self.db,"C:",lambda *a:batch)
        self.assertEqual(result["reason_counts"],{"0x100":2})
        self.assertEqual(self.cursor(),"120")
        self.assertEqual(self.db.execute("SELECT record_count FROM journal_batches").fetchone()[0],2)

    def test_missing_identity_and_cursor(self):
        for key,expected in [("volume_serial","invalid_state"),("cursor","invalid_cursor")]:
            batch=dict(self.state,next_usn="120",cursor="120",records=[])
            batch.pop(key)
            self.assertEqual(poll(self.db,"C:",lambda *a:batch)["status"],expected)
            self.assertEqual(self.cursor(),"100")

    def test_block_bad_state(self):
        for patch,expected in [
            (dict(status="history_expired"),"history_expired"),
            (dict(volume_serial=43),"volume_changed"),
            (dict(unsupported_records=1),"unsupported_records"),
            (dict(journal_id="9"),"journal_changed"),
            (dict(cursor="99"),"invalid_cursor"),
            (dict(next_usn="120",cursor="120",records=[{"usn":"120","reason":1}]),"invalid_records"),
            (dict(next_usn="110",cursor="120",records=[]),"invalid_cursor"),
            (dict(next_usn="120",cursor="120",records=[{"usn":"102","reason":1},{"usn":"101","reason":1}]),"invalid_records"),
            (dict(next_usn="120",cursor="120",records=None),"invalid_records"),
        ]:
            with self.subTest(expected=expected):
                result=poll(self.db,"C:",lambda *a:dict(self.state,**patch))
                self.assertEqual(result["status"],expected)
                self.assertEqual(self.cursor(),"100")
        self.assertEqual(self.db.execute("SELECT count(*) FROM journal_batches").fetchone()[0],0)

class RiskTests(unittest.TestCase):
    def test_personal_data(self):
        for p in (r"C:\Users\x\Documents\WeChat Files\a.dat",
                  r"D:\OneDrive\Downloads\a.zip",r"D:\xwechat_files\a.dat",
                  r"C:\Users\x\AppData\Local\Docker\a.vhdx"):
            self.assertEqual(explain(p)["risk"],"protected")

    def test_cache(self):
        path=r"C:\Users\x\AppData\Local\pip\cache\foo"
        self.assertEqual(explain(path)["risk"],"review_regenerable")
        self.assertEqual(explain(path,"protected")["risk"],"protected")

    def test_model_and_unknown(self):
        self.assertEqual(explain(r"C:\Users\x\.ollama\models\blob")["risk"],"review_required")
        self.assertEqual(explain(r"D:\random\mycache\foo")["risk"],"unknown")

if __name__=="__main__":
    unittest.main()
