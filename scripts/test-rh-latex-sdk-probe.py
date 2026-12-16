"""CI-only fixed-fixture differential: direct public Siglum SDK versus site integration.
No manuscript, account credentials, network uploads or production changes.
"""
import hashlib, json, os, pathlib, re, subprocess, tempfile, threading
from urllib.request import Request, build_opener, HTTPRedirectHandler
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import sys
from rhmath_browser_wasm_identity import TARGET, verify_browser_wasm, verify_and_deliver
# 先独立运行无网络读回回归，失败即停止本次验收。
for test_file in ('test-rh-latex-runtime-integrity.py', 'rhmath_browser_wasm_identity.py'):
    subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name(test_file))], check=True, timeout=30)
# 先使用真实 Chromium 和回环合成资源验证主动交付契约。
subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name('test-rh-wasm-controlled-browser.py'))], check=True, timeout=120)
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
        raise ValueError("Verified upstream manifest does not expose WASM digest")
    if not isinstance(expected,str) or len(expected)!=64 or any(c not in "0123456789abcdef" for c in expected):
        raise ValueError("Invalid staged upstream WASM digest")
    target=base+"/wasm/busytex.wasm"
    digest=hashlib.sha256()
    total=0
    prefix=b""
    with opener.open(Request(target,headers={"Accept-Encoding":"identity","User-Agent":"RHMath-CI-Runtime-Integrity/1.0"}),timeout=45) as response:
        if response.status!=200 or response.geturl()!=target:
            raise ValueError("Unexpected runtime response")
        encoding=response.headers.get("Content-Encoding")
        if encoding is not None and encoding.strip().lower()!="identity":
            raise ValueError("Unexpected runtime content encoding")
        if response.headers.get("Content-Range") is not None:
            raise ValueError("Unexpected partial runtime response")
        length=response.headers.get("Content-Length")
        if length is not None and (not length.isascii() or not length.isdecimal() or len(length)>9 or not 8<=int(length)<=128*1024*1024):
            raise ValueError("Invalid runtime content length")
        while chunk:=response.read(1024*1024):
            total+=len(chunk)
            if total>128*1024*1024:
                raise ValueError("Remote runtime asset exceeds limit")
            if len(prefix)<8:
                prefix=(prefix+chunk)[:8]
            digest.update(chunk)
        if length is not None and total!=int(length):
            raise ValueError("Runtime content length mismatch")
    actual={"bytes":total,"sha256":digest.hexdigest()}
    if prefix!=b"\x00asm\x01\x00\x00\x00" or actual["sha256"]!=expected:
        raise ValueError("Remote WASM identity mismatch")
    return {"status":"verified","manifestSha256":local["upstreamManifestSha256"],"wasm":actual,"scope":"Independent fixed HTTP readback against staged verified manifest metadata, not browser instance measurement"}

# Fixed synthetic font readback; MD5 is diagnostic, SHA-256 remains the integrity gate.
def font_readback(log, expected_size, expected_md5):
    result={}
    for key, expected in (("file-size",str(expected_size)),("file-md5",expected_md5)):
        observed=re.findall(r"(?m)^RHMATH-PROBE:"+key+r"=([^\r\n]*)$",log)
        values=sorted(set(value.strip().lower() for value in observed))
        state=("missing" if not values else "ambiguous" if len(values)!=1 else
               "unsupported" if values[0]=="unsupported" else
               "match" if values[0]==expected else "mismatch")
        result[key]={"status":state,"observed":values,"expected":expected}
    return result

runtime_identity=local_runtime_identity()
try:
    runtime_identity["remoteReadback"]=remote_runtime_identity(runtime_identity)
except Exception as error:
    # Keep the differential fixtures running even if independent readback fails.
    runtime_identity["remoteReadback"]={"status":"failed","path":"wasm/busytex.wasm","expectedSha256":runtime_identity["upstreamWasmSha256"],"reason":str(error)[:300]}
