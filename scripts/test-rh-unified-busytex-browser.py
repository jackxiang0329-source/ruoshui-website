"""Real same-origin main editor to existing BusyTeX bridge. No production data."""
import io
import json
import os
import subprocess
import zipfile
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ORIGIN=os.environ.get("RHMATH_UNIFIED_TEST_ORIGIN","http://127.0.0.1:4173")
if ORIGIN not in ("http://127.0.0.1:4173","http://127.0.0.1:4180"):
    raise ValueError("Local CI origin only")
FIXTURES=[
    ("pdflatex",r"\documentclass{article}\begin{document}RHMathUnifiedPDF\end{document}",["RHMathUnifiedPDF"]),
    ("xelatex","\n".join([r"\documentclass[UTF8,fontset=fandol]{ctexart}",r"\begin{document}","中文统一编译 RHMathUnifiedXe",r"\par",r"\input{chapters/child}",r"\end{document}"]),["中文统一编译","RHMathUnifiedXe","中文附件内容"]),
    ("auto", "% !TeX program = lualatex\n"+r"\documentclass[UTF8,fontset=fandol]{ctexart}\begin{document}\ifdefined\directlua\else\errmessage{Expected LuaTeX}\fi 中文自动编译 RHMathUnifiedLua\end{document}",["中文自动编译","RHMathUnifiedLua"]),
]

def click_compile_with_trace(page):
    # Only record fixed compiler URLs in this isolated synthetic test. Never
    # include query strings, response bodies, request headers or source text.
    context=page.context
    prefix=ORIGIN+"/texlyre/core/busytex/"
    events=[]
    def record(kind,request,**fields):
        if request.url.startswith(prefix) and len(events)<160:
            events.append({"kind":kind,"method":request.method,
                           "path":urlsplit(request.url).path[:300],**fields})
    def requested(request):
        record("request",request)
    def responded(response):
        record("response",response.request,status=response.status)
    def finished(request):
        record("requestfinished",request)
    def failed(request):
        record("requestfailed",request,error=(request.failure or "")[:120])
    listeners=(("request",requested),("response",responded),
               ("requestfinished",finished),("requestfailed",failed))
    for name,listener in listeners:
        context.on(name,listener)
    try:
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        status=page.locator("#status").inner_text()
        if "PDF 已生成" not in status:
            raise AssertionError(status+"\n"+page.locator("#log").inner_text()[-24000:])
    except Exception:
        print("UNIFIED_COMPILE_HTTP_TRACE "+json.dumps(events,ensure_ascii=False),flush=True)
        raise
    finally:
        for name,listener in listeners:
            context.remove_listener(name,listener)


def compile_fixture(page,engine,source,tokens,forbidden=(),preserve=False):
    if not preserve:
        page.locator("#source").fill(source)
        page.locator("#engine").select_option(engine)
    else:
        expect(page.locator("#source")).to_have_value(source)
        expect(page.locator("#engine")).to_have_value(engine)
    click_compile_with_trace(page)
    with page.expect_download() as download:
        page.locator("#pdfDownload").click()
    path=Path(download.value.path())
    raw=path.read_bytes()
    assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
    text="".join(subprocess.check_output(["pdftotext",str(path),"-"],text=True).split())
    for token in tokens: assert token in text, "Missing PDF text "+token
    for token in forbidden: assert token not in text, "Stale PDF text "+token
    print("PASS: main-site unified",engine,len(raw),"bytes",flush=True)

