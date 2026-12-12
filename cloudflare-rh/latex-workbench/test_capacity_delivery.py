"""Synthetic local resource fixtures, including real WASM declaration checks."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import capacity_delivery as m
from test_capacity_candidate import wasm

def meta(data):
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}

class DeliveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.assets = root / "assets"
        self.pair = root / "pair"
        self.assets.mkdir()
        self.pair.mkdir()
        base = {name: ("baseline:"+name).encode() for name in m.BASELINE_NAMES}
        base["busytex.wasm"] = wasm(9216)
        self.fixed = {name: meta(data) for name,data in base.items()}
        extra = {"busytex_biber.js":b"fixture wrapper"}
        self.extra = {name:meta(data) for name,data in extra.items()}
        self.changed = {"busytex.js": b"experimental JS", "busytex.wasm": wasm(16384)}
        self.pins = {name: meta(data) for name,data in self.changed.items()}
        for name,data in {**base,**self.changed,**extra}.items():
            (self.assets/name).write_bytes(data)
        for name,data in self.changed.items():
            (self.pair/name).write_bytes(data)
        (self.pair/"SHA256SUMS").write_text("".join(meta(data)["sha256"]+"  "+name+"\n" for name,data in self.changed.items()),encoding="ascii")
        self.receipt = {"schema":1,"scope":"verified-experimental-retention-not-release",
                        "originalRun":48569124184,"originalArtifact":16418209599,
                        "originalHead":"8395828ed5afd3766dcc155485090da062e6103b",
                        "retentionRun":"48808947864","retentionCommit":"2a9b539241abc721d0696583affeb085afbb31da",
                        "candidate":self.pins,"wasmDeclaredMaximumBytes":1073741824,
                        "releaseReady":False,"remoteInstallAllowed":False}
        self.receipt_path = self.pair/"retention-receipt.json"
        self.receipt_path.write_text(json.dumps(self.receipt),encoding="utf-8")
        for name, value in (("fixed_assets",lambda: self.fixed), ("PAIR",self.pins), ("PREVIEW_EXTRA",self.extra)):
            patcher = patch.object(m,name,value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def verify(self):
        return m.verify_delivery(self.assets,self.pair)

    def test_valid_isolated_evidence(self):
        result = self.verify()
        self.assertEqual(len(result["resources"]),16)
        self.assertEqual(result["retainedSource"]["artifact"],16535541747)
        self.assertEqual(result["retainedSource"]["receiptSha256"],meta(self.receipt_path.read_bytes())["sha256"])
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["remoteWriteAllowed"])
        self.assertNotIn("objects",result)
        self.assertNotIn("release",result)
        self.assertEqual(result["totalBytes"],sum(r["bytes"] for r in result["resources"]))
        for row in result["resources"]:
            self.assertTrue(row["candidatePath"].startswith(m.CANDIDATE_VERSION+"/"))
            if row["name"] in self.extra:
                self.assertIsNone(row["baselinePath"])
            else:
                self.assertTrue(row["baselinePath"].startswith(m.BASELINE_VERSION+"/"))
            self.assertNotEqual(row["candidatePath"],row["baselinePath"])
            self.assertNotIn("key",row)

    def test_baseline_mixed_pair(self):
        (self.assets/"busytex.js").write_bytes(b"baseline:busytex.js")
        with self.assertRaises(ValueError):
            self.verify()

    def test_modified_non_engine_asset(self):
        (self.assets/"biber.js").write_bytes(b"bad")
        with self.assertRaises(ValueError):
            self.verify()

    def test_missing(self):
        (self.assets/"texlive-extra.data").unlink()
        with self.assertRaisesRegex(ValueError,"exactly"):
            self.verify()

    def test_worker_import_missing_or_modified(self):
        target=self.assets/"busytex_biber.js"
        target.unlink()
        with self.assertRaises(ValueError): self.verify()
        target.write_bytes(b"bad")
        with self.assertRaises(ValueError): self.verify()

    def test_extra(self):
        (self.assets/"unexpected").touch()
        with self.assertRaisesRegex(ValueError,"exactly"):
            self.verify()

    def test_symlink(self):
        target = self.assets/"busytex.wasm"
        target.unlink()
        target.symlink_to(self.pair/"busytex.wasm")
        with self.assertRaises(ValueError):
            self.verify()

    def test_unapproved_pair(self):
        with patch.object(m,"PAIR",{}):
            with self.assertRaisesRegex(ValueError,"Unexpected experimental pair"):
                self.verify()

    def test_wrong_receipt(self):
        for key, value in (("originalRun",0),("retentionRun","wrong"),("releaseReady",True),
                           ("remoteInstallAllowed",0),("candidate",{}),("schema",True)):
            self.receipt_path.write_text(json.dumps({**self.receipt,key:value}),encoding="utf-8")
            with self.assertRaisesRegex(ValueError,"Unexpected retention receipt"):
                self.verify()

    def test_duplicate_receipt_key(self):
        self.receipt_path.write_text(json.dumps(self.receipt)[:-1]+',"schema":1}',encoding="utf-8")
        with self.assertRaisesRegex(ValueError,"Duplicate retention receipt"):
            self.verify()

    def test_missing_receipt(self):
        self.receipt_path.unlink()
        with self.assertRaises(FileNotFoundError):
            self.verify()

    def bridge_fixture(self):
        pins = {**self.fixed, **self.pins, **self.extra}
        served = {"resources":16,"bytes":sum(v["bytes"] for v in pins.values())}
        return {"schema":2,"scope":"experimental loopback main-site bridge",
                "candidate":self.pins,"retainedSource":m.verified_retention_receipt(self.pair,self.pins),
                "checkout":"a"*40,"workflowRun":"12345","releaseReady":False,"remoteWriteAllowed":False,
                "complete":True,"servedBefore":served,"servedAfter":served,
                "trials":{name:{"status":"pass","pdfBytes":100,"pdfSha256":"b"*64,
                   "cancelledBeforeRetry":cancelled,"engine":engine,"viewport":{"width":width,"height":height},
                   "elapsedMs":100,"embeddedFonts":sorted(m.BRIDGE_FONTS)}
                   for name,(engine,width,height,cancelled) in m.BRIDGE_TRIALS.items()}}

    def verify_bridge(self, report):
        path = Path(self.tmp.name)/"result.json"
        path.write_text(json.dumps(report),encoding="utf-8")
        return m.verify_bridge_acceptance(path,self.pair,"a"*40,"12345")

    def test_bridge_receipt_valid(self):
        report = self.bridge_fixture()
        result = self.verify_bridge(report)
        self.assertEqual(result["trialCount"],9)
        self.assertEqual(result["rollbackPins"],self.fixed)
        self.assertEqual(result["candidatePins"],{**self.fixed,**self.pins,**self.extra})
        self.assertEqual(result["reportSha256"],meta((Path(self.tmp.name)/"result.json").read_bytes())["sha256"])
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["remoteWriteAllowed"])
        self.assertNotIn("objects",result)

    def test_bridge_receipt_wrong_identity(self):
        for key,value in (("checkout","b"*40),("workflowRun","9"),("complete",False),
                          ("releaseReady",True),("remoteWriteAllowed",0),("servedAfter",{}),
                          ("candidate",{}),("schema",True),("retainedSource",{})):
            with self.subTest(key=key),self.assertRaises(ValueError):
                self.verify_bridge({**self.bridge_fixture(),key:value})

    def test_bridge_receipt_missing_trial(self):
        report=self.bridge_fixture()
        del report["trials"]["mobile-xe"]
        with self.assertRaisesRegex(ValueError,"matrix"):
            self.verify_bridge(report)

    def test_bridge_receipt_bad_trial(self):
        for key,value in (("status","fail"),("engine","pdflatex"),("cancelledBeforeRetry",False),
                          ("viewport",{}),("pdfBytes",True),("pdfSha256","wrong"),
                          ("elapsedMs",0),("embeddedFonts",[])):
            with self.subTest(key=key),self.assertRaises(ValueError):
                report=self.bridge_fixture()
                report["trials"]["mobile-lua-cancel-retry"][key]=value
                self.verify_bridge(report)

    def test_bridge_receipt_duplicate_keys(self):
        path=Path(self.tmp.name)/"result.json"
        path.write_text(json.dumps(self.bridge_fixture())[:-1]+',"complete":true}',encoding="utf-8")
        with self.assertRaisesRegex(ValueError,"Duplicate"):
            m.verify_bridge_acceptance(path,self.pair,"a"*40,"12345")

if __name__ == "__main__":
    unittest.main()
