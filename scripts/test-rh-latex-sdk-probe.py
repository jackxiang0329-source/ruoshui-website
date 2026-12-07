"""CI-only fixed-fixture differential: direct public Siglum SDK versus site integration.
No manuscript, account credentials, network uploads or production changes.
"""
import json, os, pathlib, subprocess, tempfile, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path(os.environ.get("RHMATH_LATEX_DIST","dist-rh-latex")).resolve()
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https://packages.siglum.org; object-src 'none'; base-uri 'none'")
        super().end_headers()
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/sdk-probe.html"
out=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        required=("pdf-default","xe-default","xe-filename","xe-family")
        diagnostic=("xe-eager-default","xe-eager-filename","xe-primitive-tfm","xe-primitive-otf","xe-primitive-family")
        for fixture in (*required,*diagnostic):
            context=browser.new_context(service_workers="block")
            page=context.new_page()
            events=[]
            def capture(kind,value):
                events.append({"kind":kind,"value":str(value)[:600]})
                if len(events)>60:events.pop(0)
            page.on("pageerror",lambda e:capture("pageerror",e))
            page.on("requestfailed",lambda request:capture("requestfailed",request.url+" "+str(request.failure)))
            page.on("console",lambda message:capture("console-"+message.type,message.text) if message.type in ("warning","error") else None)
            try:
                page.goto(url,wait_until="domcontentloaded",timeout=30000)
                page.wait_for_function("typeof window.rhmathDirectSdkProbe==='function'",timeout=30000)
                # page.evaluate does not have a per-call timeout; implement a
                # bounded race and always destroy the context on timeout.
                r=page.evaluate("""id=>Promise.race([window.rhmathDirectSdkProbe(id),new Promise((_,reject)=>setTimeout(()=>reject(Error('SDK fixture timeout')),180000))])""",fixture)
                r["finalState"]=page.evaluate("window.rhmathDirectSdkState()")
                r["browserEvents"]=events
                if fixture.startswith("xe-primitive-"):
                    stages=("before-font","after-font","after-shipout")
                    observed=set((r["finalState"] or {}).get("milestones",[]))
                    observed.update(stage for stage in stages if "RHMATH-PROBE:"+stage in r.get("log",""))
                    r["primitiveMilestones"]=[stage for stage in stages if stage in observed]
                    # Missing stage is an observation, not proof that the code never reached it.
                    r["primitiveScope"]="Pre-class probe in the xelatex format; missing log markers may reflect buffering."
                data=r.pop("pdf",None)
                if r["success"]:
                    raw=bytes(data or [])
                    assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
                    with tempfile.TemporaryDirectory() as tmp:
                        path=pathlib.Path(tmp)/"result.pdf"
                        path.write_bytes(raw)
                        text=subprocess.check_output(["pdftotext",str(path),"-"],text=True,timeout=30)
                    assert r["marker"] in text
                    r["pdfBytes"]=len(raw)
                    r["textVerified"]=True
                out.append(r)
                print(json.dumps(r,ensure_ascii=False),flush=True)
            except Exception as e:
                state=None
                try:
                    state=page.evaluate("typeof window.rhmathDirectSdkState==='function'?window.rhmathDirectSdkState():null")
                except Exception as state_error:
                    capture("state-unavailable",state_error)
                out.append({"id":fixture,"success":False,"probeError":str(e)[:2000],"lastState":state,"browserEvents":events})
                print(json.dumps(out[-1],ensure_ascii=False),flush=True)
            finally:
                context.close()
        browser.close()
finally:
    server.shutdown()
report={"schema":"rhmath-sdk-differential-v1","fixtures":out,"scope":"Direct SDK only; compare with existing site smoke matrix. No inference of upstream root cause from failure alone."}
path=pathlib.Path(os.environ.get("RUNNER_TEMP",tempfile.gettempdir()))/"rhmath-sdk-probe.json"
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
assert len(out)==len(required+diagnostic) and {r["id"] for r in out}==set(required+diagnostic), "Missing diagnostic fixtures"
assert all(r.get("success") and r.get("textVerified") and r.get("finalState",{}).get("phase")=="done" for r in out if r["id"] in required),"Direct SDK fixtures failed; inspect diagnostic artifact and site smoke logs"