def check_capacity_recovery(page,context):
    # Keep a genuine previously generated PDF, but inject a controlled compiler result.
    with page.expect_download() as previous:
        page.locator("#lastGoodDownload").click()
    old_pdf=Path(previous.value.path()).read_bytes()
    assert old_pdf.startswith(b"%PDF-")
    source="\n".join([r"\documentclass{article}",r"\begin{document}",r"\input{chapters/capacity}",r"\end{document}"])
    child="RHMathCapacityOriginalChild\n"
    page.locator("#autoCompile").uncheck()
    page.locator("details").filter(has=page.locator("#newPath")).evaluate("(node)=>node.open=true")
    page.locator("#newPath").fill("chapters/capacity.tex")
    page.locator("#newFile").click()
    page.locator("#dependencyText").fill(child)
    page.locator("#saveDependency").click()
    page.locator("#source").fill(source)
    page.locator("#engine").select_option("lualatex")
    main=page.locator("#mainFile").input_value()
    intercepted=[]
    attempted=[]
    compile_messages=[]
    def record_request(request):
        attempted.append(request.url)
    def record_console(message):
        if message.text.startswith('RHMathCapacityFixtureCompile:'):
            compile_messages.append(message.text)
    bridge=ORIGIN+"/texlyre/rhmath-bridge/bridge.html"
    # Only replace the frame document inside this browser context. No real engine
    # request or heap allocation is made by the injected failure.
    body="""<!doctype html><meta charset="utf-8"><script>
    const protocol='rhmath-busytex-session-v1',runtime='texlyre-busytex-assets-v1.4.1-rhmath-zh-v1';
    addEventListener('message',e=>{
      if(e.source!==parent||e.origin!==location.origin||e.data?.protocol!==protocol||e.data?.type!=='compile')return;
      console.info('RHMathCapacityFixtureCompile:'+e.data.payload.engine);
      const error=e.data.payload.engine==='lualatex'?'HTTP 503':'Unexpected engine';
      const engineTrace=e.data.payload.engine==='lualatex'?'Cannot enlarge memory, requested 603996160 bytes, but the limit is 603979776 bytes!':'';
      parent.postMessage({protocol,type:'result',result:{runtime,success:false,error,log:'',engineTrace}},location.origin);
    });
    parent.postMessage({protocol,type:'ready',runtime},location.origin);
    </script>"""
    def injected(route):
        intercepted.append(route.request.url)
        route.fulfill(status=200,content_type="text/html",body=body)
    context.route(bridge,injected)
    context.on('request',record_request)
    page.on('console',record_console)
    try:
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=40000)
        expect(page.locator("#status")).to_contain_text("引擎内存或 TeX 容量不足")
        expect(page.locator("#compileAdvice")).to_contain_text("603979776 字节")
        expect(page.locator("#capacityFailureHandoff")).to_be_enabled()
        expect(page.locator("#source")).to_have_value(source)
        expect(page.locator("#engine")).to_have_value("lualatex")
        expect(page.locator("#retryReport")).to_be_empty()
        expect(page.locator("#pdfActions")).to_be_hidden()
        expect(page.locator("#lastGoodActions")).to_be_visible()
        assert intercepted==[bridge],intercepted
        assert compile_messages==["RHMathCapacityFixtureCompile:lualatex"],compile_messages
        # Inspect initiated requests, not merely completed ones: aborted fallback
        # requests must also fail this acceptance test.
        assert not any("/static/latex/worker.js" in u or "/texlyre/core/busytex/" in u or "packages.siglum.org" in u for u in attempted),attempted
        assert all(u.startswith(ORIGIN+"/") or u.startswith(("blob:","data:")) for u in attempted),attempted
        assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        with page.expect_download() as saved_previous:
            page.locator("#lastGoodDownload").click()
        assert Path(saved_previous.value.path()).read_bytes()==old_pdf
        page.once("dialog",lambda dialog:dialog.accept())
        with page.expect_download() as exported:
            page.locator("#capacityFailureHandoff").click()
        with zipfile.ZipFile(exported.value.path()) as z:
            assert z.read(main).decode("utf-8")==source
            assert z.read("chapters/capacity.tex").decode("utf-8")==child
            profile=json.loads(z.read("rhmath-project.json"))
            assert profile["main"]==main and profile["engine"]=="lualatex"
            assert profile["advanced"]=={"collection":"recommended","biber":False,"bibtex":False,"index":False}
        expect(page.locator("#source")).to_have_value(source)
        print("PASS: controlled capacity failure; no retry/fallback, genuine prior PDF and exact project ZIP retained",flush=True)
    finally:
        context.unroute(bridge,injected)
        context.remove_listener('request',record_request)
        page.remove_listener('console',record_console)

    # Remove the controlled fault and compile the exact same retained project
    # using the real bridge. A retained historical PDF alone is not recovery.
    expect(page.locator("#source")).to_have_value(source)
    expect(page.locator("#engine")).to_have_value("lualatex")
    compile_fixture(page,"lualatex",source,["RHMathCapacityOriginalChild"],
                    forbidden=["RHMathUnifiedPDF"],preserve=True)
    expect(page.locator("#lastGoodActions")).to_be_visible()
    expect(page.locator("#pdfActions")).to_be_visible()
    expect(page.locator("#capacityFailureHandoff")).to_have_count(0)
    with page.expect_download() as current_pdf:
        page.locator("#pdfDownload").click()
    with page.expect_download() as current_good:
        page.locator("#lastGoodDownload").click()
    new_pdf=Path(current_pdf.value.path()).read_bytes()
    new_good=Path(current_good.value.path()).read_bytes()
    assert new_pdf!=old_pdf, "Recovery returned the historical PDF"
    assert new_good==new_pdf, "Last-good PDF was not replaced with real recovered output"
    assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
    expect(page.locator("#source")).to_have_value(source)
    print("PASS: real LuaLaTeX recovery after controlled capacity failure; fresh PDF and last-good updated from unchanged project",flush=True)

