"""Actual main-site bridge on a disposable loopback server, never a release gate."""
import hashlib
import json
import os
import time
import re
import subprocess
import sys
import zipfile
from pathlib import Path
from urllib.request import Request
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cloudflare-rh/latex-workbench"))
from capacity_candidate import candidate_identities, fixed_assets
from capacity_delivery import verified_retention_receipt, PREVIEW_EXTRA, PAIR as EXPECTED_PAIR
from local_publication_network import LocalPublicationNetwork
from playwright.sync_api import sync_playwright, expect

ORIGIN = "http://127.0.0.1:4173"
PREFIX = ORIGIN + "/texlyre/core/busytex/"
PAIR = ("busytex.js", "busytex.wasm")
OVERLAY = ("texlive-rhmath-zh.js", "texlive-rhmath-zh.data")
FONTS = [("SongRegular", "FandolSong-Regular.otf", "宋体常规"),
         ("SongBold", "FandolSong-Bold.otf", "宋体粗体"),
         ("HeiRegular", "FandolHei-Regular.otf", "黑体常规"),
         ("HeiBold", "FandolHei-Bold.otf", "黑体粗体"),
         ("Kai", "FandolKai-Regular.otf", "楷体测试"),
         ("Fang", "FandolFang-Regular.otf", "仿宋测试")]

def source_for(engine):
    package = "xeCJK" if engine == "xelatex" else "luatexja"
    lines = [r"\documentclass[UTF8,fontset=fandol]{ctexart}", r"\usepackage{fontspec}",
             r"\usepackage{"+package+"}",
             r"\IfFileExists{busytex-fontindex.txt}{}{\errmessage{RHMathMissingFontIndex}}"]
    for name, filename, _ in FONTS:
        lines.append(r"\newCJKfontfamily\RHMathCJK"+name+"{"+filename+"}")
    lines.append(r"\begin{document}")
    for name, _, token in FONTS:
        lines.append(r"{\RHMathCJK"+name+" "+token+r"}\par")
    lines.extend(["RHMathChineseArticle", r"\input{child}", r"\end{document}"])
    return "\n".join(lines)

def verify_http(network, pins):
    for name, pin in pins.items():
        digest = hashlib.sha256()
        count = 0
        with network.open(Request(PREFIX+name, headers={"Accept-Encoding":"identity"}), timeout=60) as response:
            assert response.status == 200
            assert int(response.headers["Content-Length"]) == pin["bytes"]
            while chunk := response.read(1024*1024):
                count += len(chunk)
                assert count <= pin["bytes"]
                digest.update(chunk)
        assert {"bytes":count, "sha256":digest.hexdigest()} == pin, name
    print("PASS: full served byte identities", len(pins), flush=True)
    return {"resources":len(pins),"bytes":sum(pin["bytes"] for pin in pins.values())}

