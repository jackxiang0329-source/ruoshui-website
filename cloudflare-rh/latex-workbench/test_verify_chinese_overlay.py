import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from email.message import Message
from verify_chinese_overlay import ASSETS, REQUIRED, validate_report, verify_overlay_delivery

class Response(io.BytesIO):
    def __init__(self,url,body,mime):
        super().__init__(body)
        self.url=url
        self.status=200
        self.headers=Message()
        self.headers["Content-Type"]=mime
        self.headers["Content-Length"]=str(len(body))
    def geturl(self): return self.url

def identity(raw):
    return {"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}

class OverlayDeliveryTests(unittest.TestCase):
    def test_report_and_delivery(self):
        payloads={name:name.encode() for name in ASSETS}
        report={"schema":1,"kind":"rhmath-chinese-overlay","status":"candidate-not-compiled","required":sorted(REQUIRED),"resourceRoot":"/texmf/texmf-dist/",
                "files":{"/texmf/texmf-dist/"+name:identity(b"x") for name in REQUIRED|{"ls-R"}},
                "assets":{name:identity(raw) for name,raw in payloads.items()}}
        raw=json.dumps(report).encode()
        self.assertEqual(validate_report(raw),report)
        with tempfile.TemporaryDirectory() as tmp:
            local=Path(tmp)/"report.json"
            local.write_bytes(raw)
            def opener(request,**kwargs):
                url=request if isinstance(request,str) else request.full_url
                name=url.rsplit("/",1)[-1]
                return Response(url,raw if name.endswith(".json") else payloads[name],
                                "application/octet-stream" if name.endswith(".data") else "application/javascript")
            self.assertEqual(verify_overlay_delivery("http://127.0.0.1:4173",local,opener),report)
            payloads[ASSETS[0]]=b"x"*len(payloads[ASSETS[0]])
            with self.assertRaisesRegex(ValueError,"digest mismatch"):
                verify_overlay_delivery("http://127.0.0.1:4173",local,opener)
        report["files"]["/texmf/texmf-dist/ctexbook.cls"]=identity(b"")
        with self.assertRaisesRegex(ValueError,"Missing required"):
            validate_report(json.dumps(report))

if __name__=="__main__": unittest.main()
