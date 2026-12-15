"""Actual browser WASM acceptance; fails on missing assets, invalid PDF, or false success."""
import argparse, hashlib, io, os, re, subprocess, zipfile
from urllib.request import Request, urlopen
import json
from pathlib import Path
parser=argparse.ArgumentParser(description="RHMath staged real browser acceptance")
parser.add_argument("--mode", choices=("assets","editor","smoke","book","chinese-fonts","remote-book","remote-elegant","full"), default="full")
parser.add_argument("--overlay-report",type=Path,help="independently retained local overlay build report")
parser.add_argument("--require-chinese-overlay",action="store_true",help="require actual experimental local Chinese supplement HTTP requests")
parser.add_argument("--local-only", action="store_true", help="require loopback-only HTTP and reject external browser attempts")
parser.add_argument("--engine", choices=("pdf","xe","lua"), help="limit smoke or Chinese book mode (local/remote) to one engine")
parser.add_argument("--handoff-input",type=Path,help="actual main-site browser exports; required for cross-workbench gate")
parser.add_argument("--handoff-output",type=Path,help="new absolute directory for actual independent browser ZIPs")
parser.add_argument("--font-repetitions",type=int,choices=range(1,6),default=None,help="cold six-font trials, only in chinese-fonts mode (1–5)")
capacity=parser.add_mutually_exclusive_group()
capacity.add_argument("--capacity-engine-dir",type=Path,help="independently retained experimental 1 GiB pair; local Chinese-font or full experimental test only")
capacity.add_argument("--capacity-baseline",action="store_true",help="verify every fixed resource byte in the matched local baseline trial")
parser.add_argument("--capacity-book-trials",action="store_true",help="use the existing Chinese book fixture in independent capacity trials")
parser.add_argument("--capacity-longbook-trials",action="store_true",help="use a deterministic 100-page appendix stress fixture")
parser.add_argument("--isolate-book-processes",action="store_true",help="repeat the same local Chinese article/book matrix with a new browser process per fixture")
args=parser.parse_args()
if args.isolate_book_processes and (args.mode!="book" or not args.local_only or not args.require_chinese_overlay):
    parser.error("--isolate-book-processes requires book, --local-only and --require-chinese-overlay")
capacity_trial=args.capacity_baseline or args.capacity_engine_dir is not None
if capacity_trial and (args.mode not in ("chinese-fonts","full") or not args.local_only or not args.require_chinese_overlay or (args.capacity_engine_dir is not None and not args.capacity_engine_dir.is_absolute())):
    parser.error("Capacity trials require chinese-fonts or full, --local-only, --require-chinese-overlay and an absolute candidate directory when supplied")
if args.mode=="full" and args.local_only and (not capacity_trial or not args.require_chinese_overlay or os.environ.get("RHMATH_TEST_REMOTE")=="1"):
    parser.error("Local full acceptance requires fixed capacity identity and local overlay; remote canary forbidden")
if args.mode=="full" and (args.capacity_book_trials or args.capacity_longbook_trials):
    parser.error("Select fixed stress fixtures only in chinese-fonts mode")
if args.capacity_longbook_trials and (not capacity_trial or args.capacity_book_trials):
    parser.error("--capacity-longbook-trials requires a matched capacity trial and excludes --capacity-book-trials")
if args.capacity_book_trials and not capacity_trial:
    parser.error("--capacity-book-trials requires a matched capacity trial")
if args.mode=="chinese-fonts" and not args.require_chinese_overlay:
    parser.error("chinese-fonts requires --require-chinese-overlay")
if args.font_repetitions is not None and args.mode!="chinese-fonts":
    parser.error("--font-repetitions requires chinese-fonts")
if args.require_chinese_overlay and (args.mode not in ("book","chinese-fonts","full") or not args.local_only or not args.overlay_report or not args.overlay_report.is_absolute()):
    parser.error("--require-chinese-overlay requires book, chinese-fonts or full, --local-only and an absolute --overlay-report")
if args.overlay_report and not args.require_chinese_overlay:
    parser.error("--overlay-report requires --require-chinese-overlay")
if args.local_only and args.mode not in ("remote-book","remote-elegant","book","chinese-fonts","full"):
    parser.error("--local-only requires book, chinese-fonts, remote-book, remote-elegant or fixed full mode")
if args.handoff_output and (not args.handoff_input or not args.handoff_output.is_absolute() or args.engine):
    parser.error("--handoff-output requires both engines, --handoff-input and an absolute directory")
if args.handoff_output:
    args.handoff_output.mkdir(mode=0o700)
if args.handoff_input and (args.mode!="remote-book" or not args.handoff_input.is_absolute()):
    parser.error("--handoff-input requires remote-book and an absolute directory")
if args.engine and args.mode not in ("smoke","book","remote-book","chinese-fonts"):
    parser.error("--engine is only valid in smoke, book, chinese-fonts or remote-book mode")
if args.mode in ("book","remote-book","chinese-fonts") and args.engine=="pdf":
    parser.error("Chinese book requires XeLaTeX or LuaLaTeX")
if not __debug__:
    parser.error("do not disable acceptance assertions with Python -O")
base=os.environ.get("LATEX_TEST_ORIGIN","http://127.0.0.1:4173").rstrip("/")
url=base+"/texlyre/rhmath-quick/"
local_network=None
if args.local_only:
    from local_publication_network import LocalPublicationNetwork
    local_network=LocalPublicationNetwork(base)
    urlopen=local_network.open
root=Path(__file__).resolve().parent.parent/"public"/"latex"/"examples"
# Verify the HTTP resources before spending minutes booting an engine.
# A ranged request must not download hundreds of MiB of package data.
runtime_pins=json.loads(Path(__file__).with_name("versions.json").read_text(encoding="utf-8"))
runtime_assets=runtime_pins["busytex"]["runtimeAssets"]
assert len(runtime_assets)==13 and len(set(runtime_assets))==13
# Independently recorded expectations for the exact SHA-pinned assets-v1.4.1.
# This is static loader coverage only, not validation of class versions or compilation.
def verify_publication_inventory(inventory):
    required={"article.cls","ctexbook.cls","ctexart.cls","fontspec.sty","xeCJK.sty","luatexja.sty","biblatex.sty","makeidx.sty","busytex-fontindex.txt","FandolSong-Regular.otf","FandolSong-Bold.otf","FandolHei-Regular.otf","FandolHei-Bold.otf","FandolKai-Regular.otf","FandolFang-Regular.otf","elegantbook.cls","elegantnote.cls","elegantpaper.cls"}
    base_coverage={"article.cls":2,"makeidx.sty":2}
    expected={"basic":(7185,base_coverage),
              "recommended":(13236,{**base_coverage,"fontspec.sty":1}),
              "extra":(23883,{**base_coverage,"fontspec.sty":1,"biblatex.sty":1,"elegantbook.cls":1,"elegantnote.cls":1,"elegantpaper.cls":1})}
    assert isinstance(inventory,dict) and set(inventory)==set(expected), "Missing publication inventory"
    for collection,(count,listed) in expected.items():
        row=inventory[collection]
        assert row["status"]=="listed" and row["files"]==count, "Pinned loader metadata changed: "+collection
        assert row["coverage"]=={name:listed.get(name,0) for name in required}, "Pinned publication coverage changed: "+collection
        assert isinstance(row["missing"],list) and len(row["missing"])==len(required-listed.keys()) and set(row["missing"])==required-listed.keys(), "Missing resource evidence inconsistent: "+collection
        print("PASS: pinned static publication inventory",collection,count,"entries;",len(row["missing"]),"of",len(required),"fixed resources absent",flush=True)

def verify_runtime_assets():
    target=base+"/texlyre/core/busytex/rhmath-runtime-provenance.json"
    with urlopen(target,timeout=30) as response:
        assert response.status==200 and response.geturl()==target
        raw=response.read(16385)
        assert 0<len(raw)<=16384
    identity=json.loads(raw)
    pins=runtime_pins
    assert identity["schema"]==1 and identity["kind"]=="texlyre-busytex"
    assert identity["release"]==pins["busytex"]["version"]
    assert identity["upstreamArchiveSha256"]==pins["busytex"]["sha256"] and identity["texlyreCommit"]==pins["primary"]["commit"]
    assert set(identity["assets"])==set(runtime_assets)
    verify_publication_inventory(identity["publicationInventory"])
    expected_assets=identity["assets"]
    if args.capacity_baseline:
        from capacity_candidate import fixed_assets
        assert expected_assets=={name:fixed for name,fixed in fixed_assets().items() if name in runtime_assets}, "Baseline provenance differs from committed fixed pins"
        print("EXPERIMENT ONLY: fixed baseline full byte verification",flush=True)
    if args.capacity_engine_dir is not None:
        from capacity_candidate import expected_runtime, SCOPE
        expected_assets=expected_runtime(args.capacity_engine_dir,identity["assets"],runtime_assets)
        print("EXPERIMENT ONLY:",SCOPE,json.dumps({name:expected_assets[name] for name in ("busytex.js","busytex.wasm")}),flush=True)
    for name in runtime_assets:
        target=base+"/texlyre/core/busytex/"+name
        with urlopen(Request(target,method="HEAD"),timeout=30) as response:
            assert response.status==200 and response.geturl()==target, name
            size=int(response.headers.get("Content-Length","0"))
            mime=response.headers.get_content_type()
            meta=expected_assets[name]
            assert size>0 and meta["bytes"]==size and re.fullmatch(r"[a-f0-9]{64}",meta["sha256"]), "Invalid runtime asset identity: "+name
            if name.endswith(".wasm"):
                assert size>=8 and mime=="application/wasm", "Invalid WASM resource: "+name
            elif name.endswith(".data"):
                assert size>=8 and mime=="application/octet-stream", "Invalid data resource: "+name
            else:
                assert mime in ("application/javascript","text/javascript"), "Invalid JS MIME: "+name
        if name.endswith((".data",".wasm")):
            with urlopen(Request(target,headers={"Range":"bytes=0-7","Accept-Encoding":"identity"}),timeout=30) as response:
                assert response.status==206 and response.geturl()==target, "Missing HTTP range support: "+name
                assert response.headers.get("Content-Range")==f"bytes 0-7/{size}", "Invalid range: "+name
                prefix=response.read(9)
                assert len(prefix)==8, "Invalid range length: "+name
                if name.endswith(".wasm"):
                    assert prefix==bytes([0,97,115,109,1,0,0,0]), "Invalid WASM magic: "+name
        # Full HTTP readback for JS and both WASM modules; large data retain range checks.
        if not name.endswith(".data") or capacity_trial:
            digest=hashlib.sha256();count=0
            with urlopen(Request(target,headers={"Accept-Encoding":"identity"}),timeout=60) as response:
                assert response.status==200 and response.geturl()==target
                while chunk:=response.read(1024*1024):
                    count+=len(chunk)
                    assert count<=size
                    digest.update(chunk)
            assert count==size and digest.hexdigest()==meta["sha256"], "Runtime HTTP byte digest mismatch: "+name
        print("Runtime asset",name,size,"bytes",flush=True)
    if capacity_trial:
        print("PASS: capacity trial runtime assets full HTTP byte identity; not production readiness",flush=True)
    else:
        print("Runtime identity (build hashes; full HTTP digests for JS and WASM):",json.dumps(identity),flush=True)