def trial(browser, engine, viewport, label, cancel_first=False, *, network=None, origin=ORIGIN, preview=False, production_candidate=False):
    started=time.monotonic()
    network = network or LocalPublicationNetwork(ORIGIN)
    assert not production_candidate or (preview and origin=="https://rhmath.pages.dev")
    prefix = origin + "/texlyre/core/busytex/" + ("capacity1g-v1/" if production_candidate else "")
    query = "?rhmath-runtime=capacity1g-v1" if production_candidate else "?rhmath-runtime=capacity1g" if preview else ""
    bridge_selector = 'iframe[src="/texlyre/rhmath-bridge/bridge.html'+query+'"]'
    context = browser.new_context(viewport=viewport, service_workers="block", accept_downloads=True, ignore_https_errors=preview)
    network.bind(context)
    attempted, finished = [], set()
    # Bounded diagnostics for isolated synthetic documents; no bodies, headers
    # containing credentials, query parameters, external requests, or user files.
    trace = []
    def event(kind, **data):
        if len(trace)<240:
            trace.append({"kind":kind,"elapsedMs":round((time.monotonic()-started)*1000),**data})
    def response_trace(response):
        p=urlsplit(response.url)
        if p.netloc==urlsplit(origin).netloc:
            headers=response.headers
            event("response",path=p.path,status=response.status,mime=headers.get("content-type","")[:120],
                  length=headers.get("content-length","")[:40],range=headers.get("content-range","")[:80])
    def failed_trace(request):
        p=urlsplit(request.url)
        event("requestfailed",path=p.path[:500] if p.netloc==urlsplit(origin).netloc else "[blocked nonlocal]",
              error=(request.failure or "")[:240])
    context.on("response",response_trace)
    context.on("requestfailed",failed_trace)
    context.on("request", lambda req: attempted.append(req.url))
    def complete(req):
        response = req.response()
        if req.method == "GET" and response is not None and response.status == 200:
            finished.add(req.url)
            if req.url.startswith(prefix):
                event("requestfinished",path=urlsplit(req.url).path)
    context.on("requestfinished", complete)
    try:
        page = context.new_page()
        page.on("console",lambda message:event("console",level=message.type,text=message.text[:600]) if message.type in ("error","warning") else None)
        page.on("pageerror",lambda error:event("pageerror",text=str(error)[:600]))
        page.on("worker",lambda worker:event("worker",path=urlsplit(worker.url).path[:500]))
        page.goto(origin+"/latex.html"+query, wait_until="domcontentloaded", timeout=30000)
        assert page.evaluate("location.origin")==origin
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        source = source_for(engine)
        child = b"RHMathCapacityChild\n"
        page.locator("#extras").set_input_files({"name":"child.tex","mimeType":"text/plain","buffer":child})
        expect(page.locator("#files li").filter(has_text="child.tex")).to_have_count(1)
        page.locator("#source").fill(source)
        page.locator("#engine").select_option(engine)
        if cancel_first:
            # Cancel a real started WASM load, not a fabricated compile failure.
            with context.expect_event("request", predicate=lambda req: req.method=="GET" and req.url==prefix+"busytex.wasm", timeout=120000):
                page.locator("#compile").click()
            expect(page.locator("#cancel")).to_be_enabled(timeout=10000)
            page.locator("#cancel").click()
            expect(page.locator("#status")).to_contain_text("编译已取消")
            expect(page.locator("#compile")).to_be_enabled(timeout=15000)
            expect(page.locator("#autoCompile")).not_to_be_checked()
            expect(page.locator("#pdfActions")).to_be_hidden()
            expect(page.locator(bridge_selector)).to_have_count(0,timeout=15000)
            expect(page.locator("#source")).to_have_value(source)
            expect(page.locator("#engine")).to_have_value(engine)
            # Wait beyond the idle scheduler interval; do not accept a late PDF.
            page.wait_for_timeout(4500)
            expect(page.locator("#status")).to_contain_text("编译已取消")
            expect(page.locator("#pdfActions")).to_be_hidden()
            expect(page.locator(bridge_selector)).to_have_count(0)
            page.locator("#exportZip").evaluate("(button)=>{for(let p=button.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS')p.open=true}}")
            with page.expect_download() as cancelled_export:
                page.locator("#exportZip").click()
            with zipfile.ZipFile(cancelled_export.value.path()) as archive:
                assert archive.read("main.tex").decode("utf-8")==source
                assert archive.read("child.tex")==child
            expect(page.locator("#status")).to_contain_text("已请求下载工程 ZIP")
            expect(page.locator("#pdfActions")).to_be_hidden()
            expect(page.locator("#autoCompile")).not_to_be_checked()
            expect(page.locator(bridge_selector)).to_have_count(0)
            finished.clear()
            print("PASS: actual WASM request cancelled; original ZIP preserved; no late PDF or bridge",flush=True)
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("PDF 已生成")
        expect(page.locator("#engine")).to_have_value(engine)
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        expect(page.locator("#source")).to_have_value(source)
        assert not re.search(r"容量故障|容量不足|底层字体初始化失败", page.locator("#compileAdvice").inner_text())
        with page.expect_download() as dl:
            page.locator("#pdfDownload").click()
        pdf = Path(dl.value.path())
        raw = pdf.read_bytes()
        assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
        plain = "".join(subprocess.check_output(["pdftotext", "-enc", "UTF-8", str(pdf), "-"], text=True).split())
        for token in [item[2] for item in FONTS]+["RHMathChineseArticle","RHMathCapacityChild"]:
            assert token in plain, token
        table = subprocess.check_output(["pdffonts", str(pdf)], text=True)
        embedded = set()
        for line in table.splitlines()[2:]:
            fields = line.split()
            if len(fields)>=8 and fields[-5]=="yes":
                embedded.add(re.sub(r"^[A-Z]{6}\+", "", fields[0]).removesuffix("-Identity-H"))
        assert {item[1].removesuffix(".otf") for item in FONTS} <= embedded, table
        page.locator("#exportZip").evaluate("(button)=>{for(let p=button.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS')p.open=true}}")
        with page.expect_download() as exported:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(exported.value.path()) as archive:
            assert archive.read("main.tex").decode("utf-8")==source
            assert archive.read("child.tex")==child
        assert page.locator(bridge_selector).count()==0
        print("PDF_ZIP_VERIFIED "+json.dumps({"trial":label,"engine":engine,"pdfBytes":len(raw),
              "pdfSha256":hashlib.sha256(raw).hexdigest(),"embeddedFonts":sorted(embedded),
              "completedRequired":[name for name in PAIR+OVERLAY+('busytex_biber.js',) if prefix+name in finished]}),flush=True)
        required=PAIR+OVERLAY+('busytex_biber.js',)
        # Freeze the original compiler request evidence BEFORE any diagnostic
        # fetch. The latter may never satisfy the original assertion.
        missing=[name for name in required if prefix+name not in finished]
        if preview and "texlive-rhmath-zh.data" in missing:
            name="texlive-rhmath-zh.data"
            pin=fixed_assets()[name]
            event_offset=len(trace)
            try:
                observation=page.evaluate("""async ({url,bytes,sha256})=>{
                    const r=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',
                        signal:AbortSignal.timeout(60000)});
                    if(r.status!==200||r.redirected||r.url!==url||r.headers.has('Content-Range')
                        ||r.headers.get('Content-Length')!==String(bytes)
                        ||r.headers.get('Content-Type')?.split(';')[0]!=='application/octet-stream'
                        ||!r.body)throw Error('diagnostic response identity mismatch');
                    const buffer=new Uint8Array(bytes),reader=r.body.getReader();
                    let offset=0,complete=false;
                    try{
                        for(;;){
                            const {done,value}=await reader.read();
                            if(done){complete=true;break}
                            if(offset+value.byteLength>bytes)throw Error('diagnostic body too large');
                            buffer.set(value,offset);offset+=value.byteLength;
                        }
                    }finally{
                        if(!complete){try{await reader.cancel()}catch{}}
                        reader.releaseLock();
                    }
                    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),
                        x=>x.toString(16).padStart(2,'0')).join('');
                    return {bytes:offset,sha256:digest,identityVerified:offset===bytes&&digest===sha256};
                }""",{"url":prefix+name,**pin})
                print("INDEPENDENT_BROWSER_READBACK "+json.dumps({
                    "trial":label,"name":name,"observation":observation,
                    "events":[e for e in trace[event_offset:] if e.get("path")==urlsplit(prefix+name).path],
                    "scope":"diagnostic-only-not-original-compile-request"
                }),flush=True)
            except Exception as error:
                print("INDEPENDENT_BROWSER_READBACK "+json.dumps({
                    "trial":label,"name":name,"error":str(error)[:500],
                    "scope":"diagnostic-only-not-original-compile-request"
                }),flush=True)
        for name in required:
            assert name not in missing, "No completed HTTP GET: "+name
        assert not any("/rhmath-texlive/" in url or url.endswith("/static/latex/worker.js") for url in attempted)
        if production_candidate:
            assert not any(url.startswith(origin+"/texlyre/core/busytex/") and not url.startswith(prefix) for url in attempted), "Unversioned resource request in production candidate"
        network.verify()
        print("PASS:",label,engine,"six embedded fonts, actual PDF text, original ZIP bytes, fixed pair GET and bridge cleanup",flush=True)
        return {"status":"pass","pdfBytes":len(raw),"pdfSha256":hashlib.sha256(raw).hexdigest(),"cancelledBeforeRetry":cancel_first,"engine":engine,"viewport":viewport,"elapsedMs":round((time.monotonic()-started)*1000),"embeddedFonts":sorted(embedded)}
    except Exception:
        print("FAILURE_TRACE "+json.dumps({"trial":label,"engine":engine,"events":trace},ensure_ascii=False),flush=True)
        raise
    finally:
        context.close()
        network.verify()

