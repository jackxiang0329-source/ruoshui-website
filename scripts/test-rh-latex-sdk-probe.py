"""CI-only fixed-fixture differential: direct public Siglum SDK versus site integration.
No manuscript, account credentials, network uploads or production changes.
"""
import hashlib, json, os, pathlib, subprocess, tempfile, threading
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
# Hash actual staged local assets, independently of the browser outcome.
# This does not hash remotely fetched WASM or establish upstream causation.
def local_runtime_identity():
    manifest=json.loads((root/"static/latex/runtime-status.json").read_text(encoding="utf-8"))
    names=("worker.js","busytex.js","xzwasm.js","xzwasm.wasm")
    if manifest["schema"]!=1 or set(manifest["assets"])!=set(names):
        raise ValueError("Unexpected staged runtime manifest")
    for name in names:
        file=root/"static/latex"/name
        if not 0<file.stat().st_size<=25*1024*1024:
            raise ValueError("Invalid staged runtime size")
        raw=file.read_bytes()
        if manifest["assets"][name]!={"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}:
            raise ValueError("Staged runtime digest mismatch: "+name)
    package=json.loads((pathlib.Path(__file__).resolve().parent.parent/"package.json").read_text(encoding="utf-8"))
    return {"kind":"siglum-main-site","sdkDeclaredVersion":package["dependencies"]["@siglum/engine"],
            "release":manifest["release"],"upstreamManifestSha256":manifest["upstreamManifestSha256"],
            "localAssets":manifest["assets"],"scope":"Actual staged local files; remote WASM and bundles not hashed here."}

runtime_identity=local_runtime_identity()
print(json.dumps({"runtimeIdentity":runtime_identity},ensure_ascii=False),flush=True)
out=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        required=("pdf-default","xe-default","xe-filename","xe-family")
        diagnostic=("xe-eager-default","xe-eager-filename","xe-primitive-tfm","xe-primitive-otf","xe-primitive-family","xe-primitive-otf-eager","xe-primitive-otf-absolute","xe-primitive-otf-local")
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
                font_fixture=None
                native_control=None
                if fixture=="xe-primitive-otf-local":
                    font_path=subprocess.check_output(["kpsewhich","lmroman10-regular.otf"],text=True,timeout=15).strip()
                    assert font_path, "Native Latin Modern OTF not found"
                    raw=pathlib.Path(font_path).read_bytes()
                    assert 12<=len(raw)<=2*1024*1024 and raw[:4]==b"OTTO"
                    digest=hashlib.sha256(raw).hexdigest()
                    source=page.evaluate("window.rhmathDirectSdkLocalSource()")
                    with tempfile.TemporaryDirectory() as tmp:
                        work=pathlib.Path(tmp)
                        (work/"rhmath-probe-native.otf").write_bytes(raw)
                        (work/"main.tex").write_text(source,encoding="utf-8")
                        subprocess.run(["xelatex","-no-shell-escape","-halt-on-error","-interaction=nonstopmode","main.tex"],cwd=work,check=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45)
                        native_pdf=(work/"main.pdf").read_bytes()
                        assert native_pdf.startswith(b"%PDF-") and native_pdf.rstrip().endswith(b"%%EOF")
                        native_text=subprocess.check_output(["pdftotext",str(work/"main.pdf"),"-"],text=True,timeout=15)
                        assert "RHMathPrimitiveOTF" in native_text
                        native_log=(work/"main.log").read_text(encoding="utf-8",errors="replace")
                        assert all("RHMATH-PROBE:"+stage in native_log for stage in ("before-font","after-font","after-shipout"))
                        assert hashlib.sha256((work/"rhmath-probe-native.otf").read_bytes()).hexdigest()==digest
                    font_fixture={"bytes":list(raw),"sha256":digest}
                    native_control={"fontSha256":digest,"fontBytes":len(raw),"pdfBytes":len(native_pdf),"textVerified":True}
                r=page.evaluate("""({id,font})=>Promise.race([window.rhmathDirectSdkProbe(id,font),new Promise((_,reject)=>setTimeout(()=>reject(Error('SDK fixture timeout')),180000))])""",{"id":fixture,"font":font_fixture})
                r["finalState"]=page.evaluate("window.rhmathDirectSdkState()")
                r["browserEvents"]=events
                if native_control:
                    r["nativeControl"]=native_control
                    assert (r["finalState"] or {}).get("fontSha256")==native_control["fontSha256"], "SDK did not verify the native fixture bytes"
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
report={"schema":"rhmath-sdk-differential-v1","fixtures":out,"runtimeIdentity":runtime_identity,"scope":"Direct SDK only; compare with existing site smoke matrix. No inference of upstream root cause from failure alone."}
path=pathlib.Path(os.environ.get("RUNNER_TEMP",tempfile.gettempdir()))/"rhmath-sdk-probe.json"
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
assert len(out)==len(required+diagnostic) and {r["id"] for r in out}==set(required+diagnostic), "Missing diagnostic fixtures"
assert all(r.get("success") and r.get("textVerified") and r.get("finalState",{}).get("phase")=="done" for r in out if r["id"] in required),"Direct SDK fixtures failed; inspect diagnostic artifact and site smoke logs"