with sync_playwright() as p:
    browser=p.chromium.launch()
    for engine,source,tokens in FIXTURES:
        context=browser.new_context(service_workers="block",accept_downloads=True)
        requests=[];blocked=[]
        def route(r):
            url=r.request.url
            if not url.startswith(ORIGIN+"/") or "/rhmath-texlive/" in url:
                blocked.append(url);r.abort()
            else:r.continue_()
        context.route("**/*",route)
        context.on("requestfinished",lambda req:requests.append(req.url))
        try:
            page=context.new_page()
            page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
            expect(page.locator("#unifiedBusytex")).to_be_checked()
            # 编译必须直接使用构建配置的默认内核，而非测试手动勾选。
            if engine=="xelatex":
                page.locator("details").filter(has=page.locator("#newPath")).evaluate("(node) => node.open = true")
                page.locator("#newPath").fill("chapters/child.tex")
                page.locator("#newFile").click()
                page.locator("#dependencyText").fill("中文附件内容")
                page.locator("#saveDependency").click()
                expect(page.locator("#compile")).to_be_enabled(timeout=10000)
            compile_fixture(page,engine,source,tokens)
            assert not blocked,blocked
            for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data"):
                assert ORIGIN+"/texlyre/core/busytex/"+name in requests,name
            assert not any(url.endswith("/static/latex/worker.js") for url in requests)
            assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
            if engine=="xelatex":
                # Actual SyncTeX must locate both the exact main source and the imported child.
                expect(page.locator("#syncDownload")).to_be_enabled()
                expect(page.locator("#syncMain")).to_be_enabled()
                main=page.locator("#mainFile").input_value()
                source_field=page.locator("#source")
                source_field.focus()
                source_field.evaluate("(el)=>{const p=el.value.indexOf('RHMathUnifiedXe');el.setSelectionRange(p,p)}")
                assert source_field.evaluate("(el)=>el.value.slice(0,el.selectionStart).split('\\n').length")==3
                page.locator("#syncMain").click()
                expect(page.locator("#syncInfo")).to_contain_text("已定位 "+main+":3",timeout=30000)
                page.locator("#files li").filter(has_text="chapters/child.tex").get_by_role("button",name="编辑").click()
                child=page.locator("#dependencyText")
                expect(child).to_have_value("中文附件内容")
                child.focus()
                child.evaluate("(el)=>el.setSelectionRange(0,0)")
                page.locator("#syncChild").click()
                expect(page.locator("#syncInfo")).to_contain_text("已定位 chapters/child.tex:1",timeout=30000)
                print("PASS: main-site unified XeLaTeX real main/child SyncTeX forward navigation",flush=True)
            if engine=="pdflatex":
                expect(page.locator("#pdfActions")).to_be_visible()
                expect(page.locator("#lastGoodActions")).to_be_visible()
                page.locator("#unifiedBusytex").uncheck()
                expect(page.locator("#pdfActions")).to_be_hidden()
                expect(page.locator("#lastGoodActions")).to_be_visible()
                page.locator("#unifiedBusytex").check()
                expect(page.locator("#pdfActions")).to_be_hidden()
                expect(page.locator("#lastGoodActions")).to_be_visible()
                print("PASS: runtime switch invalidates current PDF, retains prior download",flush=True)
                check_capacity_recovery(page,context)
            if engine=="auto":
                # No magic comment: the confirmed ZIP profile is the only Lua engine selection.
                lua_source=r"\documentclass{article}\begin{document}\ifdefined\luatexversion\else\errmessage{Expected LuaTeX}\fi RHMathRestoredLuaProfile\end{document}"
                profile={"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":"lualatex","template":"paper"}
                bundle=io.BytesIO()
                with zipfile.ZipFile(bundle,"w",zipfile.ZIP_DEFLATED) as z:
                    z.writestr("main.tex",lua_source)
                    z.writestr("rhmath-project.json",json.dumps(profile))
                page.on("dialog",lambda dialog:dialog.accept())
                page.locator("#importZip").set_input_files({"name":"lua-profile.zip","mimeType":"application/zip","buffer":bundle.getvalue()})
                expect(page.locator("#applyZip")).to_be_enabled(timeout=20000)
                page.locator("#restoreProfile").check()
                page.locator("#applyZip").click()
                expect(page.locator("#engine")).to_have_value("lualatex")
                expect(page.locator("#handoffInfo")).to_contain_text("统一内核可按保留的 LuaLaTeX")
                page.locator("#includeProfile").uncheck()
                page.locator("#unifiedBusytex").uncheck()
                expect(page.locator("#includeProfile")).not_to_be_checked()
                before=len(requests)
                page.locator("#compile").click()
                expect(page.locator("#status")).to_contain_text("LuaLaTeX")
                expect(page.locator("#pdfActions")).to_be_hidden()
                assert not any("/static/latex/worker.js" in u or "/texlyre/core/busytex/" in u for u in requests[before:])
                page.locator("#unifiedBusytex").check()
                expect(page.locator("#includeProfile")).not_to_be_checked()
                compile_fixture(page,"lualatex",lua_source,["RHMathRestoredLuaProfile"],preserve=True)
                page.locator("#includeProfile").check()
                with page.expect_download() as exported:
                    page.locator("#exportZip").click()
                with zipfile.ZipFile(exported.value.path()) as z:
                    assert z.read("main.tex").decode("utf-8")==lua_source
                    assert json.loads(z.read("rhmath-project.json"))==profile
                assert not blocked,blocked
                print("PASS: confirmed Lua ZIP profile restore, legacy rejection, unified PDF and exact source re-export",flush=True)
        finally:context.close()
    # 同页连续切换内核，检查每次真实 PDF 的新标记及旧标记缺失。
    context=browser.new_context(service_workers="block",accept_downloads=True)
    requests=[];blocked=[]
    def switch_route(r):
        url=r.request.url
        if not url.startswith(ORIGIN+"/") or "/rhmath-texlive/" in url:
            blocked.append(url);r.abort()
        else:r.continue_()
    context.route("**/*",switch_route)
    context.on("requestfinished",lambda req:requests.append(req.url))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        cases=[("pdflatex",r"\documentclass{article}\begin{document}RHMathSwitchPDFOne\end{document}","RHMathSwitchPDFOne"),
               ("xelatex",r"\documentclass{article}\begin{document}RHMathSwitchXeNative\end{document}","RHMathSwitchXeNative"),
               ("lualatex",r"\documentclass{article}\begin{document}\ifdefined\directlua\else\errmessage{Expected LuaTeX}\fi RHMathSwitchLuaNative\end{document}","RHMathSwitchLuaNative"),
               ("pdflatex",r"\documentclass{article}\begin{document}RHMathSwitchPDFTwo\end{document}","RHMathSwitchPDFTwo")]
        for engine,source,marker in cases:
            expect(page.locator("#unifiedBusytex")).to_be_checked()
            compile_fixture(page,engine,source,[marker],forbidden=[other for _,_,other in cases if other!=marker])
            assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
            assert not blocked,blocked
            assert not any(url.endswith("/static/latex/worker.js") or "packages.siglum.org" in url for url in requests)
        for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data"):
            assert ORIGIN+"/texlyre/core/busytex/"+name in requests,name
        print("PASS: same-page unified PDF -> Xe -> Lua -> PDF; current PDF text and session cleanup verified",flush=True)
    finally:context.close()
    # 关闭统一模式后，Lua 源码仍须明确拒绝，不得请求旧内核或自动改为 Xe。
    context=browser.new_context(service_workers="block")
    attempted=[]
    context.on("request",lambda req:attempted.append(req.url))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        page.locator("#unifiedBusytex").uncheck()
        page.locator("#engine").select_option("lualatex")
        page.locator("#source").fill(r"\documentclass{article}\begin{document}RHMathLegacyLuaRejected\end{document}")
        page.locator("#compile").click()
        expect(page.locator("#status")).to_contain_text("LuaLaTeX")
        expect(page.locator("#pdfActions")).to_be_hidden()
        assert not any(url.endswith("/static/latex/worker.js") or "packages.siglum.org" in url or "/texlyre/core/busytex/" in url for url in attempted)
        assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        print("PASS: legacy mode rejects Lua source before engine requests",flush=True)
    finally:context.close()
    # 真实主站握手拒绝矩阵：仅篡改测试上下文内的清单响应，不改服务器或资源。
    for scenario in ("unavailable","wrong-schema","wrong-loader","wrong-runtime","partial"):
        context=browser.new_context(service_workers="block",accept_downloads=True)
        attempted=[]
        intercepted=[]
        context.on("request",lambda req:attempted.append(req.url))
        def reject_manifest(route):
            intercepted.append(route.request.url)
            if scenario=="unavailable":
                route.fulfill(status=503,content_type="text/plain",body="Unavailable fixture")
                return
            original=route.fetch(max_redirects=0,timeout=10000)
            assert original.status==200, "Expected the actual local build report"
            report=original.json()
            if scenario=="wrong-schema":
                report["schema"]=2
            elif scenario=="wrong-loader":
                assert "baseLoader" in report, "Expected a candidate build report"
                report["baseLoader"]["sha256"]="0"*64
            elif scenario=="wrong-runtime":
                report={key:report[key] for key in ("schema","kind","resourceRoot","assets")}
                report["runtime"]="wrong-runtime"
            if scenario=="partial":
                route.fulfill(status=206,headers={"Content-Type":"application/json","Content-Range":"bytes 0-0/2"},body="{}")
            else:
                route.fulfill(status=200,json=report)
        context.route("**/texlyre/core/busytex/rhmath-chinese-overlay.json",reject_manifest)
        try:
            page=context.new_page()
            page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
            expect(page.locator("#unifiedBusytex")).to_be_checked()
            page.locator("#source").fill(FIXTURES[0][1])
            page.locator("#engine").select_option("pdflatex")
            page.locator("#compile").click()
            expect(page.locator("#compile")).to_be_enabled(timeout=40000)
            expect(page.locator("#status")).to_contain_text("编译失败")
            assert intercepted, "No manifest interception: "+scenario
            assert not any(url.endswith("/static/latex/worker.js") or "packages.siglum.org" in url for url in attempted),scenario
            assert not any("/texlyre/core/busytex/" in url and url.split("/")[-1]!="rhmath-chinese-overlay.json" for url in attempted),scenario
            assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
            assert page.locator("#pdfActions").is_hidden()
            print("PASS: unified handshake rejection",scenario,"no compiler resources or fallback",flush=True)
        finally:context.close()
    # Real editor recovery UI with a deliberately injected capacity diagnostic.
    # This tests the export contract, not actual WASM exhaustion or successful TeX compilation.
    context=browser.new_context(service_workers="block",accept_downloads=True)
    requested=[];blocked=[]
    def capacity_route(route):
        url=route.request.url
        if not url.startswith(ORIGIN+"/") or "/rhmath-texlive/" in url or "/texlyre/core/busytex/" in url or url.endswith("/static/latex/worker.js"):
            blocked.append(url);route.abort();return
        if url==ORIGIN+"/texlyre/rhmath-bridge/bridge.html":
            route.fulfill(status=200,content_type="text/html",body="""<!doctype html><meta charset="utf-8"><script>
const protocol='rhmath-busytex-session-v1',runtime='texlyre-busytex-assets-v1.4.1-rhmath-zh-v1';
addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin||e.data?.protocol!==protocol||e.data?.type!=='compile')return;
 parent.postMessage({protocol,type:'result',result:{runtime,success:false,error:'exit code 1',log:'',
 engineTrace:'Cannot enlarge memory, requested 603996160 bytes, but the limit is 603979776 bytes!'}},location.origin);
});
parent.postMessage({protocol,type:'ready',runtime},location.origin);
</script>""")
            return
        route.continue_()
    context.route("**/*",capacity_route)
    context.on("request",lambda req:requested.append(req.url))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        source=r"\documentclass{article}\begin{document}RHMathCapacityRecovery\input{child}\end{document}"
        child="容量故障恢复附件\n".encode("utf-8")
        page.locator("#extras").set_input_files({"name":"child.tex","mimeType":"text/plain","buffer":child})
        expect(page.locator("#files li").filter(has_text="child.tex")).to_have_count(1)
        page.locator("#source").fill(source)
        page.locator("#engine").select_option("xelatex")
        page.locator("#autoCompile").check()
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=30000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        expect(page.locator("#compileAdvice")).to_contain_text("603979776 字节")
        expect(page.locator("#autoCompile")).not_to_be_checked()
        expect(page.locator("#autoCompileInfo")).to_contain_text("已关闭自动编译")
        expect(page.locator("#pdfActions")).to_be_hidden()
        expect(page.locator("#fontFailureBusytex")).to_have_count(0)
        button=page.locator("#capacityFailureHandoff")
        expect(button).to_be_enabled()
        decisions=[];downloads=[]
        def confirm_export(dialog):
            assert dialog.type=="confirm" and "确认导出" in dialog.message
            decisions.append(bool(decisions))
            if decisions[-1]:dialog.accept()
            else:dialog.dismiss()
        page.on("dialog",confirm_export)
        page.on("download",lambda download:downloads.append(download))
        button.click()
        expect(button).to_be_enabled(timeout=15000)
        assert decisions==[False] and not downloads
        with page.expect_download(timeout=15000) as exported:
            button.click()
        expect(button).to_be_enabled(timeout=15000)
        assert decisions==[False,True] and len(downloads)==1
        with zipfile.ZipFile(exported.value.path()) as z:
            assert z.read("main.tex").decode("utf-8")==source
            assert z.read("child.tex")==child
            profiles=[name for name in z.namelist() if name.endswith(".json")]
            assert len(profiles)==1 and json.loads(z.read(profiles[0]))["engine"]=="xelatex"
        expect(page.locator("#source")).to_have_value(source)
        expect(page.locator("#engine")).to_have_value("xelatex")
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        expect(page.locator("#pdfActions")).to_be_hidden()
        assert requested.count(ORIGIN+"/texlyre/rhmath-bridge/bridge.html")==1
        assert not blocked,blocked
        page.locator("#source").fill(source+"% updated")
        expect(button).to_have_count(0)
        page.wait_for_timeout(4500)
        expect(page.locator("#autoCompile")).not_to_be_checked()
        assert requested.count(ORIGIN+"/texlyre/rhmath-bridge/bridge.html")==1
        assert not blocked,blocked
        print("PASS: injected capacity failure -> explicit cancel/confirm ZIP -> exact source and child; no compiler or runtime switch",flush=True)
    finally:context.close()
    # End-to-end recovery on the actual same-origin bridge and the real pinned legacy engine.
    # Only the initial legacy phase may fetch public Siglum packages; all fixtures are original.
    context=browser.new_context(service_workers="block",accept_downloads=True,viewport={"width":390,"height":844})
    phase=["legacy"]
    attempted=[];finished=[];blocked=[]
    def recovery_route(route):
        req=route.request
        url=req.url
        if req.method in ("GET","HEAD") and (
            (url.startswith(ORIGIN+"/") and "/rhmath-texlive/" not in url)
            or (phase[0]=="legacy" and url.startswith("https://packages.siglum.org/"))
        ):
            route.continue_()
        else:
            blocked.append((phase[0],url,req.method))
            route.abort()
    context.route("**/*",recovery_route)
    context.on("request",lambda req:attempted.append((phase[0],req.url)))
    context.on("requestfinished",lambda req:finished.append((phase[0],req.url)))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        page.locator("#unifiedBusytex").uncheck()
        source=r"\documentclass{article}\begin{document}RHMathRecoverySameSource\end{document}"
        child="中文附件恢复内容\n".encode("utf-8")
        page.locator("#extras").set_input_files({"name":"child.tex","mimeType":"text/plain","buffer":child})
        expect(page.locator("#files li").filter(has_text="child.tex")).to_have_count(1)
        page.locator("#source").fill(source)
        page.locator("#engine").select_option("xelatex")
        page.locator("#autoCompile").check()
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        expect(page.locator("#autoCompile")).not_to_be_checked()
        expect(page.locator("#autoCompileInfo")).to_contain_text("已关闭自动编译")
        expect(page.locator("#engineTrace")).to_contain_text("cannot read font names")
        assert any(url.endswith("/static/latex/worker.js") for _,url in attempted)
        assert not any("/texlyre/core/busytex/" in url for _,url in attempted)
        expect(page.locator("#pdfActions")).to_be_hidden()
        expect(page.locator("#fontFailureBusytex")).to_be_enabled()
        phase[0]="switch"
        page.locator("#autoCompile").check()
        page.locator("#fontFailureBusytex").click()
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        expect(page.locator("#autoCompile")).not_to_be_checked()
        expect(page.locator("#source")).to_have_value(source)
        expect(page.locator("#engine")).to_have_value("xelatex")
        expect(page.locator("#fontFailureBusytex")).to_have_count(0)
        expect(page.locator("#status")).to_contain_text("尚未编译")
        # Observe beyond the four-second idle compiler interval: switching must not compile.
        page.wait_for_timeout(4500)
        expect(page.locator("#compile")).to_be_enabled()
        expect(page.locator("#pdfActions")).to_be_hidden()
        expect(page.locator("#status")).to_contain_text("尚未编译")
        assert not any(stage=="switch" and ("/texlyre/core/busytex/" in url or "/texlyre/rhmath-bridge/" in url) for stage,url in attempted)
        phase[0]="recompile"
        compile_fixture(page,"xelatex",source,["RHMathRecoverySameSource"],preserve=True)
        expect(page.locator("#files li").filter(has_text="child.tex")).to_have_count(1)
        page.locator("#exportZip").evaluate("(button)=>{for(let p=button.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS')p.open=true}}")
        with page.expect_download(timeout=15000) as exported:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(exported.value.path()) as z:
            assert z.read("main.tex").decode("utf-8")==source
            assert z.read("child.tex")==child
        phase[0]="chinese"
        chinese=r"\documentclass[UTF8,fontset=fandol]{ctexart}\begin{document}中文恢复编译 RHMathRecoveryChinese\par\input{child}\end{document}"
        compile_fixture(page,"xelatex",chinese,["中文恢复编译","RHMathRecoveryChinese","中文附件恢复内容"],forbidden=["RHMathRecoverySameSource"])
        for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data"):
            assert any(stage in ("recompile","chinese") and url==ORIGIN+"/texlyre/core/busytex/"+name for stage,url in finished),name
        assert not any(stage!="legacy" and (url.endswith("/static/latex/worker.js") or not url.startswith(ORIGIN+"/")) for stage,url in attempted)
        assert not blocked,blocked
        assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        print("PASS: real legacy font failure -> explicit BusyTeX switch -> same-source PDF -> Chinese PDF with preserved child",flush=True)
    finally:context.close()
    browser.close()
