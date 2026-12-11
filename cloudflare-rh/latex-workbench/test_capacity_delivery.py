"""Synthetic local resource fixtures, including real WASM declaration checks."""
import hashlib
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
        base = {name: ("baseline:"+name).encode() for name in m.NAMES}
        base["busytex.wasm"] = wasm(9216)
        self.fixed = {name: meta(data) for name,data in base.items()}
        self.changed = {"busytex.js": b"experimental JS", "busytex.wasm": wasm(16384)}
        self.pins = {name: meta(data) for name,data in self.changed.items()}
        for name,data in {**base,**self.changed}.items():
            (self.assets/name).write_bytes(data)
        for name,data in self.changed.items():
            (self.pair/name).write_bytes(data)
        (self.pair/"SHA256SUMS").write_text("".join(meta(data)["sha256"]+"  "+name+"\n" for name,data in self.changed.items()),encoding="ascii")
        for name, value in (("fixed_assets",lambda: self.fixed), ("PAIR",self.pins)):
            patcher = patch.object(m,name,value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def verify(self):
        return m.verify_delivery(self.assets,self.pair)

    def test_valid_isolated_evidence(self):
        result = self.verify()
        self.assertEqual(len(result["resources"]),15)
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["remoteWriteAllowed"])
        self.assertNotIn("objects",result)
        self.assertNotIn("release",result)
        self.assertEqual(result["totalBytes"],sum(r["bytes"] for r in result["resources"]))
        for row in result["resources"]:
            self.assertTrue(row["candidatePath"].startswith(m.CANDIDATE_VERSION+"/"))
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

if __name__ == "__main__":
    unittest.main()
