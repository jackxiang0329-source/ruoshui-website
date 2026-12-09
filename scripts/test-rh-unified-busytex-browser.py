"""Real same-origin main editor to existing BusyTeX bridge. No production data."""
import os
import re
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ORIGIN=os.environ.get("RHMATH_UNIFIED_TEST_ORIGIN","http://127.0.0.1:4173")
if ORIGIN not in ("http://127.0.0.1:4173","http://127.0.0.1:4180"):
    raise ValueError("Local CI origin only")
FIXTURES=[
    ("pdflatex",r"\documentclass{article}\begin{document}RHMathUnifiedPDF\end{document}",["RHMathUnifiedPDF"]),
    ("xelatex",r"""\documentclass[UTF8,fontset=fandol]{ctexart}
\begin{document}
中文统一编译 RHMathUnifiedXe
\par
\input{chapters/child}
\end{document}""",["中文统一编译","RHMathUnifiedXe","中文附件内容"]),
    ("lualatex",r"""\documentclass[UTF8,fontset=fandol,openany]{ctexbook}
\begin{document}
\chapter{中文统一编译}
RHMathUnifiedLua
\input{chapters/child}
\end{document}""",["中文统一编译","RHMathUnifiedLua","中文附件内容"]),
]

# Keep the original basic/Chinese cases; add a separate real multipass fixture.
MULTIPASS_SOURCE=r"""\documentclass{article}
\begin{document}
\begin{equation}
1+1=2\label{eq:unified}
\end{equation}
RHMathUnifiedReference \ref{eq:unified}.
RHMathUnifiedCitation \cite{unified}.
\bibliographystyle{plain}
\bibliography{references}
\end{document}"""
MULTIPASS_BIB="@article{unified,author={Example, Alice},title={{RHMathUnifiedBibliographyMarker}},journal={Fixture Journal},year={2026}}"
MULTIPASS_TOKENS=["RHMathUnifiedReference1.","RHMathUnifiedCitation[1].","RHMathUnifiedBibliographyMarker"]

def add_dependency(page,path,text):
    page.locator("details").filter(has=page.locator("#newPath")).evaluate("(node) => node.open = true")
    page.locator("#newPath").fill(path)
    page.locator("#newFile").click()
    page.locator("#dependencyText").fill(text)
    page.locator("#saveDependency").click()
    expect(page.locator("#compile")).to_be_enabled(timeout=10000)

ENGINE_COMMANDS={"pdflatex":{"pdflatex"},"xelatex":{"xelatex"},"lualatex":{"lualatex","luahblatex"}}
# BusyTeX LogEntry command and exit code appear in the full retained
# transcript, not necessarily the bounded page preview or a TeX banner.
PASS_HEADER=re.compile(r"^\$ (pdflatex|xelatex|lualatex|luahblatex)(?:[ \t][^\r\n]*)?\r?\nEXITCODE: (-?\d+)\r?$",re.M|re.I)

def compile_fixture(page,engine,source,tokens,require_reusable=False,selection=None):
    page.locator("#source").fill(source)
    page.locator("#engine").select_option(selection or engine)
    page.locator("#compile").click()
    expect(page.locator("#compile")).to_be_enabled(timeout=270000)
    status=page.locator("#status").inner_text()
    if "PDF 已生成" not in status:
        raise AssertionError(status+"\n"+page.locator("#log").inner_text()[-24000:])
    # Check actual upstream pass records from the downloadable transcript.
    # Do not infer success from a selected UI option or require a banner
    # that may be missing from this WASM build's log channels.
    page.locator("#logDetails").evaluate("(node)=>node.open=true")
    with page.expect_download() as log_download:
        page.locator("#downloadLog").click()
    transcript=Path(log_download.value.path()).read_text(encoding="utf-8")
    passes=PASS_HEADER.findall(transcript)
    assert passes and all(cmd.lower() in ENGINE_COMMANDS[engine] and code=="0" for cmd,code in passes), (
        "Wrong or missing actual engine pass: "+engine, passes, transcript[:2000], transcript[-2000:])
    assert "[RHMath：中间日志已省略]" not in transcript, "Incomplete engine transcript"
    if require_reusable:
        assert "不复用本次结果" not in status,status
        expect(page.locator("#autoCompileInfo")).to_have_text("真实引擎编译完成。")
    with page.expect_download() as download:
        page.locator("#pdfDownload").click()
    path=Path(download.value.path())
    raw=path.read_bytes()
    assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
    text="".join(subprocess.check_output(["pdftotext",str(path),"-"],text=True).split())
    for token in tokens: assert token in text, "Missing PDF text "+token
    print("PASS: main-site unified",engine,len(raw),"bytes",flush=True)
    return raw