verify_runtime_assets()
if args.require_chinese_overlay:
    from verify_chinese_overlay import verify_overlay_delivery
    overlay_identity=verify_overlay_delivery(base,args.overlay_report,urlopen)
    if capacity_trial:
        from capacity_candidate import fixed_assets
        fixed=fixed_assets()
        assert overlay_identity["assets"]=={name:fixed[name] for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data")}, "Capacity trial overlay differs from committed pins"
with urlopen(url+"pdf-preview-assets.json",timeout=30) as response:
    manifest=json.load(response)
assert manifest["schema"]==1
worker=manifest["worker"]
assert re.fullmatch(r"assets/pdf\.worker[0-9A-Za-z._-]*\.(?:mjs|js)",worker),worker
with urlopen(Request(url+worker,method="HEAD"),timeout=30) as response:
    assert response.status==200 and response.geturl()==url+worker
    assert response.headers.get_content_type() in ("application/javascript","text/javascript"),response.headers
    assert int(response.headers.get("Content-Length","0"))>0
print("PASS: PDF.js actual module worker HTTP MIME",worker,flush=True)
print("PASS: runtime HTTP assets (not a WASM compile)",flush=True)
if args.mode=="assets":
    raise SystemExit(0)
from playwright.sync_api import sync_playwright, expect

def bind_network(context):
    if local_network:
        local_network.bind(context)
    else:
        context.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())

def verify_network():
    if local_network:
        local_network.verify()
        print("PASS: no external HTTP attempts observed by browser request events",flush=True)

def compile_pdf(page,engine,collection="basic",tokens=(),allow_review=False,expected_fonts=(),minimum_pages=0):
    if page.locator("#engine").input_value()!=engine:
        page.select_option("#engine",engine)
    if page.locator("#collection").input_value()!=collection:
        page.select_option("#collection",collection)
    page.click("#compile")
    pattern=r"^真实 PDF 已生成：\d+ 字节"
    pattern+=r"(?:；日志待核验，请查看编译警告。)?$" if allow_review else r"$"
    # Wait for task completion rather than wait the full budget for a success string on known failure.
    expect(page.locator("#compile")).to_be_enabled(timeout=950000)
    actual=page.locator("#status").inner_text()
    if not re.fullmatch(pattern,actual):
        log=page.locator("#log").inner_text()
        passes=page.locator("#passInfo").inner_text()
        warnings=page.locator("#warningList").inner_text()
        raise AssertionError(f"{engine}/{collection}: {actual}\n[warnings]\n{warnings[:6000]}\n[pass list]\n{passes[:8000]}\n[log head]\n{log[:12000]}\n[log tail]\n{log[-8000:]}")
    with page.expect_download() as d:
        page.click("#download")
    pdf=Path(d.value.path()).read_bytes()
    assert pdf.startswith(b"%PDF-") and len(pdf)>1000 and b"%%EOF" in pdf[-2048:]
    if tokens:
        plain=subprocess.run(["pdftotext","-enc","UTF-8",str(d.value.path()),"-"],check=True,capture_output=True,encoding="utf-8").stdout
        plain=re.sub(r"\s+","",plain)
        for token in tokens:
            assert token in plain, "PDF missing text: "+token
    if minimum_pages:
        info=subprocess.check_output(["pdfinfo",str(d.value.path())],text=True,env={**os.environ,"LC_ALL":"C"})
        match=re.search(r"^Pages:\s+(\d+)\s*$",info,re.M)
        assert match and int(match.group(1))>=minimum_pages, "PDF page count below stress target"
        print("PASS: actual PDF page count",int(match.group(1)),flush=True)
    if expected_fonts:
        font_table=subprocess.run(["pdffonts",str(d.value.path())],check=True,capture_output=True,encoding="utf-8").stdout
        embedded=set()
        for row in font_table.splitlines()[2:]:
            fields=row.split()
            if len(fields)>=8 and fields[-5]=="yes":
                name=re.sub(r"^[A-Z]{6}\+","",fields[0]).removesuffix("-Identity-H")
                embedded.add(name)
        assert set(expected_fonts)<=embedded, "Missing embedded Fandol faces: "+", ".join(sorted(set(expected_fonts)-embedded))
        print("PASS:",engine,"six explicitly selected embedded Fandol font names",", ".join(expected_fonts),flush=True)
    print(engine,collection,len(pdf),"bytes",flush=True)
def verified_remote_compile(page,engine,collection,tokens,target,name,expected):
    # Worker response bodies can disappear from the DevTools cache after
    # compilation/unload. Observe the actual GET and completed request, and
    # verify the server's snapshot digest and length against independently
    # downloaded bytes. This is not a readback of the browser response body.
    def matches(request):
        return request.method=="GET" and request.url in (target,target[:-4])
    with page.expect_request_finished(matches,timeout=950000) as finished:
        with page.expect_response(lambda r:r.status==200 and matches(r.request),timeout=950000) as observed:
            compile_pdf(page,engine,collection,tokens,allow_review=True)
    actual=observed.value
    assert finished.value==actual.request or (finished.value.url==actual.url and finished.value.response().status==200)
    assert actual.headers.get("fileid")==name
    assert int(actual.headers.get("content-length","0"))==len(expected)
    assert actual.headers.get("x-rhmath-resource-sha256")==hashlib.sha256(expected).hexdigest()
    expect(page.locator("#compileInfo")).to_contain_text("不缓存结果")
    print("PASS:",engine,"completed remote GET; server snapshot SHA256",name,hashlib.sha256(expected).hexdigest(),flush=True)

