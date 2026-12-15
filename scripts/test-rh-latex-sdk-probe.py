"""CI-only fixed-fixture differential: direct public Siglum SDK versus site integration.
No manuscript, account credentials, network uploads or production changes.
"""
import hashlib, json, os, pathlib, subprocess, tempfile, threading
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from rhmath_compile_diagnostics import classify_compile_log, diagnostic_self_test, verify_wasm_chunks, MAX_WASM_BYTES
diagnostic_self_test()
root=pathlib.Path(os.environ.get("RHMATH_LATEX_DIST","dist-rh-latex")).resolve()
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https://packages.siglum.org; object-src 'none'; base-uri 'none'")
        super().end_headers()
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/sdk-probe.html"
icu_mode=os.environ.get('RHMATH_ICU_PROBE')
if icu_mode not in (None,'control','candidate','rebuilt'):
    raise ValueError('Invalid ICU mode')
if icu_mode:
    url+='?icu='+icu_mode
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
            "upstreamWasmSha256":manifest["upstreamWasmSha256"],"localAssets":manifest["assets"],"scope":"Actual staged local files; remote WASM and bundles not hashed here."}

# Independently sample the fixed remote binary against its hash-verified manifest.
# This is evidence of bytes returned by a separate HTTP request, not a claim
# that every browser cache entry or actual WASM instance was measured.
def remote_runtime_identity(local):
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            raise ValueError("Unexpected runtime redirect")
    opener=build_opener(NoRedirect())
    release=local["release"]
    if release!="tl2026-0cc2592f50103429":
        raise ValueError("Unexpected pinned release")
    base="https://packages.siglum.org/releases/"+release
    # Staging already checked the original runtime.json against the fixed SHA-256.
    # Reuse its extracted digest rather than fetch a second copy of the manifest.
    expected=local["upstreamWasmSha256"]
    if expected is None:
        return {"status":"unavailable","reason":"Verified upstream manifest does not expose WASM digest","manifestSha256":local["upstreamManifestSha256"]}
    if not isinstance(expected,str) or len(expected)!=64 or any(c not in "0123456789abcdef" for c in expected):
        raise ValueError("Invalid staged upstream WASM digest")
    target=base+"/wasm/busytex.wasm"
    with opener.open(Request(target,headers={"Accept-Encoding":"identity"}),timeout=45) as response:
        if response.status!=200 or response.geturl()!=target:
            raise ValueError("Unexpected runtime response")
        actual=verify_wasm_chunks(iter(lambda:response.read(1024*1024),b""),expected)
    return {"status":"verified","manifestSha256":local["upstreamManifestSha256"],"wasm":actual,"scope":"Independent fixed HTTP readback against staged verified manifest metadata, not browser instance measurement"}

# Passive evidence only: observe the fixed public asset that the SDK itself
# requests. Never initiate a replacement request, spoof headers or bypass 403.
def browser_runtime_identity(response, local):
    headers=response.headers
    evidence={"status":"observed","httpStatus":response.status,
              "contentLength":headers.get("content-length"),"contentEncoding":headers.get("content-encoding"),
              "scope":"Passive response of fixed SDK request; not instantiated WASM memory"}
    if response.status!=200:
        return evidence
    length=headers.get("content-length","")
    expected=local.get("upstreamWasmSha256")
    if not expected or not length.isdecimal() or not 8<=int(length)<=MAX_WASM_BYTES or headers.get("content-encoding","identity").lower()!="identity":
        return {**evidence,"status":"unavailable","reason":"No bounded identity-encoded response length or expected digest"}
    try:
        raw=response.body()
    except Exception as error:
        return {**evidence,"status":"unavailable","reason":str(error)[:300]}
    try:
        if len(raw)!=int(length):
            raise ValueError("Observed WASM response length mismatch")
        return {**evidence,"status":"verified","wasm":verify_wasm_chunks([raw],expected)}
    except ValueError as error:
        return {**evidence,"status":"failed","reason":str(error)[:300]}