def main():
    if not __debug__:
        raise RuntimeError("Assertions must remain enabled")
    candidate, output = map(Path, sys.argv[1:])
    pins = fixed_assets()
    pair = candidate_identities(candidate, pins)
    assert pair == EXPECTED_PAIR
    retention=verified_retention_receipt(candidate,pair)
    pins.update(pair)
    pins.update(PREVIEW_EXTRA)
    assert len(pins)==16
    checkout=subprocess.check_output(["git","rev-parse","HEAD"],cwd=Path(__file__).resolve().parents[1],text=True).strip()
    assert re.fullmatch(r"[0-9a-f]{40}",checkout)
    report = {"schema":2,"scope":"experimental loopback main-site bridge","candidate":pair,
              "retainedSource":retention,"checkout":checkout,
              "workflowRun":os.environ.get("GITHUB_RUN_ID","local"),
              "releaseReady":False,"remoteWriteAllowed":False,"complete":False,"trials":{}}
    # Five independent Lua cold starts, three independent Xe cold starts, and cancellation/retry. No early
    # success or substitution of a new binary after any failing trial.
    trials=(
        ("desktop-xe","xelatex",{"width":1280,"height":900}),
        ("mobile-xe","xelatex",{"width":390,"height":844}),
        ("narrow-xe-cold","xelatex",{"width":320,"height":844}),
        ("desktop-lua","lualatex",{"width":1280,"height":900}),
        ("mobile-lua","lualatex",{"width":390,"height":844}),
        ("desktop-lua-cold-2","lualatex",{"width":1280,"height":900}),
        ("mobile-lua-cold-2","lualatex",{"width":390,"height":844}),
        ("narrow-lua-cold","lualatex",{"width":320,"height":844}),
        ("mobile-lua-cancel-retry","lualatex",{"width":390,"height":844}))
    network = LocalPublicationNetwork(ORIGIN)
    try:
        report["servedBefore"]=verify_http(network,pins)
        with sync_playwright() as p:
            for label, engine, viewport in trials:
                try:
                    browser = p.chromium.launch()
                    try:
                        report["trials"][label] = trial(browser,engine,viewport,label,cancel_first=label=="mobile-lua-cancel-retry")
                    finally:
                        browser.close()
                except Exception as error:
                    report["trials"][label] = {"status":"fail","error":str(error)[:6000]}
                    print("FAIL:",label,str(error),flush=True)
        report["servedAfter"]=verify_http(network,pins)
        assert report["servedBefore"]==report["servedAfter"]
        assert candidate_identities(candidate,fixed_assets())==pair
        assert verified_retention_receipt(candidate,pair)==retention
        report["complete"] = set(report["trials"])=={item[0] for item in trials} and all(row["status"]=="pass" for row in report["trials"].values())
    finally:
        (output/"result.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    return 0 if report["complete"] else 1

if __name__ == "__main__":
    sys.exit(main())