print(json.dumps({"runtimeIdentity":runtime_identity},ensure_ascii=False),flush=True)
out=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        required=("pdf-default","xe-default","xe-filename","xe-family")
        diagnostic=("xe-eager-default","xe-eager-filename","xe-primitive-tfm","xe-primitive-otf","xe-primitive-family","xe-primitive-otf-eager","xe-primitive-otf-absolute","xe-primitive-otf-local","xe-primitive-ttf-local","xe-primitive-otf-local-absolute","xe-primitive-ttf-local-absolute")
        cases=[('direct',fixture) for fixture in (*required,*diagnostic)]+[('controlled',fixture) for fixture in (*required,*diagnostic)]
        for mode,fixture in cases:
            context=browser.new_context(service_workers="block")
            wasm_responses=[]
            wasm_overflow=[False]
            def capture_wasm(response):
                if response.url==TARGET:
                    if len(wasm_responses)<4:
                        wasm_responses.append(response)
                    else:
                        wasm_overflow[0]=True
            context.on('response',capture_wasm)
            delivered=[]
            delivery_errors=[]
            if mode=='controlled':
                def controlled_route(route):
                    try:
                        if len(delivered)+len(delivery_errors)>=4:
                            raise ValueError('Excessive controlled WASM requests')
                        delivered.append(verify_and_deliver(route,runtime_identity['upstreamWasmSha256']))
                    except Exception as error:
                        delivery_errors.append(str(error)[:300])
                        try:route.abort()
                        except Exception:pass
                context.route(TARGET,controlled_route)
            def controlled_identity():
                if mode!='controlled':return None
                observed=[response.status for response in wasm_responses]
                ok=not delivery_errors and not wasm_overflow[0] and 1<=len(delivered)<=4 and observed==[200]*len(delivered)
                return {'status':'verified' if ok else 'failed','delivered':delivered,'observedStatuses':observed,'errors':delivery_errors,'scope':'CI route verified and fulfilled decoded bytes; not passive response or instance attestation'}
            def browser_identity():
                try:
                    return verify_browser_wasm(wasm_responses,runtime_identity['upstreamWasmSha256'],wasm_overflow[0])
                except Exception as error:
                    return {'status':'failed','reason':str(error)[:300],'observedResponses':len(wasm_responses),'overflow':wasm_overflow[0]}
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
                if fixture in ("xe-primitive-otf-local","xe-primitive-ttf-local","xe-primitive-otf-local-absolute","xe-primitive-ttf-local-absolute"):
                    absolute=fixture.endswith("-absolute")
                    is_ttf="ttf-local" in fixture
                    name="rhmath-probe-native.ttf" if is_ttf else "rhmath-probe-native.otf"
                    marker="RHMathPrimitiveTTF" if is_ttf else "RHMathPrimitiveOTF"
                    font_path="/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf" if is_ttf else subprocess.check_output(["kpsewhich","lmroman10-regular.otf"],text=True,timeout=15).strip()
                    assert font_path and pathlib.Path(font_path).is_file(), "Fixed native font not found"
                    raw=pathlib.Path(font_path).read_bytes()
                    assert 12<=len(raw)<=2*1024*1024 and raw[:4]==(b"\x00\x01\x00\x00" if is_ttf else b"OTTO")
                    digest=hashlib.sha256(raw).hexdigest()
                    fixture_md5=hashlib.md5(raw,usedforsecurity=False).hexdigest()
                    source=page.evaluate("id=>window.rhmathDirectSdkLocalSource(id)",fixture)
                    with tempfile.TemporaryDirectory() as tmp:
                        work=pathlib.Path(tmp)
                        (work/name).write_bytes(raw)
                        native_source=source
                        if absolute:
                            native_source=source.replace("/"+name,(work/name).as_posix())
                            assert native_source!=source
                        (work/"main.tex").write_text(native_source,encoding="utf-8")
                        subprocess.run(["xelatex","-no-shell-escape","-halt-on-error","-interaction=nonstopmode","main.tex"],cwd=work,check=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45)
                        native_pdf=(work/"main.pdf").read_bytes()
                        assert native_pdf.startswith(b"%PDF-") and native_pdf.rstrip().endswith(b"%%EOF")
                        native_text=subprocess.check_output(["pdftotext",str(work/"main.pdf"),"-"],text=True,timeout=15)
                        assert marker in native_text
                        native_log=(work/"main.log").read_text(encoding="utf-8",errors="replace")
                        assert all("RHMATH-PROBE:"+stage in native_log for stage in ("before-font","after-font","after-shipout"))
                        assert hashlib.sha256((work/name).read_bytes()).hexdigest()==digest
                        native_readback=font_readback(native_log,len(raw),fixture_md5)
                        assert all(row["status"]=="match" for row in native_readback.values()), native_readback
                    font_fixture={"bytes":list(raw),"sha256":digest}
                    native_control={"fontFormat":"TTF" if is_ttf else "OTF","fontSha256":digest,"fontBytes":len(raw),"pdfBytes":len(native_pdf),"textVerified":True}
                r=page.evaluate("""({id,font})=>Promise.race([window.rhmathDirectSdkProbe(id,font),new Promise((_,reject)=>setTimeout(()=>reject(Error('SDK fixture timeout')),180000))])""",{"id":fixture,"font":font_fixture})
                r["finalState"]=page.evaluate("window.rhmathDirectSdkState()")
                r["browserEvents"]=events
                r["mode"]=mode
                r["browserWasmIdentity"]=browser_identity() if mode=="direct" else None
                r["controlledWasmIdentity"]=controlled_identity()
                if native_control:
                    r["nativeControl"]=native_control
                    native_control["texReadback"]=native_readback
                    native_control["pathMode"]="absolute-native-temp-root" if absolute else "relative-identical-source"
                    r["browserFontPath"]="/"+name if absolute else "./"+name
                    r["browserFileVisibility"]={stage:bool(re.search(r"(?m)^RHMATH-PROBE:"+stage+r"\s*$",r.get("log",""))) for stage in ("before-file-open","file-open-missing","file-open-visible","after-file-open")}
                    r["browserTexReadback"]=font_readback(r.get("log",""),native_control["fontBytes"],fixture_md5)
                    r["texReadbackScope"]="Ordinary TeX file readback, not font-library byte or SHA256 attestation."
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
                out.append({"id":fixture,"mode":mode,"success":False,"probeError":str(e)[:2000],"lastState":state,"browserEvents":events,"browserWasmIdentity":browser_identity() if mode=="direct" else None,"controlledWasmIdentity":controlled_identity()})
                print(json.dumps(out[-1],ensure_ascii=False),flush=True)
            finally:
                context.close()
        browser.close()
