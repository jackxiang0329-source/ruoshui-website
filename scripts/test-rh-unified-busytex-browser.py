"""Real same-origin main editor to existing BusyTeX bridge. No production data."""
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ORIGIN="http://127.0.0.1:4173"
FIXTURES=[
    ("pdflatex",r"\documentclass{article}\begin{document}RHMathUnifiedPDF\end{document}",["RHMathUnifiedPDF"]),
    ("xelatex",r"\documentclass[UTF8,fontset=fandol]{ctexart}\begin{document}中文统一编译 RHMathUnifiedXe\input{chapters/child}\end{document}",["中文统一编译","RHMathUnifiedXe","中文附件内容"]),
]

def compile_fixture(page,engine,source,tokens):
    page.locator("#source").fill(source)
    page.locator("#engine").select_option(engine)
    page.locator("#compile").click()
    expect(page.locator("#compile")).to_be_enabled(timeout=270000)
    status=page.locator("#status").inner_text()
    if "PDF 已生成" not in status:
        raise AssertionError(status+"\n"+page.locator("#log").inner_text()[-24000:])
    with page.expect_download() as download:
        page.locator("#pdfDownload").click()
    path=Path(download.value.path())
    raw=path.read_bytes()
    assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
    text="".join(subprocess.check_output(["pdftotext",str(path),"-"],text=True).split())
    for token in tokens: assert token in text, "Missing PDF text "+token
    print("PASS: main-site unified",engine,len(raw),"bytes",flush=True)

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
            page.locator("#unifiedBusytex").check()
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
        finally:context.close()
    browser.close()