def compile_combined_book(page,engine,remote=False,longbook=False):
    # Same real native fixture: one Chinese book with chapter refs, Biber and MakeIndex.
    combined=io.BytesIO()
    originals={name:(root/"combined"/name).read_bytes() for name in ("main.tex","sections/proof.tex","references.bib")}
    if longbook:
        from capacity_longbook import expand_book
        originals["main.tex"], stress_tokens=expand_book(originals["main.tex"])
    else:
        stress_tokens=()
    profile={"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":{"xe":"xelatex","lua":"lualatex"}[engine],"template":"book","advanced":{"collection":"extra","biber":True,"bibtex":False,"index":True,"scope":"project"}}
    with zipfile.ZipFile(combined,"w",zipfile.ZIP_DEFLATED) as z:
        for name,content in originals.items():
            z.writestr(name,content)
        z.writestr("rhmath-project.json",json.dumps(profile))
    if args.handoff_input:
        # Consume the exact bytes downloaded by the main-site browser, not a
        # regenerated lookalike. Reject mismatched fixture or missing engine.
        transferred=args.handoff_input/(profile["engine"]+".zip")
        assert transferred.is_file() and 0<transferred.stat().st_size<=2*1024*1024
        raw=transferred.read_bytes()
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            assert len(z.namelist())==4 and set(z.namelist())==set(originals)|{"rhmath-project.json"}
            assert json.loads(z.read("rhmath-project.json"))==profile
            assert all(z.read(name)==content for name,content in originals.items())
        print("PASS: exact main-site browser ZIP received",profile["engine"],hashlib.sha256(raw).hexdigest(),flush=True)
    else:
        raw=combined.getvalue()
    page.locator("#zip").set_input_files({"name":"combined.zip","mimeType":"application/zip","buffer":raw})
    expect(page.locator("#status")).to_have_text("ZIP 工程已导入：3 个文件；已恢复兼容配置",timeout=20000)
    def check_profile():
        expect(page.locator("#main")).to_have_value("main.tex")
        expect(page.locator("#engine")).to_have_value(engine)
        expect(page.locator("#collection")).to_have_value("extra")
        expect(page.locator("#compileScope")).to_have_value("project")
        expect(page.locator("#biber")).to_be_checked()
        expect(page.locator("#bibtex")).not_to_be_checked()
        expect(page.locator("#index")).to_be_checked()
        expect(page.locator("#remotePackages")).not_to_be_checked()
    check_profile()
    # Save and reload the same project; publication metadata must survive locally.
    page.click("#saveLocal")
    expect(page.locator("#saveInfo")).to_contain_text("本机工程已保存",timeout=15000)
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#status")).to_contain_text("已恢复本机浏览器自动保存的工程",timeout=15000)
    check_profile()
    page.check("#includeProfile")
    with page.expect_download(timeout=15000) as exported:
        page.click("#exportZip")
    with zipfile.ZipFile(exported.value.path()) as z:
        assert set(z.namelist())==set(originals)|{"rhmath-project.json"}
        assert json.loads(z.read("rhmath-project.json"))==profile
        assert all(z.read(name)==content for name,content in originals.items())
    page.locator("#zip").set_input_files(str(exported.value.path()))
    expect(page.locator("#status")).to_have_text("ZIP 工程已导入：3 个文件；已恢复兼容配置",timeout=20000)
    check_profile()
    print("PASS:",engine,"portable book profile, local restore, byte-exact source re-export and reimport",flush=True)
    tokens=("中文数学联合验收","基本不等式","定理1.1","由式(1.1)得到结论","参见文献[1]","TheTeXbook","RHMathInequality,2","RHMathIntegral,3")
    if remote:
        # Require a real same-origin class response with matching bytes, not just a healthy server.
        target=base+"/rhmath-texlive/"+engine+"/26/ctexbook.cls"
        with urlopen(target,timeout=15) as response:
            assert response.geturl()==target and response.headers.get("fileid")=="ctexbook.cls"
            expected=response.read(2*1024*1024+1)
            assert 0<len(expected)<=2*1024*1024
            assert response.headers.get("X-RHMath-Resource-SHA256")==hashlib.sha256(expected).hexdigest()
        page.select_option("#engine",engine)
        page.select_option("#collection","extra")
        page.check("#remotePackages")
        expect(page.locator("#remoteInfo")).to_contain_text("资源服务基础文件预检通过",timeout=15000)
        expect(page.locator("#remotePackages")).to_be_checked()
        verified_remote_compile(page,engine,"extra",tokens,target,"ctexbook.cls",expected)
    elif args.require_chinese_overlay:
        expect(page.locator("#chineseOverlayInfo")).to_be_visible()
        compile_overlay_pdf(page,engine,tokens+stress_tokens,minimum_pages=100 if longbook else 0)
        print("PASS:",engine,"actual overlay JS/data responses completed, no observed resource backend request",flush=True)
    else:
        compile_pdf(page,engine,"extra",tokens,allow_review=True)
    print("PASS:",engine,"Chinese book, Biber and MakeIndex PDF content verified",flush=True)
    if args.handoff_input:
        print("PASS:",engine,"actual main-site ZIP to independent Chinese PDF via saved and re-exported project",flush=True)
    if args.handoff_output:
        # Only publish the very ZIP that was independently reimported and
        # compiled successfully. The main-site reverse gate consumes it.
        target=args.handoff_output/(profile["engine"]+".zip")
        exported.value.save_as(str(target))
        assert target.read_bytes()==Path(exported.value.path()).read_bytes()
        print("PASS: actual independent browser export",profile["engine"],hashlib.sha256(target.read_bytes()).hexdigest(),flush=True)

def compile_overlay_pdf(page,engine,tokens,expected_fonts=(),minimum_pages=0):
    # Observe attempted requests as well as successful completions; never confuse
    # a failed backend request with proof of standalone operation.
    attempted=set()
    finished=set()
    def observe(request):
        attempted.add(request.url)
    def complete(request):
        response=request.response()
        if request.method=="GET" and response is not None and response.status==200:
            finished.add(request.url)
    page.context.on("request",observe)
    page.context.on("requestfinished",complete)
    try:
        expect(page.locator("#chineseOverlayInfo")).to_be_visible()
        expect(page.locator("#remotePackages")).not_to_be_checked()
        compile_pdf(page,engine,"extra",tokens,allow_review=True,expected_fonts=expected_fonts,minimum_pages=minimum_pages)
        for name in ("texlive-rhmath-zh.js","texlive-rhmath-zh.data"):
            assert base+"/texlyre/core/busytex/"+name in finished, "No successful overlay request: "+name
        expect(page.locator("#remotePackages")).not_to_be_checked()
    finally:
        page.context.remove_listener("request",observe)
        page.context.remove_listener("requestfinished",complete)
        assert not any("/rhmath-texlive/" in item for item in attempted), "Unexpected resource backend request attempt"


def compile_chinese_article(page,engine):
    # Explicitly exercise the missing class, filename-based loading of all six
    # font files, and the font index's TeX lookup path.
    fonts=[("SongRegular","FandolSong-Regular.otf","宋体常规"),
           ("SongBold","FandolSong-Bold.otf","宋体粗体"),
           ("HeiRegular","FandolHei-Regular.otf","黑体常规"),
           ("HeiBold","FandolHei-Bold.otf","黑体粗体"),
           ("Kai","FandolKai-Regular.otf","楷体测试"),
           ("Fang","FandolFang-Regular.otf","仿宋测试")]
    engine_package="xeCJK" if engine=="xe" else "luatexja"
    lines=[r"\documentclass[UTF8,fontset=fandol]{ctexart}",
           r"\usepackage{fontspec}",r"\usepackage{"+engine_package+"}",
           r"\IfFileExists{busytex-fontindex.txt}{}{\errmessage{RHMathMissingFontIndex}}"]
    # CTeX itself supplies the same CJK family API on both Unicode engines.
    # Avoid mixing its Lua font layer with the optional luatexja-fontspec API.
    for name,file,_ in fonts:
        lines.append(r"\newCJKfontfamily\RHMathCJK"+name+"{"+file+"}")
    lines.append(r"\begin{document}")
    for name,_,token in fonts:
        lines.append(r"{\RHMathCJK"+name+" "+token+r"}\par")
    lines.extend(["RHMathChineseArticle",r"\end{document}"])
    page.select_option("#engine",engine)
    page.select_option("#collection","extra")
    page.fill("#source","\n".join(lines))
    compile_overlay_pdf(page,engine,tuple(token for _,_,token in fonts)+("RHMathChineseArticle",),expected_fonts=tuple(file.removesuffix(".otf") for _,file,_ in fonts))
    print("PASS:",engine,"ctexart, explicit Fandol families, font index lookup and PDF text",flush=True)


def compile_combined_book_matrix(browser,engines=("xe","lua"),remote=False,fonts_only=False,repetitions=1,browser_factory=None):
    # Isolate cold-start engine resources, project state and failures. A first
    # failure must not suppress evidence from the other Unicode engine.
    failures=[]
    fresh_process=fonts_only or args.isolate_book_processes
    fixtures=(("longbook" if args.capacity_longbook_trials else "book" if args.capacity_book_trials else "article"),)*repetitions if fonts_only else (("article","book") if args.require_chinese_overlay else ("book",))
    for engine in engines:
        for trial,fixture in enumerate(fixtures,1):
            label=engine+"/"+fixture+(f"/cold-{trial}" if fonts_only else f"/isolated-{trial}" if args.isolate_book_processes else "")
            print("START:",label,flush=True)
            # Font stability trials must use separate Chromium processes, not
            # just separate contexts sharing a browser process and its caches.
            trial_browser=None
            context=None
            trial_network=None
            try:
                if fresh_process:
                    trial_browser=browser_factory()
                    trial_network=LocalPublicationNetwork(base)
                    print("COLD-PROCESS:",label,flush=True)
                active_browser=trial_browser if fresh_process else browser
                context=active_browser.new_context(accept_downloads=True,service_workers="block")
                if trial_network is not None:
                    trial_network.bind(context)
                else:
                    bind_network(context)
                page=context.new_page()
                page.on("dialog",lambda d:d.accept())
                page.on("pageerror",lambda error:print(engine,"page error:",str(error)[:1200],flush=True))
                page.goto(url,wait_until="domcontentloaded",timeout=30000)
                expect(page.locator("#status")).to_have_text("样例就绪",timeout=10000)
                if fixture=="article":
                    compile_chinese_article(page,engine)
                else:
                    compile_combined_book(page,engine,remote=remote,longbook=fixture=="longbook")
                if trial_network is not None:
                    trial_network.verify()
                    print("PASS: no external HTTP or WebSocket attempts in this cold process",flush=True)
                else:
                    verify_network()
                # Close the context and process before recording a successful
                # terminal result; a failed cleanup must not count as a pass.
                context.close()
                context=None
                if trial_browser is not None:
                    trial_browser.close()
                    trial_browser=None
                    trial_network.verify()
                if fresh_process:
                    print("TRIAL-RESULT:",label,"pass",flush=True)
            except Exception as error:
                failures.append(label)
                if fresh_process:
                    print("TRIAL-RESULT:",label,"fail",flush=True)
                print("FAIL:",label,str(error)[:32000],flush=True)
                evidence=re.search(r"Cannot enlarge memory, requested (\d+) bytes, but the limit is (\d+) bytes!",str(error),re.I)
                if evidence:
                    print("CAPACITY:",label,json.dumps({"requestedBytes":int(evidence.group(1)),"limitBytes":int(evidence.group(2))}),flush=True)
            finally:
                try:
                    if context is not None:
                        context.close()
                finally:
                    if trial_browser is not None:
                        trial_browser.close()
    assert not failures,"Chinese book acceptance failed: "+", ".join(failures)
