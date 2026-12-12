"""Preview approval and fixed plan regressions; no actual Cloudflare requests."""
import importlib.util
from pathlib import Path
import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace

spec=importlib.util.spec_from_file_location("preview",Path(__file__).with_name("install-rh-capacity-preview-r2.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class PreviewTests(unittest.TestCase):
    def setUp(self):
        self.receipt={"reportSha256":"a"*64,"checkout":"b"*40,"workflowRun":"12345"}
        self.plan={"release":m.CANDIDATE_VERSION,"receipt":self.receipt}
        self.env={"RHMATH_PREVIEW_R2_ACCOUNT":"c"*32,
                  "RHMATH_PREVIEW_R2_BUCKET":"preview-only","RHMATH_R2_BUCKET":"production-only",
                  "RHMATH_PREVIEW_R2_ACCESS_KEY":"fixture","RHMATH_PREVIEW_R2_SECRET_KEY":"fixture",
                  "RHMATH_BUSYTEXT_PREVIEW_ORIGIN":"https://abc123.rhmath.pages.dev",
                  "RHMATH_PREVIEW_R2_APPROVED_REPORT_SHA256":"a"*64,
                  "RHMATH_PREVIEW_R2_APPROVED_CHECKOUT":"b"*40,"RHMATH_PREVIEW_R2_APPROVED_RUN":"12345",
                  "RHMATH_PREVIEW_R2_CONFIRM":m.CANDIDATE_VERSION+":preview-only:https://abc123.rhmath.pages.dev"}

    def test_read_only_explicit_write(self):
        self.assertEqual(m.remote_target(self.env,self.plan,False)[1],"preview-only")
        with self.assertRaises(RuntimeError):
            m.remote_target(self.env,self.plan,True)
        self.assertEqual(m.remote_target({**self.env,"RHMATH_PREVIEW_R2_ALLOW_WRITE":"1"},self.plan,True)[1],"preview-only")

    def test_missing_or_wrong_approval(self):
        for key in self.env:
            with self.subTest(key=key),self.assertRaises(RuntimeError):
                m.remote_target({**self.env,key:""},self.plan,False)
        for key,value in (("RHMATH_R2_BUCKET","preview-only"),("RHMATH_BUSYTEXT_PREVIEW_ORIGIN","https://rhmath.pages.dev"),
                          ("RHMATH_PREVIEW_R2_APPROVED_CHECKOUT","d"*40),("RHMATH_PREVIEW_R2_APPROVED_REPORT_SHA256","d"*64),
                          ("RHMATH_PREVIEW_R2_APPROVED_RUN","12346")):
            with self.subTest(key=key),self.assertRaises(RuntimeError):
                m.remote_target({**self.env,key:value},self.plan,False)

    def test_baseline_rejected(self):
        with self.assertRaises(RuntimeError):
            m.remote_target(self.env,{**self.plan,"release":m.BASELINE_VERSION},False)

    def test_plan_fixed_profile(self):
        pins={f"fixture-{i}.js":{"bytes":i+1,"sha256":f"{i:064x}"} for i in range(15)}
        total=sum(x["bytes"] for x in pins.values())
        receipt={**self.receipt,"candidatePins":pins,"retainedSource":{"artifact":1},"resources":{"bytes":total}}
        delivery={"candidateVersion":m.CANDIDATE_VERSION,"baselineVersion":m.BASELINE_VERSION,
                  "retainedSource":receipt["retainedSource"],"totalBytes":total,
                  "resources":[{"name":name,**pin,"candidatePath":m.CANDIDATE_VERSION+"/"+pin["sha256"]+"/"+name}
                               for name,pin in pins.items()]}
        profile={"release":m.CANDIDATE_VERSION,"pins":pins}
        with patch.object(m,"verify_delivery",return_value=delivery),patch.object(m,"verify_bridge_acceptance",return_value=receipt),patch.object(m.subprocess,"run",return_value=SimpleNamespace(stdout=json.dumps(profile))):
            plan=m.preview_plan(None,None,None,"b"*40,"12345")
            self.assertEqual(len(plan["objects"]),15)
            self.assertFalse(plan["remoteWriteAllowed"])
            self.assertFalse(plan["releaseReady"])
            self.assertTrue(all(row["key"].startswith(m.CANDIDATE_VERSION+"/") for row in plan["objects"]))
            delivery["resources"][0]["candidatePath"]="wrong"
            with self.assertRaises(ValueError):
                m.preview_plan(None,None,None,"b"*40,"12345")
        with patch.object(m,"verify_delivery",return_value=delivery),patch.object(m,"verify_bridge_acceptance",return_value=receipt),patch.object(m.subprocess,"run",return_value=SimpleNamespace(stdout=json.dumps({**profile,"release":m.BASELINE_VERSION}))):
            with self.assertRaises(ValueError):
                m.preview_plan(None,None,None,"b"*40,"12345")


if __name__=="__main__":
    unittest.main(verbosity=2)