finally:
    server.shutdown()
# Identify each mandatory failure in both delivery modes; diagnostic successes
# must never compensate for a missing, failed or unverified required fixture.
def required_fixture_failures(rows, required):
    failures=[]
    for mode in ("direct","controlled"):
        for fixture in required:
            matches=[r for r in rows if r.get("mode")==mode and r.get("id")==fixture]
            if len(matches)!=1:
                failures.append({"mode":mode,"id":fixture,"reason":"missing or duplicate fixture"})
                continue
            row=matches[0]
            if not (row.get("success") and row.get("textVerified") and (row.get("finalState") or {}).get("phase")=="done"):
                failures.append({"mode":mode,"id":fixture,"reason":str(row.get("probeError") or row.get("error") or "PDF text or cleanup not verified")[:300]})
    return failures

required_failures=required_fixture_failures(out,required)
print(json.dumps({"requiredFixtureFailures":required_failures},ensure_ascii=False),flush=True)
report={"schema":"rhmath-sdk-differential-v3","fixtures":out,"requiredFixtureFailures":required_failures,"runtimeIdentity":runtime_identity,"scope":"Unmodified direct SDK fixtures plus separate controlled fixed-byte delivery fixtures. Passive cache evidence remains diagnostic; controlled delivery is not instance attestation."}
path=pathlib.Path(os.environ.get("RUNNER_TEMP",tempfile.gettempdir()))/"rhmath-sdk-probe.json"
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
assert runtime_identity["remoteReadback"]["status"]=="verified", "Independent runtime identity readback not verified; see report"
assert len(out)==len(cases) and {(r["mode"],r["id"]) for r in out}==set(cases), "Missing diagnostic fixtures"
# Native controls are prerequisites for a meaningful differential. Never treat
# missing kpsewhich/xelatex or malformed readback as evidence of a WASM font defect.
local_ids={"xe-primitive-otf-local","xe-primitive-ttf-local","xe-primitive-otf-local-absolute","xe-primitive-ttf-local-absolute"}
assert all(r.get("nativeControl",{}).get("textVerified") and
           set(r["nativeControl"].get("texReadback",{}))=={"file-size","file-md5"} and
           all(v["status"]=="match" for v in r["nativeControl"]["texReadback"].values())
           for r in out if r["id"] in local_ids), "Native font differential controls missing or invalid"
# Passive response bodies can be evicted by Chromium. Keep their evidence separately;
# require verified active delivery in the additional controlled fixtures instead.
assert all((r.get("controlledWasmIdentity") or {}).get("status")=="verified" for r in out if r["mode"]=="controlled"), "Controlled WASM delivery not verified; see report"
# Require successful positive controls in both delivery modes before interpreting native-font failures.
for mode in ("direct","controlled"):
    for control_id in ("pdf-default","xe-primitive-tfm"):
        control=next(r for r in out if r["mode"]==mode and r["id"]==control_id)
        assert control.get("success") and control.get("textVerified") and (control.get("finalState") or {}).get("phase")=="done", f"Positive control failed: {mode}/{control_id}"
        if control_id=="xe-primitive-tfm":
            assert control.get("primitiveMilestones")==["before-font","after-font","after-shipout"], f"TFM positive control milestones incomplete: {mode}"
assert not required_failures, "Required SDK fixtures failed: "+", ".join(f'{r["mode"]}/{r["id"]}' for r in required_failures)