def compile_elegant_matrix(browser):
    # Exact original classes are supplied inside each project, never installed
    # over the audited distribution. Reuse native acceptance's own fixtures.
    directory=Path(os.environ["RHMATH_ELEGANT_BROWSER_FIXTURES"])
    pins=json.loads(Path(__file__).with_name("elegant-versions.json").read_text())["templates"]
    failures=[]
    for entry in pins:
        name=entry["name"]
        context=browser.new_context(accept_downloads=True,service_workers="block")
        bind_network(context)
        try:
            folder=directory/name
            cls=(folder/entry["classFile"]).read_bytes()
            assert hashlib.sha1(f"blob {len(cls)}\0".encode()+cls,usedforsecurity=False).hexdigest()==entry["classBlob"]
            combined=io.BytesIO()
            with zipfile.ZipFile(combined,"w",zipfile.ZIP_DEFLATED) as z:
                for file in ("main.tex","sections/proof.tex","references.bib",entry["classFile"],"License"):
                    z.writestr(file,(folder/file).read_bytes())
            page=context.new_page()
            page.on("dialog",lambda d:d.accept())
            page.goto(url,wait_until="domcontentloaded",timeout=30000)
            expect(page.locator("#status")).to_have_text("样例就绪",timeout=10000)
            page.locator("#zip").set_input_files({"name":name+".zip","mimeType":"application/zip","buffer":combined.getvalue()})
            expect(page.locator("#status")).to_have_text("ZIP 工程已导入：5 个文件",timeout=20000)
            page.select_option("#engine","xe")
            page.select_option("#collection","extra")
            page.check("#biber")
            page.check("#remotePackages")
            expect(page.locator("#remoteInfo")).to_contain_text("资源服务基础文件预检通过",timeout=15000)
            compile_pdf(page,"xe","extra",("中文数学验收","RHMathElegantAcceptance","ProofMarker","TheTeXbook"),allow_review=True)
            expect(page.locator("#compileInfo")).to_contain_text("不缓存结果")
            verify_network()
            print("PASS:",name,"fixed original class supplied",entry["classBlob"],"Chinese PDF markers verified",flush=True)
        except Exception as error:
            failures.append(name)
            print("FAIL:",name,str(error)[:32000],flush=True)
        finally:
            context.close()
    assert not failures,"Original Elegant browser acceptance failed: "+", ".join(failures)

