"""Small synthetic regressions for the downloaded artifact verifier."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location("handoff",Path(__file__).with_name("verify-rh-capacity-preview-handoff.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.checkout="a"*40
        self.run="12345"
        self.receipt={"fixture":True}
        self.plan={"receipt":self.receipt}
        for folder,names in (("runtime",m.NAMES),("pair",m.PAIR_FILES),("evidence",m.EVIDENCE_FILES),("bridge",{"bridge.html","installation.json"})):
            (self.root/folder).mkdir()
            for name in names:
                (self.root/folder/name).write_bytes(b"synthetic")
        self.write("evidence/preview-install-plan.json",self.plan)
        self.write("evidence/verified-bridge-receipt.json",self.receipt)
        trials={"reject-baseline":{"status":"pass"}}
        for name,engine,viewport in (("preview-xe","xelatex",{"width":1280,"height":900}),("preview-lua","lualatex",{"width":390,"height":844})):
            trials[name]={"status":"pass","pdfBytes":100,"pdfSha256":"b"*64,"cancelledBeforeRetry":False,
                          "engine":engine,"viewport":viewport,"elapsedMs":100,"embeddedFonts":sorted(m.BRIDGE_FONTS)}
        self.tls={"scope":"isolated-local-tls-preview-not-cloudflare","origin":"https://capacity-fixture.rhmath.pages.dev",
                  "releaseReady":False,"remoteWriteAllowed":False,"complete":True,"trials":trials}
        self.write("evidence/preview-tls.json",self.tls)
        self.seal()

    def write(self,name,value):
        (self.root/name).write_text(json.dumps(value),encoding="utf-8")

    def seal(self):
        files={p.relative_to(self.root).as_posix():m.identity(p,m.LIMIT) for p in self.root.rglob("*") if p.is_file() and p.name!="handoff.json"}
        self.write("handoff.json",{"schema":1,"scope":"verified-preview-handoff-not-release","checkout":self.checkout,
            "workflowRun":self.run,"releaseReady":False,"remoteWriteAllowed":False,"files":files,"totalBytes":sum(v["bytes"] for v in files.values())})
        self.sha=m.identity(self.root/"handoff.json",131072)["sha256"]

    def verify(self,sha=None):
        with patch.object(m.installer,"preview_plan",return_value=self.plan),patch.object(m.subprocess,"run"):
            return m.verify_handoff(self.root,self.checkout,self.run,sha or self.sha)

    def test_valid(self):
        self.assertFalse(self.verify()["remoteWriteAllowed"])

    def test_wrong_digest(self):
        with self.assertRaisesRegex(ValueError,"identity"):
            self.verify("c"*64)

    def test_missing_sums(self):
        (self.root/"pair/SHA256SUMS").unlink()
        with self.assertRaisesRegex(ValueError,"Incomplete"):
            self.verify()

    def test_tampered_bytes(self):
        (self.root/"runtime/busytex.js").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError,"inventory"):
            self.verify()

    def test_wrong_tls_even_when_resealed(self):
        self.tls["trials"]["preview-lua"]["engine"]="xelatex"
        self.write("evidence/preview-tls.json",self.tls)
        self.seal()
        with self.assertRaisesRegex(ValueError,"TLS trial"):
            self.verify()

    def test_wrong_receipt_even_when_resealed(self):
        self.write("evidence/verified-bridge-receipt.json",{"wrong":True})
        self.seal()
        with self.assertRaisesRegex(ValueError,"receipt mismatch"):
            self.verify()

if __name__=="__main__":
    unittest.main(verbosity=2)