with sync_playwright() as p:
    browser=p.chromium.launch()
    cases=[(engine,source,tokens,False,engine) for engine,source,tokens in FIXTURES]
    # Explicit pdf/Xe and auto Lua all run the identical reference/BibTeX contract.
    # The Lua magic comment must survive source planning and select the real engine.
    cases += [(engine,("% !TeX program = lualatex\n" if engine=="lualatex" else "")+MULTIPASS_SOURCE,
               MULTIPASS_TOKENS,True,"auto" if engine=="lualatex" else engine)
              for engine in ("pdflatex","xelatex","lualatex")]
    for engine,source,tokens,multipass,selection in cases:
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
            if engine=="lualatex":
                # Explicit selection must be available on the real main editor.
                expect(page.locator('#engine option[value="lualatex"]')).to_have_count(1)
            if not multipass and engine in ("xelatex","lualatex"):
                add_dependency(page,"chapters/child.tex","中文附件内容")
            if multipass:
                add_dependency(page,"references.bib",MULTIPASS_BIB)
            raw=compile_fixture(page,engine,source,tokens,require_reusable=multipass,selection=selection)
            expect(page.locator("#engine")).to_have_value(selection)
            if engine=="xelatex" and not multipass:
                # Verify actual returned XDV SyncTeX and real main-editor
                # forward navigation, not just PDF existence or a status label.
                expect(page.locator("#syncDownload")).to_be_enabled()
                with page.expect_download() as sync_download:
                    page.locator("#syncDownload").click()
                sync=Path(sync_download.value.path()).read_text(encoding="utf-8")
                for header in ("Output:xdv","Unit:1","Magnification:1000","X Offset:4736287","Y Offset:4736287"):
                    assert header in sync.splitlines(),header
                assert "chapters/child.tex" in sync
                page.locator("#previewMode").select_option("canvas")
                expect(page.locator("#pdfCanvas canvas")).to_have_count(1,timeout=30000)
                page.locator("#source").focus()
                selection=page.locator("#source").evaluate(r"(el)=>{const start=el.value.indexOf('中文统一编译 RHMathUnifiedXe');el.setSelectionRange(start,start);return el.value.slice(0,el.selectionStart).split('\n').length}")
                assert selection==3,selection
                expect(page.locator("#syncMain")).to_be_enabled()
                page.locator("#syncMain").click()
                expect(page.locator("#syncInfo")).to_contain_text("已定位 main.tex:3 · 第 1 页",timeout=30000)
                print("PASS: main-site actual XeLaTeX XDV SyncTeX exact source line navigation",flush=True)
            if engine=="lualatex" and not multipass:
                # Leaving the unified runtime must not silently reinterpret Lua as Xe or pdf.
                count=requests.count(ORIGIN+"/texlyre/rhmath-bridge/bridge.html")
                page.locator("#unifiedBusytex").uncheck()
                expect(page.locator("#engine")).to_have_value("lualatex")
                expect(page.locator("#pdfActions")).to_be_hidden()
                expect(page.locator("#syncMain")).to_be_disabled()
                expect(page.locator("#syncDownload")).to_be_disabled()
                page.locator("#compile").click()
                expect(page.locator("#compile")).to_be_enabled(timeout=10000)
                expect(page.locator("#status")).to_contain_text("LuaLaTeX")
                assert requests.count(ORIGIN+"/texlyre/rhmath-bridge/bridge.html")==count
                print("PASS: legacy runtime refuses Lua without silently changing engine",flush=True)
            if multipass:
                bridge_url=ORIGIN+"/texlyre/rhmath-bridge/bridge.html"
                assert requests.count(bridge_url)==1,requests.count(bridge_url)
                # Changing an irrelevant Siglum isolation setting while BusyTeX
                # is active must not discard a valid same-runtime result.
                page.locator("#isolatedCompile").check()
                expect(page.locator("#pdfActions")).to_be_visible()
                page.locator("#isolatedCompile").uncheck()
                expect(page.locator("#pdfActions")).to_be_visible()
                # No editing, no forced compile. A second click must reuse only
                # the verified same-runtime result and return byte-identical PDF.
                page.locator("#compile").click()
                expect(page.locator("#status")).to_contain_text("复用本次会话完全相同的成功输入")
                with page.expect_download() as cached:
                    page.locator("#pdfDownload").click()
                assert Path(cached.value.path()).read_bytes()==raw
                assert requests.count(bridge_url)==1
                print("PASS: main-site unified",engine,"selection",selection,"real reference/BibTeX and same-runtime PDF reuse",flush=True)
            assert not blocked,blocked
            for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data"):
                assert ORIGIN+"/texlyre/core/busytex/"+name in requests,name
            assert not any(url.endswith("/static/latex/worker.js") for url in requests)
            assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        finally:context.close()
    # 同源资源故障时禁止悄悄转回旧引擎；使用同一真实主站页面。
    context=browser.new_context(service_workers="block",accept_downloads=True)
    attempted=[]
    context.on("request",lambda req:attempted.append(req.url))
    context.route("**/texlyre/core/busytex/rhmath-chinese-overlay.json",lambda route:route.fulfill(status=503,content_type="text/plain",body="Unavailable fixture"))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        page.locator("#source").fill(FIXTURES[0][1])
        page.locator("#engine").select_option("pdflatex")
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=40000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        assert not any(url.endswith("/static/latex/worker.js") or "packages.siglum.org" in url for url in attempted)
        assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        assert page.locator("#pdfActions").is_hidden()
        print("PASS: default unified engine fails closed on unavailable resources; no Siglum fallback",flush=True)
    finally:context.close()
    # A served report with correct supplement hashes but the wrong runtime
    # must fail before loading any WASM or sending the compile request.
    context=browser.new_context(service_workers="block")
    attempted=[]
    context.on("request",lambda req:attempted.append(req.url))
    def wrong_version(route):
        response=route.fetch()
        report=response.json()
        report["runtime"]="wrong-runtime-fixture"
        route.fulfill(status=200,json=report)
    context.route("**/texlyre/core/busytex/rhmath-chinese-overlay.json",wrong_version)
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html",wait_until="domcontentloaded",timeout=30000)
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        page.locator("#source").fill(FIXTURES[0][1])
        page.locator("#engine").select_option("pdflatex")
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=40000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        assert not any(url.endswith(("/busytex.wasm","/static/latex/worker.js")) for url in attempted)
        assert page.locator('iframe[src="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        assert page.locator("#pdfActions").is_hidden()
        print("PASS: wrong runtime report rejected before any compiler load",flush=True)
    finally:context.close()
    browser.close()