with sync_playwright() as p:
    if args.mode=="chinese-fonts" or args.isolate_book_processes:
        compile_combined_book_matrix(None,(args.engine,) if args.engine else ("xe","lua"),
            fonts_only=args.mode=="chinese-fonts",repetitions=args.font_repetitions or 1,
            browser_factory=lambda:p.chromium.launch(headless=True,args=["--disable-dev-shm-usage"]))
        raise SystemExit(0)
    browser=p.chromium.launch(headless=True,args=["--disable-dev-shm-usage"])
    context=browser.new_context(accept_downloads=True,service_workers="block")
    bind_network(context)
    page=context.new_page()
    page.on("dialog",lambda d:d.accept())
    page.on("pageerror",lambda error: print("Page error: "+str(error)[:1200],flush=True))
    page.goto(url,wait_until="domcontentloaded")
    expect(page.locator("#status")).to_have_text("样例就绪",timeout=10000)
    verify_network()
    if args.mode=="smoke":
        initial_collection=page.locator("#collection").input_value()
        page.select_option("#collection","extra")
        page.click("#coverageCheck")
        expect(page.locator("#coverageInfo")).to_contain_text("7/18",timeout=15000)
        expect(page.locator("#coverageInfo")).to_contain_text("ctexbook.cls")
        expect(page.locator("#coverageInfo")).to_contain_text("不代表实际可编译")
        page.select_option("#collection","basic")
        expect(page.locator("#coverageInfo")).to_contain_text("2/18")
        page.select_option("#collection",initial_collection)
        expect(page.locator("#remotePackages")).not_to_be_checked()
        print("PASS: actual fixed publication coverage UI; no automatic resource or engine switching",flush=True)
        engines=(args.engine,) if args.engine else ("pdf","xe","lua")
        for engine in engines:
            marker="RHMathSmoke"+engine.upper()
            page.fill("#source",r"\documentclass{article}\usepackage{amsmath}\begin{document}"+marker+r"\[1+1=2\]\end{document}")
            compile_pdf(page,engine,"basic",(marker,))
            page.fill("#source",r"\documentclass{article}\begin{document}\RHMathIntentionalUndefinedCommand\end{document}")
            page.click("#compile")
            expect(page.locator("#compile")).to_be_enabled(timeout=950000)
            expect(page.locator("#download")).to_be_hidden()
            assert "Undefined control sequence" in page.locator("#log").inner_text(),page.locator("#status").inner_text()
            print("PASS: actual",engine,"valid PDF and invalid source rejection",flush=True)
        # Real bounded TeX grouping-stack exhaustion, not an injected result or
        # a fabricated log. Check the independent workbench's recovery behavior.
        capacity_source=r"\documentclass{article}\begin{document}\def\RHMathCapacity{\begingroup\RHMathCapacity}\RHMathCapacity\end{document}"
        capacity_engine=engines[0]
        page.select_option("#engine",capacity_engine)
        page.select_option("#collection","basic")
        page.fill("#source",capacity_source)
        page.check("#autoCompile")
        page.click("#compile")
        expect(page.locator("#compile")).to_be_enabled(timeout=950000)
        expect(page.locator("#log")).to_contain_text("TeX capacity exceeded")
        expect(page.locator("#autoCompile")).not_to_be_checked()
        expect(page.locator("#compileInfo")).to_contain_text("已关闭自动编译")
        expect(page.locator("#download")).to_be_hidden()
        expect(page.locator("#source")).to_have_value(capacity_source)
        expect(page.locator("#engine")).to_have_value(capacity_engine)
        with page.expect_download() as failure_log:
            page.click("#logDownload")
        assert "TeX capacity exceeded" in Path(failure_log.value.path()).read_text(encoding="utf-8")
        with page.expect_download() as preserved:
            page.click("#exportZip")
        with zipfile.ZipFile(preserved.value.path()) as archive:
            assert archive.read("main.tex").decode("utf-8")==capacity_source
        page.fill("#source",r"\documentclass{article}\begin{document}RHMathCapacityRecovery\end{document}")
        page.wait_for_timeout(5500)
        expect(page.locator("#download")).to_be_hidden()
        expect(page.locator("#autoCompile")).not_to_be_checked()
        compile_pdf(page,capacity_engine,"basic",("RHMathCapacityRecovery",))
        print("PASS: actual TeX capacity fault stops auto compilation, preserves original ZIP/log and permits explicit recovery",flush=True)
        browser.close()
        raise SystemExit(0)
    if args.mode in ("book","remote-book"):
        compile_combined_book_matrix(browser,(args.engine,) if args.engine else ("xe","lua"),remote=args.mode=="remote-book")
        browser.close()
        raise SystemExit(0)
    if args.mode=="remote-elegant":
        compile_elegant_matrix(browser)
        browser.close()
        raise SystemExit(0)
    page.check("#professionalToggle")
    try:
        expect(page.locator("#professionalHost .cm-content")).to_be_visible(timeout=30000)
        expect(page.locator("#source")).to_be_hidden()
    except Exception:
        print("Professional editor initialization failed:",page.locator("#editorInfo").inner_text()[:1800],flush=True)
        print("Editor toggle checked:",page.locator("#professionalToggle").is_checked(),flush=True)
        raise
    editor=page.locator("#professionalHost .cm-content")
    editor.fill("\\fr")
    editor.press("End")
    editor.press("Control+Space")
    expect(page.locator(".cm-tooltip-autocomplete")).to_be_visible(timeout=5000)
    page.locator(".cm-tooltip-autocomplete li").filter(has_text=re.compile(r"^\\frac$")).click()
    expect(page.locator("#source")).to_have_value(r"\frac")
    editor.fill("\\label{eq:local}\n\\eqref{eq:")
    editor.press("End")
    editor.press("Control+Space")
    expect(page.locator(".cm-tooltip-autocomplete")).to_be_visible(timeout=5000)
    page.locator(".cm-tooltip-autocomplete li").filter(has_text="eq:local").click()
    expect(page.locator("#source")).to_have_value("\\label{eq:local}\n\\eqref{eq:local")
    # Actual snippet insertion, editable placeholders and environment closing.
    editor.fill("")
    page.select_option("#mathSnippet","frac")
    page.click("#insertSnippet")
    expect(page.locator("#source")).to_have_value(r"\frac{a}{b}")
    editor.press("2")
    editor.press("Tab")
    editor.press("3")
    expect(page.locator("#source")).to_have_value(r"\frac{2}{3}")
    editor.press("Escape")
    editor.fill("\\begin{align}")
    editor.press("Control+End")
    editor.press("Escape")
    editor.press("Enter")
    expect(page.locator("#source")).to_have_value("\\begin{align}\n  \n\\end{align}")
    editor.fill("\\end{proof}")
    # The linter runs after a debounce. Wait for the warning marker before opening the panel.
    expect(page.locator("#professionalHost .cm-lint-marker-warning")).to_be_visible(timeout=10000)
    page.locator("#professionalDiagnostics").click()
    expect(page.locator("#professionalHost .cm-panel-lint")).to_contain_text("静态提示：未在当前文件找到对应的 begin",timeout=10000)
    editor.press("Escape")
    page.locator("#professionalHost .cm-content").fill(r"\documentclass{article}\begin{document}ProfessionalEditorMarker\end{document}")
    assert "ProfessionalEditorMarker" in page.locator("#source").input_value()
    # Project search reads the live CodeMirror buffer and selects the match in-place.
    page.keyboard.press("Control+Shift+F")
    expect(page.locator("#projectSearchQuery")).to_be_focused()
    page.fill("#projectSearchQuery","ProfessionalEditorMarker")
    page.click("#projectSearchButton")
    expect(page.locator("#projectSearchInfo")).to_contain_text("找到 1 处")
    page.locator("#projectSearchResults button").first.click()
    expect(page.locator("#status")).to_contain_text("已定位 main.tex:1:")
    assert page.locator("#source").evaluate("(el)=>el.value.slice(el.selectionStart,el.selectionEnd)")=="ProfessionalEditorMarker"
    # Configuration files use the same searchable and editable extension policy.
    page.locator("#files").set_input_files({"name":"local.cfg","mimeType":"text/plain","buffer":b"FirstLine\rSecondConfigMarker\r\nThirdLine"})
    expect(page.locator("#status")).to_have_text("已导入 2 个文件")
    expect(page.locator("#tree .tree-file").filter(has_text="local.cfg")).to_be_visible()
    page.fill("#projectSearchQuery","SecondConfigMarker")
    page.click("#projectSearchButton")
    page.locator("#projectSearchResults button").filter(has_text="local.cfg:2:1").click()
    expect(page.locator("#status")).to_contain_text("已定位 local.cfg:2:1")
    expect(page.locator("#edit")).to_have_value("local.cfg")
    assert page.locator("#source").evaluate("(el)=>el.value.slice(el.selectionStart,el.selectionEnd)")=="SecondConfigMarker"
    with page.expect_download() as config_zip:
        page.click("#exportZip")
    with zipfile.ZipFile(config_zip.value.path()) as archive:
        assert archive.read("local.cfg")==b"FirstLine\rSecondConfigMarker\r\nThirdLine"
    page.click("#deleteFile")
    expect(page.locator("#edit")).to_have_value("main.tex")
    expect(page.locator("#status")).to_have_text("已删除 local.cfg")
    expect(page.locator("#professionalHost .cm-content")).to_be_visible(timeout=30000)
    if args.mode=="editor":
        page.uncheck("#professionalToggle")
        expect(page.locator("#source")).to_be_visible()
        assert "ProfessionalEditorMarker" in page.locator("#source").input_value()
        print("PASS: editor interactions (not a WASM compile)",flush=True)
        browser.close()
        raise SystemExit(0)
    compile_pdf(page,"xe","basic",("ProfessionalEditorMarker",))
    page.uncheck("#professionalToggle")
    expect(page.locator("#source")).to_be_visible()
    assert "ProfessionalEditorMarker" in page.locator("#source").input_value()
    old=r"\documentclass{article}\begin{document}OldAdvancedSnapshot\end{document}"
    new=r"\documentclass{article}\begin{document}NewAdvancedSnapshot\end{document}"
    page.fill("#source",old)
    page.evaluate("""next=>{document.getElementById('compile').click();const s=document.getElementById('source');if(s.disabled)throw Error('source locked');s.value=next;s.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('saveLocal').click()}""",new)
    expect(page.locator("#compile")).to_be_enabled(timeout=930000)
    expect(page.locator("#status")).to_contain_text("旧快照编译成功")
    expect(page.locator("#download")).to_be_hidden()
    expect(page.locator("#source")).to_have_value(new)
    compile_pdf(page,"xe","basic",("NewAdvancedSnapshot",))
    page.click("#compile")
    expect(page.locator("#status")).to_contain_text("复用未修改工程")
    page.click("#forceCompile")
    expect(page.locator("#compile")).to_be_enabled(timeout=930000)
    expect(page.locator("#status")).to_have_text(re.compile(r"^真实 PDF 已生成：\d+ 字节$"))
    page.check("#autoCompile")
    page.fill("#source",r"\documentclass{article}\begin{document}AutoAdvancedMarker\end{document}")
    expect(page.locator("#status")).to_have_text(re.compile(r"^真实 PDF 已生成：\d+ 字节$"),timeout=940000)
    with page.expect_download() as dl:
        page.click("#download")
    assert "AutoAdvancedMarker" in subprocess.check_output(["pdftotext",dl.value.path(),"-"],text=True)
    page.uncheck("#autoCompile")
    page.click("#reset")
    page.fill("#source",r"\documentclass{article}\usepackage{hyperref}\begin{document}\section{FirstPage}\newpage\section{SecondPage}\end{document}")
    compile_pdf(page,"xe","basic",("FirstPage","SecondPage"))
    try:
        expect(page.locator("#syncCanvas canvas")).to_have_count(1,timeout=30000)
    except AssertionError as exc:
        raise AssertionError("PDF.js canvas failed: "+page.locator("#syncInfo").inner_text()+
                             " | "+page.locator("#pointInfo").inner_text()) from exc
    page.fill("#pdfPage","2")
    page.click("#pdfGo")
    expect(page.locator("#syncCanvas canvas")).to_have_attribute("aria-label","PDF 第 2 页",timeout=30000)
    page.select_option("#pdfZoom","1.5")
    expect(page.locator("#syncInfo")).to_contain_text("第 2 / 2 页",timeout=30000)
    page.get_by_text("PDF 目录与正文搜索",exact=True).click()
    page.click("#pdfOutlineLoad")
    expect(page.locator("#pdfOutline button").filter(has_text="FirstPage")).to_be_visible(timeout=30000)
    page.locator("#pdfOutline button").filter(has_text="FirstPage").click()
    expect(page.locator("#syncCanvas canvas")).to_have_attribute("aria-label","PDF 第 1 页",timeout=30000)
    page.fill("#pdfQuery","SecondPage")
    page.click("#pdfSearch")
    expect(page.locator("#pdfSearchInfo")).to_contain_text("找到 1 个匹配页面",timeout=30000)
    page.locator("#pdfResults button").click()
    expect(page.locator("#syncCanvas canvas")).to_have_attribute("aria-label","PDF 第 2 页",timeout=30000)
    page.click("#reset")
    expect(page.locator("#pdfResults button")).to_have_count(0)
    for engine in ("pdf","xe","lua"):
        compile_pdf(page,engine)
    last_full_url=page.locator("#download").get_attribute("href")
    expect(page.locator("#previousPdf")).to_be_hidden()
    page.fill("#source",r"\documentclass{article}\begin{document}\rhmathUndefinedCommand\end{document}")
    expect(page.locator("#previousPdf")).to_be_visible()
    expect(page.locator("#previousPdfDownload")).to_have_attribute("href",last_full_url)
    expect(page.locator("#previousPdfOpen")).to_have_attribute("href",last_full_url)
    expect(page.locator("#download")).to_be_hidden()
    expect(page.locator("#preview")).not_to_have_attribute("src", re.compile(".+"))
    page.click("#compile")
    expect(page.locator("#compile")).to_be_enabled(timeout=930000)
    expect(page.locator("#download")).to_be_hidden()
    assert "真实 PDF 已生成" not in page.locator("#status").inner_text()
    expect(page.locator("#previousPdf")).to_be_visible()
    expect(page.locator("#previousPdfDownload")).to_have_attribute("href",last_full_url)
    assert page.evaluate("async url => (await fetch(url)).ok",last_full_url)
    print("invalid input rejected; previous full PDF retained",flush=True)
    nested=io.BytesIO()
    with zipfile.ZipFile(nested,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("book/main.tex",r"\documentclass{article}\begin{document}\input{sections/proof}\end{document}")
        z.writestr("book/sections/proof.tex","NestedProofMarker")
        z.writestr("README.txt","outside compile root")
    page.locator("#zip").set_input_files({"name":"nested.zip","mimeType":"application/zip","buffer":nested.getvalue()})
    expect(page.locator("#main")).to_have_value("book/main.tex",timeout=20000)
    page.select_option("#compileScope","main")
    expect(page.locator("#compileRootInfo")).to_contain_text("根目录外 1 个文件")
    compile_pdf(page,"xe","basic",("NestedProofMarker",))
    page.check("#includeProfile")
    with page.expect_download() as exported:
        page.click("#exportZip")
    archive_path=Path(exported.value.path())
    import json
    with zipfile.ZipFile(archive_path) as z:
        profile=json.loads(z.read("rhmath-project.json"))
        assert profile["main"]=="book/main.tex"
        assert profile["advanced"]["scope"]=="main"
        assert z.read("book/sections/proof.tex")==b"NestedProofMarker"
        assert z.read("README.txt")==b"outside compile root"
    page.click("#reset")
    page.locator("#zip").set_input_files(str(archive_path))
    expect(page.locator("#main")).to_have_value("book/main.tex",timeout=20000)
    expect(page.locator("#compileScope")).to_have_value("main")
    expect(page.locator("#compileRootInfo")).to_contain_text("根目录外 1 个文件")
    compile_pdf(page,"xe","basic",("NestedProofMarker",))
    page.uncheck("#includeProfile")
    page.click("#reset")
    # Verify actual MakeIndex output, not merely successful PDF generation.
    index_source=(root/"index.tex").read_text(encoding="utf-8")
    page.fill("#source",index_source)
    page.check("#index")
    for engine in ("pdf","xe","lua"):
        compile_pdf(page,engine,"extra",("Cauchyinequality,1","Integral,2"))
    page.uncheck("#index")
    print("MakeIndex output verified in all three engines",flush=True)
    # Traditional BibTeX is separate from Biber; insist on actual numbered citations.
    bib_bundle=io.BytesIO()
    with zipfile.ZipFile(bib_bundle,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("bibtex.tex",(root/"bibtex.tex").read_bytes())
        z.writestr("references.bib",(root/"references.bib").read_bytes())
    page.locator("#zip").set_input_files({"name":"bibtex.zip","mimeType":"application/zip","buffer":bib_bundle.getvalue()})
    expect(page.locator("#main")).to_have_value("bibtex.tex",timeout=20000)
    page.uncheck("#biber")
    page.uncheck("#index")
    page.check("#bibtex")
    for engine in ("pdf","xe","lua"):
        compile_pdf(page,engine,"extra",("Theorem1followsfrom","Thetypesettingreferenceis[1].","TheTeXbook","Addison-Wesley,1984."))
    page.uncheck("#bibtex")
    print("Traditional BibTeX output verified in all three engines",flush=True)
    compile_combined_book_matrix(browser)
    bundle=io.BytesIO()
    with zipfile.ZipFile(bundle,"w",zipfile.ZIP_DEFLATED) as z:
        for name in ("main.tex","sections/proof.tex","references.bib"):
            z.writestr(name,(root/name).read_bytes())
    page.locator("#zip").set_input_files({"name":"fixture.zip","mimeType":"application/zip","buffer":bundle.getvalue()})
    expect(page.locator("#status")).to_have_text("ZIP 工程已导入：3 个文件",timeout=20000)
    # The project file list is a real navigation surface, not decorative text.
    page.locator("#tree .tree-file").filter(has_text="sections/proof.tex").click()
    expect(page.locator("#edit")).to_have_value("sections/proof.tex")
    expect(page.locator("#tree .tree-file[aria-current=page]")).to_have_text("sections/proof.tex")
    # Search every imported source file, then navigate to the exact Unicode/TeX token.
    page.fill("#projectSearchQuery","反向求和")
    page.click("#projectSearchButton")
    expect(page.locator("#projectSearchInfo")).to_contain_text("找到 1 处")
    hit=page.locator("#projectSearchResults button").filter(has_text="sections/proof.tex:9:8")
    expect(hit).to_be_visible()
    hit.click()
    expect(page.locator("#status")).to_contain_text("已定位 sections/proof.tex:9:8")
    expect(page.locator("#edit")).to_have_value("sections/proof.tex")
    assert page.locator("#source").evaluate("(el)=>el.value.slice(el.selectionStart,el.selectionEnd)")=="反向求和"
    # TeX metacharacters are literal, not interpreted as a regular expression.
    page.fill("#projectSearchQuery",r"\ref{thm:sum}")
    page.click("#projectSearchButton")
    hit=page.locator("#projectSearchResults button").filter(has_text="sections/proof.tex:14:15")
    expect(hit).to_be_visible()
    hit.click()
    expect(page.locator("#status")).to_contain_text("已定位 sections/proof.tex:14:15")
    assert page.locator("#source").evaluate("(el)=>el.value.slice(el.selectionStart,el.selectionEnd)")==r"\ref{thm:sum}"
    page.fill("#projectSearchQuery","NoSuchRHMathToken")
    page.click("#projectSearchButton")
    expect(page.locator("#projectSearchInfo")).to_contain_text("找到 0 处")
    page.select_option("#edit","sections/proof.tex")
    assert "section" in page.locator("#source").input_value()
    page.check("#biber")
    compile_pdf(page,"xe","extra",("数学证明与交叉引用","TikZ","TheTeXbook"))
    expect(page.locator("#download")).to_have_attribute("download","main.pdf")
    expect(page.locator("#synctex")).to_be_visible(timeout=10000)
    expect(page.locator("#artifactInfo")).to_contain_text("真实 SyncTeX")
    with page.expect_download() as syn:
        page.click("#synctex")
    sync_bytes=Path(syn.value.path()).read_bytes()
    if sync_bytes.startswith(b"\x1f\x8b"):
        import gzip
        sync_bytes=gzip.decompress(sync_bytes)
    assert b"SyncTeX Version:1" in sync_bytes
    assert b"sections/proof.tex" in sync_bytes
    expect(page.locator("#syncCanvas canvas")).to_have_count(1,timeout=30000)
    page.select_option("#edit","sections/proof.tex")
    page.locator("#source").evaluate("(el)=>{const p=el.value.split('\\n').slice(0,2).join('\\n').length+1;el.setSelectionRange(p,p)}")
    # Only bounded known header fields; never dump source paths or project text.
    allowed_headers=(b"SyncTeX Version:",b"Output:",b"Magnification:",b"Unit:",b"X Offset:",b"Y Offset:")
    headers=[row[:100].decode("ascii",errors="replace") for row in sync_bytes.split(b"Content:",1)[0].splitlines() if row.startswith(allowed_headers)][:12]
    print("Actual SyncTeX header:",headers,flush=True)
    try:
        expect(page.locator("#syncForward")).to_be_enabled(timeout=30000)
        page.click("#syncForward")
        expect(page.locator("#syncInfo")).to_contain_text("已定位 sections/proof.tex:3",timeout=30000)
    except Exception:
        print("SyncTeX UI diagnostic:",page.locator("#pointInfo").inner_text()[:1000],page.locator("#syncInfo").inner_text()[:1000],flush=True)
        raise
    page.select_option("#engine","lua")
    expect(page.locator("#download")).to_be_hidden()
    page.select_option("#engine","xe")
    with page.expect_download() as d:
        page.click("#exportZip")
    with zipfile.ZipFile(d.value.path()) as z:
        assert set(z.namelist())=={"main.tex","sections/proof.tex","references.bib"}
        assert z.testzip() is None
        for name in z.namelist():
            assert z.read(name)==(root/name).read_bytes(), "ZIP content changed: "+name
    print("Chinese multifile/Biber and ZIP export verified",flush=True)
    # Adding a second full document must not silently change the selected entry point.
    page.locator("#files").set_input_files({"name":"other.tex","mimeType":"text/plain","buffer":b"\\documentclass{article}\\begin{document}Other\\end{document}"})
    expect(page.locator("#main")).to_have_value("main.tex")
    page.select_option("#edit","other.tex")
    page.click("#deleteFile")
    expect(page.locator("#tree")).not_to_contain_text("other.tex")
    # 仅打开含 BOM/CRLF 的文本，不应改变 ZIP 中原始字节。
    original=b"\xef\xbb\xbfline one\r\nline two\r\n"
    page.locator("#files").set_input_files({"name":"notes.txt","mimeType":"text/plain","buffer":original})
    expect(page.locator("#status")).to_have_text("已导入 4 个文件")
    page.select_option("#edit","notes.txt")
    page.select_option("#edit","main.tex")
    with page.expect_download() as d:
        page.click("#exportZip")
    with zipfile.ZipFile(d.value.path()) as z:
        assert z.read("notes.txt")==original
    page.fill("#newPath","sections/new.tex")
    page.click("#newFile")
    expect(page.locator("#edit")).to_have_value("sections/new.tex")
    page.fill("#source","% New chapter\n")
    with page.expect_download() as d:
        page.click("#exportZip")
    with zipfile.ZipFile(d.value.path()) as z:
        assert z.read("sections/new.tex")==b"% New chapter\n"
    page.click("#deleteFile")
    expect(page.locator("#status")).to_have_text("已删除 sections/new.tex")
    expect(page.locator("#tree")).not_to_contain_text("sections/new.tex")
    page.select_option("#edit","main.tex")
    page.click("#deleteFile")
    expect(page.locator("#status")).to_contain_text("不能删除当前主文件")
    print("Project file lifecycle and BOM/CRLF round-trip verified",flush=True)
    # IndexedDB 本地自动保存：刷新后恢复工程与未导出的编辑。
    page.select_option("#edit","main.tex")
    page.select_option("#engine","lua")
    page.check("#biber")
    page.fill("#source",r"\documentclass{article}\begin{document}Local autosave survives reload.\end{document}")
    expect(page.locator("#status")).to_contain_text("工程或编译设置已修改")
    expect(page.locator("#saveInfo")).to_contain_text("本机工程已保存",timeout=30000)
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#status")).to_contain_text("已恢复本机浏览器自动保存的工程",timeout=10000)
    assert "Local autosave survives reload." in page.locator("#source").input_value()
    assert page.locator("#engine").input_value()=="lua"
    expect(page.locator("#biber")).to_be_checked()
    with page.expect_download() as d:
        page.click("#exportZip")
    with zipfile.ZipFile(d.value.path()) as z:
        assert b"Local autosave survives reload." in z.read("main.tex")
    # Two tabs restore the same revision; the second cannot silently overwrite the first.
    other=context.new_page()
    other.goto(url,wait_until="domcontentloaded")
    expect(other.locator("#status")).to_contain_text("已恢复本机浏览器自动保存的工程",timeout=10000)
    page.fill("#source",r"\documentclass{article}\begin{document}First tab wins.\end{document}")
    page.click("#saveLocal")
    expect(page.locator("#saveInfo")).to_contain_text("本机工程已保存",timeout=30000)
    other.fill("#source",r"\documentclass{article}\begin{document}Stale tab.\end{document}")
    other.click("#saveLocal")
    expect(other.locator("#saveInfo")).to_contain_text("另一标签页",timeout=30000)
    expect(other.locator("#autoSave")).not_to_be_checked()
    other.close()
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#source")).to_have_value(r"\documentclass{article}\begin{document}First tab wins.\end{document}",timeout=10000)
    page.click("#clearLocal")
    expect(page.locator("#status")).to_contain_text("本机自动保存已清除")
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#status")).to_have_text("样例就绪",timeout=10000)
    expect(page.locator("#autoSave")).not_to_be_checked()
    page.fill("#source","Unpersisted sample")
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#status")).to_have_text("样例就绪",timeout=10000)
    assert page.locator("#source").input_value()!="Unpersisted sample"
    page.check("#autoSave")
    expect(page.locator("#saveInfo")).to_contain_text("本机工程已保存",timeout=30000)
    print("IndexedDB autosave, reload restore and explicit local-data clearing verified",flush=True)
    # Fresh project: the partial PDF must omit the first chapter, never mutate the ZIP.
    chapter_context=browser.new_context(accept_downloads=True,service_workers="block")
    bind_network(chapter_context)
    chapter_page=chapter_context.new_page()
    chapter_page.on("dialog",lambda dialog:dialog.accept())
    try:
        chapter_page.goto(url,wait_until="domcontentloaded")
        expect(chapter_page.locator("#status")).to_have_text("样例就绪",timeout=10000)
        original=(r"\documentclass{book}"+"\n"+r"\begin{document}"+"\n"+r"\include{chapters/first}"+"\n"+r"\include{chapters/second}"+"\n"+r"\end{document}"+"\n").encode("ascii")
        entries={"main.tex":original,"chapters/first.tex":b"\\chapter{First}\nRHMathFirstChapterMarker\n","chapters/second.tex":b"\\chapter{Second}\nRHMathSecondChapterMarker\n"}
        chapter_zip=io.BytesIO()
        with zipfile.ZipFile(chapter_zip,"w",zipfile.ZIP_DEFLATED) as z:
            for name,data in entries.items():
                z.writestr(name,data)
        chapter_page.locator("#zip").set_input_files({"name":"chapters.zip","mimeType":"application/zip","buffer":chapter_zip.getvalue()})
        expect(chapter_page.locator("#status")).to_have_text("ZIP 工程已导入：3 个文件",timeout=20000)
        chapter_page.select_option("#engine","pdf")
        chapter_page.select_option("#collection","basic")
        chapter_page.click("#scanChapters")
        chapter_page.select_option("#chapterTrial","chapters/second")
        chapter_page.click("#compile")
        expect(chapter_page.locator("#status")).to_contain_text("分章试编 PDF 已生成",timeout=930000)
        with chapter_page.expect_download() as dl:
            chapter_page.click("#download")
        assert dl.value.suggested_filename.endswith("-partial.pdf")
        plain=subprocess.run(["pdftotext","-enc","UTF-8",str(dl.value.path()),"-"],check=True,capture_output=True,encoding="utf-8").stdout
        assert "RHMathSecondChapterMarker" in plain and "RHMathFirstChapterMarker" not in plain
        expect(chapter_page.locator("#compileInfo")).to_contain_text("不缓存")
        with chapter_page.expect_download() as dl:
            chapter_page.click("#exportZip")
        with zipfile.ZipFile(dl.value.path()) as z:
            assert all(z.read(name)==data for name,data in entries.items())
        chapter_page.select_option("#chapterTrial","")
        compile_pdf(chapter_page,"pdf","basic",("RHMathFirstChapterMarker","RHMathSecondChapterMarker"),allow_review=True)
        print("Chapter trial PDF, exact original ZIP and full-compile restoration verified",flush=True)
        # Explicit AUX baseline capture after a real full build, then edit only chapter two.
        chapter_page.check("#retainAux")
        compile_pdf(chapter_page,"pdf","basic",("RHMathFirstChapterMarker","RHMathSecondChapterMarker"),allow_review=True)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("已保留 3 个实际 AUX")
        chapter_page.select_option("#edit","chapters/second.tex")
        chapter_page.fill("#source",r"\chapter{Second}"+"\nRHMathSecondChapterMarkerEdited\n")
        chapter_page.select_option("#chapterTrial","chapters/second")
        chapter_page.click("#compile")
        expect(chapter_page.locator("#status")).to_contain_text("分章试编 PDF 已生成",timeout=930000)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("已匹配 3 个上次全文 AUX")
        with chapter_page.expect_download() as dl:
            chapter_page.click("#download")
        plain=subprocess.run(["pdftotext","-enc","UTF-8",str(dl.value.path()),"-"],check=True,capture_output=True,encoding="utf-8").stdout
        assert re.search(r"Chapter\s+2\b",plain),plain
        assert "RHMathSecondChapterMarkerEdited" in plain and "RHMathFirstChapterMarker" not in plain
        with chapter_page.expect_download() as dl:
            chapter_page.click("#exportZip")
        with zipfile.ZipFile(dl.value.path()) as z:
            assert not any(name.endswith(".aux") for name in z.namelist())
            assert z.read("main.tex")==original
        print("AUX baseline capture, edited chapter numbering and export isolation verified",flush=True)

        # Classic BibTeX and TOC: use real output files from the prior full build.
        bib_main=(r"\documentclass[openany]{book}"+"\n"+r"\begin{document}"+"\n"+r"\tableofcontents"+"\n"+r"\include{chapters/first}"+"\n"+r"\include{chapters/second}"+"\n"+r"\bibliographystyle{plain}"+"\n"+r"\bibliography{refs}"+"\n"+r"\end{document}"+"\n").encode("ascii")
        bib_entries={"main.tex":bib_main,"chapters/first.tex":b"\\chapter{First}\nFirstMarker \\cite{alpha}.\\label{ch:first}\n","chapters/second.tex":b"\\chapter{Second}\nSecondMarker \\cite{beta}. See chapter \\ref{ch:first}.\n","refs.bib":b"@book{alpha,author={Alpha, Alice},title={Alpha Book},year={2000},publisher={Test}}\n@book{beta,author={Beta, Bob},title={Beta Book},year={2001},publisher={Test}}\n"}
        bib_zip=io.BytesIO()
        with zipfile.ZipFile(bib_zip,"w",zipfile.ZIP_DEFLATED) as z:
            for name,data in bib_entries.items():
                z.writestr(name,data)
        chapter_page.locator("#zip").set_input_files({"name":"classic-bib.zip","mimeType":"application/zip","buffer":bib_zip.getvalue()})
        expect(chapter_page.locator("#status")).to_have_text("ZIP 工程已导入：4 个文件",timeout=20000)
        chapter_page.check("#bibtex")
        chapter_page.check("#retainAux")
        compile_pdf(chapter_page,"pdf","basic",("FirstMarker[1]","SecondMarker[2]","AlphaBook","BetaBook"),allow_review=True)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("已保留 5 个实际")
        chapter_page.click("#scanChapters")
        chapter_page.select_option("#edit","chapters/second.tex")
        chapter_page.fill("#source",bib_entries["chapters/second.tex"].decode("ascii").replace("SecondMarker","SecondMarkerEdited"))
        chapter_page.select_option("#chapterTrial","chapters/second")
        chapter_page.click("#compile")
        expect(chapter_page.locator("#status")).to_contain_text("分章试编 PDF 已生成",timeout=930000)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("不重新运行 BibTeX")
        expect(chapter_page.locator("#auxInfo")).to_contain_text("上次全文 TOC")
        expect(chapter_page.locator("#bibtex")).to_be_checked()
        with chapter_page.expect_download() as dl:
            chapter_page.click("#download")
        plain=subprocess.run(["pdftotext","-enc","UTF-8",str(dl.value.path()),"-"],check=True,capture_output=True,encoding="utf-8").stdout
        compact=re.sub(r"\s+","",plain)
        for token in ("Chapter2","SecondMarkerEdited[2]","Seechapter1","AlphaBook","BetaBook","Contents"):
            assert token in compact,token
        assert "FirstMarker" not in plain
        with chapter_page.expect_download() as dl:
            chapter_page.click("#exportZip")
        with zipfile.ZipFile(dl.value.path()) as z:
            assert set(z.namelist())==set(bib_entries)
            assert z.read("main.tex")==bib_main
        print("Classic BibTeX/TOC snapshot, reference numbering and export isolation verified",flush=True)
        # Same real project with explicit Biber and standard MakeIndex.
        biber_main=bib_main.replace(b"\\documentclass[openany]{book}\n",b"\\documentclass[openany]{book}\n\\usepackage{makeidx}\n\\usepackage[backend=biber,style=numeric,sorting=nyt]{biblatex}\n\\addbibresource{refs.bib}\n\\makeindex\n").replace(b"\\bibliographystyle{plain}\n\\bibliography{refs}\n",b"\\printbibliography\n\\printindex\n")
        biber_entries=dict(bib_entries)
        biber_entries["main.tex"]=biber_main
        biber_entries["chapters/first.tex"]+=b"\\index{AlphaTerm}\n"
        biber_entries["chapters/second.tex"]+=b"\\index{BetaTerm}\n"
        biber_zip=io.BytesIO()
        with zipfile.ZipFile(biber_zip,"w",zipfile.ZIP_DEFLATED) as z:
            for name,data in biber_entries.items():
                z.writestr(name,data)
        chapter_page.locator("#zip").set_input_files({"name":"biber-index.zip","mimeType":"application/zip","buffer":biber_zip.getvalue()})
        expect(chapter_page.locator("#status")).to_have_text("ZIP 工程已导入：4 个文件",timeout=20000)
        chapter_page.check("#biber")
        chapter_page.check("#index")
        chapter_page.check("#retainAux")
        compile_pdf(chapter_page,"pdf","extra",("FirstMarker[1]","SecondMarker[2]","AlphaBook","BetaBook","AlphaTerm","BetaTerm"),allow_review=True)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("已保留 6 个实际")
        chapter_page.click("#scanChapters")
        chapter_page.select_option("#edit","chapters/second.tex")
        chapter_page.fill("#source",biber_entries["chapters/second.tex"].decode("ascii").replace("SecondMarker","SecondMarkerEdited"))
        chapter_page.click("#analyzeChanges")
        expect(chapter_page.locator("#changeInfo")).to_contain_text("仅一个直接章节文件变化")
        expect(chapter_page.locator("#chapterTrial")).to_have_value("chapters/second")
        expect(chapter_page.locator("#download")).to_be_hidden()
        chapter_page.click("#compile")
        expect(chapter_page.locator("#status")).to_contain_text("分章试编 PDF 已生成",timeout=930000)
        expect(chapter_page.locator("#auxInfo")).to_contain_text("不重新运行 Biber")
        expect(chapter_page.locator("#auxInfo")).to_contain_text("不重新运行 MakeIndex")
        expect(chapter_page.locator("#biber")).to_be_checked()
        expect(chapter_page.locator("#index")).to_be_checked()
        with chapter_page.expect_download() as dl:
            chapter_page.click("#download")
        plain=subprocess.run(["pdftotext","-enc","UTF-8",str(dl.value.path()),"-"],check=True,capture_output=True,encoding="utf-8").stdout
        compact=re.sub(r"\s+","",plain)
        for token in ("Chapter2","SecondMarkerEdited[2]","Seechapter1","AlphaBook","BetaBook","AlphaTerm","BetaTerm"):
            assert token in compact,token
        assert "FirstMarker" not in plain
        assert not re.search(r"^\d+\.\s+(?:biber|makeindex)\s",chapter_page.locator("#passInfo").inner_text(),re.M)
        with chapter_page.expect_download() as dl:
            chapter_page.click("#exportZip")
        with zipfile.ZipFile(dl.value.path()) as z:
            assert set(z.namelist())==set(biber_entries)
            assert z.read("main.tex")==biber_main
        print("Biber and MakeIndex actual output snapshot, partial PDF and export isolation verified",flush=True)



    finally:
        chapter_context.close()

    # Warm mode: opt-in, real Worker reuse and a changed-source PDF (not a result-cache hit).
    warm_context=browser.new_context(accept_downloads=True,service_workers="block")
    bind_network(warm_context)
    warm_page=warm_context.new_page()
    warm_page.on("dialog",lambda dialog:dialog.accept())
    try:
        warm_page.goto(url,wait_until="domcontentloaded")
        expect(warm_page.locator("#status")).to_have_text("样例就绪",timeout=10000)
        warm_page.select_option("#engine","pdf")
        warm_page.select_option("#collection","basic")
        warm_page.check("#warmEngine")
        warm_page.fill("#source",r"\documentclass{article}\begin{document}RHMathWarmFirst\end{document}")
        compile_pdf(warm_page,"pdf","basic",("RHMathWarmFirst",))
        expect(warm_page.locator("#warmInfo")).to_contain_text("已保留一个空闲引擎")
        warm_page.fill("#source",r"\documentclass{article}\begin{document}RHMathWarmSecond\end{document}")
        # Count new worker events rather than trusting an initialization status string.
        def tex_workers():
            return [worker for worker in warm_page.workers if "/busytex_worker.js" in worker.url]
        worker_count=len(tex_workers())
        assert worker_count==1
        new_workers=[]
        warm_page.on("worker",lambda worker:new_workers.append(worker) if "/busytex_worker.js" in worker.url else None)
        compile_pdf(warm_page,"pdf","basic",("RHMathWarmSecond",))
        assert len(tex_workers())==worker_count and not new_workers
        expect(warm_page.locator("#warmInfo")).to_contain_text("已保留一个空闲引擎")
        warm_page.uncheck("#warmEngine")
        expect(warm_page.locator("#warmInfo")).to_have_text("热启动关闭。")
        warm_page.fill("#source",r"\documentclass{article}\begin{document}RHMathColdThird\end{document}")
        compile_pdf(warm_page,"pdf","basic",("RHMathColdThird",))
        assert new_workers,"Expected a fresh Worker after disabling warm mode"
        print("Real changed-source warm compile and explicit cold restart verified",flush=True)
        # Repeated inputs: one source line on three real PDF pages.
        repeat_zip=io.BytesIO()
        with zipfile.ZipFile(repeat_zip,"w",zipfile.ZIP_DEFLATED) as z:
            z.writestr("main.tex",r"\documentclass{article}\begin{document}\input{part}\newpage\input{part}\newpage\input{part}\end{document}")
            z.writestr("part.tex","Repeated chapter.\n\\par\nRHMathRepeatMarker.\n")
        warm_page.locator("#zip").set_input_files({"name":"repeated.zip","mimeType":"application/zip","buffer":repeat_zip.getvalue()})
        expect(warm_page.locator("#status")).to_have_text("ZIP 工程已导入：2 个文件",timeout=20000)
        compile_pdf(warm_page,"pdf","basic",("RHMathRepeatMarker",))
        expect(warm_page.locator("#syncCanvas canvas")).to_have_count(1,timeout=30000)
        warm_page.uncheck("#professionalToggle")
        warm_page.select_option("#edit","part.tex")
        expect(warm_page.locator("#edit")).to_have_value("part.tex")
        source=warm_page.locator("#source")
        expect(source).to_be_visible()
        expect(source).to_have_value("Repeated chapter.\n\\par\nRHMathRepeatMarker.\n")
        source.focus()
        source.evaluate("(el)=>{const p=el.value.indexOf('RHMathRepeatMarker');if(p<0)throw Error('Missing marker');el.setSelectionRange(p,p)}")
        assert source.evaluate("(el)=>el.value.slice(0,el.selectionStart).split('\\n').length")==3
        expect(warm_page.locator("#syncForward")).to_be_enabled(timeout=30000)
        seen=[]
        for ordinal in (1,2,3,1):
            try:
                warm_page.click("#syncForward")
                expect(warm_page.locator("#pointInfo")).to_contain_text("当前查询：part.tex:3 · 命中 "+str(ordinal)+"/3")
                expect(warm_page.locator("#syncInfo")).to_contain_text("已定位 part.tex:3（命中 "+str(ordinal)+"/3",timeout=30000)
                seen.append(int(re.search(r"第 (\d+) / 3 页",warm_page.locator("#syncInfo").inner_text()).group(1)))
            except Exception:
                print("Repeated SyncTeX diagnostics:",ordinal,source.evaluate("(el)=>({start:el.selectionStart,line:el.value.slice(0,el.selectionStart).split('\\n').length})"),warm_page.locator("#pointInfo").inner_text()[:500],warm_page.locator("#syncInfo").inner_text()[:500],flush=True)
                raise
        assert len(set(seen[:3]))==3 and seen[0]==seen[3],seen
        print("Real repeated source line PDF page cycle verified",flush=True)
    finally:
        warm_context.close()

    # Opt-in acceptance: a unique test-only .sty must exist ONLY on the remote service.
    # No fake responses or package bytes injected by Playwright.
    if os.environ.get("RHMATH_TEST_REMOTE") == "1":
        import hashlib
        import json
        canary="rhmath-remote-acceptance.sty"
        marker="RHMathRemotePackageMarker2026"
        expected=("\\NeedsTeXFormat{LaTeX2e}\n\\ProvidesPackage{rhmath-remote-acceptance}\n\\newcommand{\\RHMathRemoteMarker}{"+marker+"}\n\\endinput\n").encode("ascii")
        with urlopen(base+"/rhmath-texlive/0/rhmath-health.json",timeout=10) as response:
            health=json.load(response)
            assert health["release"]==2026 and health["protocol"]==1
            assert response.headers.get("X-RHMath-Engine-Routing")=="1"
        for engine in ("pdf","xe","lua"):
            with urlopen(Request(base+"/rhmath-texlive/"+engine+"/26/article.cls",method="HEAD"),timeout=10) as resource:
                assert resource.headers.get("fileid")=="article.cls" and int(resource.headers["Content-Length"])>0
            target=base+"/rhmath-texlive/"+engine+"/26/"+canary
            with urlopen(target,timeout=10) as response:
                assert response.headers.get("fileid")==canary
                assert response.read(len(expected)+1)==expected, "Canary resource does not match expected bytes"
            # A fresh context avoids local project or browser package cache contamination.
            remote_context=browser.new_context(accept_downloads=True,service_workers="block")
            remote_context.route("**/*",lambda route:route.continue_() if route.request.url.startswith(base+"/") else route.abort())
            remote_page=remote_context.new_page()
            remote_page.on("dialog",lambda dialog:dialog.accept())
            try:
                remote_page.goto(url,wait_until="domcontentloaded")
                expect(remote_page.locator("#status")).to_have_text("样例就绪",timeout=10000)
                remote_page.fill("#source",r"\documentclass{article}\usepackage{rhmath-remote-acceptance}\begin{document}\RHMathRemoteMarker\end{document}")
                remote_page.select_option("#engine",engine)
                remote_page.select_option("#collection","basic")
                remote_page.click("#compile")
                expect(remote_page.locator("#compile")).to_be_enabled(timeout=930000)
                expect(remote_page.locator("#download")).to_be_hidden()
                expect(remote_page.locator("#warningList")).to_contain_text(canary)
                remote_page.check("#remotePackages")
                expect(remote_page.locator("#remoteInfo")).to_contain_text("资源服务基础文件预检通过",timeout=15000)
                expect(remote_page.locator("#remotePackages")).to_be_checked()
                verified_remote_compile(remote_page,engine,"basic",(marker,),target,canary,expected)
                print(engine,"remote-only canary compiled; observed actual resource response and PDF marker",flush=True)
            finally:
                remote_context.close()
    browser.close()
    verify_network()
    if capacity_trial and args.mode=="full":
        print("PASS: complete local fixed-capacity workbench acceptance (not release approval)",flush=True)