runtime_identity=local_runtime_identity()
try:
    if icu_mode=="rebuilt":
        # Source-level diagnostic only. These newly compiled binaries are not
        # the upstream release, and the existing format bundles are controls
        # only; a release must regenerate matching formats and bundles.
        candidate=json.loads((root/"static/latex/icu-rebuilt.json").read_text())
        if candidate.get("kind")!="rhmath-siglum-source-diagnostic" or set(candidate.get("assets",{}))!={"icu-rebuilt.js","icu-rebuilt.wasm"}:
            raise ValueError("Invalid source candidate identity")
        for name,expected in candidate["assets"].items():
            file=root/"static/latex"/name
            if not 0<file.stat().st_size<=128*1024*1024:
                raise ValueError("Invalid source candidate size")
            raw=file.read_bytes()
            if expected!={"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}:
                raise ValueError("Source candidate digest mismatch")
            if name.endswith(".wasm") and raw[:8]!=b"\x00asm\x01\x00\x00\x00":
                raise ValueError("Invalid rebuilt WASM header")
        runtime_identity["remoteReadback"]={"status":"verified","scope":"Locally rebuilt diagnostic binary, not upstream WASM or matching new format evidence","assets":candidate["assets"]}
    elif icu_mode:
        wasm=(root/"static/latex/icu-candidate.wasm").read_bytes()
        actual=hashlib.sha256(wasm).hexdigest()
        if actual!=runtime_identity["upstreamWasmSha256"] or wasm[:8]!=b"\x00asm\x01\x00\x00\x00":
            raise ValueError("Candidate archive WASM identity mismatch")
        runtime_identity["remoteReadback"]={"status":"verified","scope":"Local official release archive WASM, not CDN readback","wasm":{"bytes":len(wasm),"sha256":actual}}
    else:
        runtime_identity["remoteReadback"]=remote_runtime_identity(runtime_identity)
except Exception as error:
    # Preserve the failing gate, but do not present access denial as byte mismatch.
    category="http-access-denied" if isinstance(error,HTTPError) and error.code in (401,403) else "http-error" if isinstance(error,HTTPError) else "readback-error"
    runtime_identity["remoteReadback"]={"status":"failed","category":category,"path":"wasm/busytex.wasm","expectedSha256":runtime_identity["upstreamWasmSha256"],"reason":str(error)[:300]}
    if isinstance(error,HTTPError):
        runtime_identity["remoteReadback"]["httpStatus"]=error.code
print(json.dumps({"runtimeIdentity":runtime_identity},ensure_ascii=False),flush=True)
out=[]
wasm_target='https://packages.siglum.org/releases/'+runtime_identity['release']+'/wasm/busytex.wasm'
browser_readbacks=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        required=("pdf-default","xe-default","xe-filename","xe-family")
        diagnostic=("xe-eager-default","xe-eager-filename","xe-primitive-tfm","xe-primitive-otf","xe-primitive-family","xe-primitive-otf-eager","xe-primitive-otf-absolute","xe-primitive-otf-local","xe-primitive-ttf-local")
        if icu_mode:
            diagnostic=("xe-primitive-tfm","xe-primitive-otf-local","xe-primitive-ttf-local")
        for fixture in (*required,*diagnostic):
            context=browser.new_context(service_workers="block")
            page=context.new_page()
            events=[]
            wasm_responses=[]
            def observe_wasm(response):
                if response.url==wasm_target and len(wasm_responses)<4:
                    wasm_responses.append(response)
            context.on('response',observe_wasm)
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
                if fixture in ("xe-primitive-otf-local","xe-primitive-ttf-local"):
                    is_ttf=fixture.endswith("ttf-local")
                    name="rhmath-probe-native.ttf" if is_ttf else "rhmath-probe-native.otf"
                    marker="RHMathPrimitiveTTF" if is_ttf else "RHMathPrimitiveOTF"
                    font_path="/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf" if is_ttf else subprocess.check_output(["kpsewhich","lmroman10-regular.otf"],text=True,timeout=15).strip()
                    assert font_path and pathlib.Path(font_path).is_file(), "Fixed native font not found"
                    raw=pathlib.Path(font_path).read_bytes()
                    assert 12<=len(raw)<=2*1024*1024 and raw[:4]==(b"\x00\x01\x00\x00" if is_ttf else b"OTTO")
                    digest=hashlib.sha256(raw).hexdigest()
                    source=page.evaluate("id=>window.rhmathDirectSdkLocalSource(id)",fixture)
                    with tempfile.TemporaryDirectory() as tmp:
                        work=pathlib.Path(tmp)
                        (work/name).write_bytes(raw)
                        (work/"main.tex").write_text(source,encoding="utf-8")
                        subprocess.run(["xelatex","-no-shell-escape","-halt-on-error","-interaction=nonstopmode","main.tex"],cwd=work,check=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45)
                        native_pdf=(work/"main.pdf").read_bytes()
                        assert native_pdf.startswith(b"%PDF-") and native_pdf.rstrip().endswith(b"%%EOF")
                        native_text=subprocess.check_output(["pdftotext",str(work/"main.pdf"),"-"],text=True,timeout=15)
                        assert marker in native_text
                        native_log=(work/"main.log").read_text(encoding="utf-8",errors="replace")
                        assert all("RHMATH-PROBE:"+stage in native_log for stage in ("before-font","after-font","after-shipout"))
                        assert hashlib.sha256((work/name).read_bytes()).hexdigest()==digest
                    font_fixture={"bytes":list(raw),"sha256":digest}
                    native_control={"fontFormat":"TTF" if is_ttf else "OTF","fontSha256":digest,"fontBytes":len(raw),"pdfBytes":len(native_pdf),"textVerified":True}
                r=page.evaluate("""({id,font})=>Promise.race([window.rhmathDirectSdkProbe(id,font),new Promise((_,reject)=>setTimeout(()=>reject(Error('SDK fixture timeout')),180000))])""",{"id":fixture,"font":font_fixture})
                r["finalState"]=page.evaluate("window.rhmathDirectSdkState()")
                r["browserEvents"]=events
                # Evidence from each channel stays distinct; no inferred root cause.
                r["observedMarkers"]={"log":classify_compile_log(str(r.get("log",""))),"error":classify_compile_log(str(r.get("error",""))),"browserEvents":classify_compile_log("\n".join(e["value"] for e in events))}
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
                # Only sample body from the completed successful PDF fixture;
                # other fixtures retain status evidence without large allocations.
                for response in wasm_responses:
                    if fixture=='pdf-default' and out and out[-1].get('id')==fixture and out[-1].get('textVerified'):
                        item=browser_runtime_identity(response,runtime_identity)
                    else:
                        item={'status':'observed','httpStatus':response.status,'scope':'Passive response status only'}
                    browser_readbacks.append({'fixture':fixture,**item})
                context.close()
        browser.close()
finally:
    server.shutdown()
runtime_identity["browserReadbacks"]=browser_readbacks
print(json.dumps({"browserRuntimeReadbacks":browser_readbacks},ensure_ascii=False),flush=True)
report={"schema":"rhmath-sdk-differential-v1","fixtures":out,"runtimeIdentity":runtime_identity,"scope":"Direct SDK only; compare with existing site smoke matrix. No inference of upstream root cause from failure alone."}
path=pathlib.Path(os.environ.get("RUNNER_TEMP",tempfile.gettempdir()))/("rhmath-sdk-probe-"+icu_mode+".json" if icu_mode else "rhmath-sdk-probe.json")
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
assert all(item["status"]!="failed" for item in browser_readbacks), "Observed SDK WASM identity mismatch; see report"
assert runtime_identity["remoteReadback"]["status"]!="failed", "Independent runtime identity readback failed; see report"
assert len(out)==len(required+diagnostic) and {r["id"] for r in out}==set(required+diagnostic), "Missing diagnostic fixtures"
assert all(r.get("success") and r.get("textVerified") and r.get("finalState",{}).get("phase")=="done" for r in out if r["id"] in (required+diagnostic if icu_mode in ("candidate","rebuilt") else required)),"Direct SDK fixtures failed; inspect diagnostic artifact and site smoke logs"
