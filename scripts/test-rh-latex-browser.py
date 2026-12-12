import tempfile
"""Real-browser gate: requires the staged workbench and network access to the pinned TeX resources."""
import argparse, hashlib, os, pathlib, subprocess, threading, zipfile, io, json
parser=argparse.ArgumentParser(description='RHMath main-site real browser acceptance')
parser.add_argument('--modules-only', action='store_true', help='real browser isolated tool acceptance without TeX compilation')
parser.add_argument('--smoke', action='store_true', help='independent cold and engine-switch probes')
parser.add_argument('--handoff-only', action='store_true', help='only verify advanced ZIP transfer, no compiler execution')
parser.add_argument('--handoff-output', type=pathlib.Path, help='new absolute directory for actual combined-book browser downloads')
parser.add_argument('--handoff-input', type=pathlib.Path, help='actual independent workbench ZIPs for reverse acceptance')
args=parser.parse_args()
if args.handoff_input and (not args.handoff_only or not args.handoff_input.is_absolute() or args.handoff_output):
    parser.error('--handoff-input requires --handoff-only and an absolute directory, without --handoff-output')
if args.handoff_output and (not args.handoff_only or not args.handoff_output.is_absolute()):
    parser.error('--handoff-output requires --handoff-only and an absolute directory')
if args.handoff_only and (args.smoke or args.modules_only):
    parser.error('--handoff-only cannot be combined with another stage')
if args.handoff_output:
    args.handoff_output.mkdir(mode=0o700)
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from playwright.sync_api import sync_playwright, expect
ROOT = pathlib.Path(os.environ.get("RHMATH_LATEX_DIST", "dist-rh-latex")).resolve()
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        if self.path.split("?")[0] == "/latex.html":
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' https://packages.siglum.org; frame-src 'self' blob:; font-src 'self' data: blob:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        if self.path.split("?")[0].startswith("/toolbox/"):
            self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; worker-src 'self'; connect-src 'self'; font-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        if self.path.split('?')[0].startswith('/static/ocr/'):
            self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'")
        super().end_headers()
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/latex.html"
def compile_pdf(page,source,engine="auto",check_runtime_lock=False):
    page.locator("#source").fill(source)
    page.locator("#engine").select_option(engine)
    page.locator("#compile").click()
    try:
        if check_runtime_lock:
            expect(page.locator("#compile")).to_be_disabled(timeout=10000)
            expect(page.locator("#unifiedBusytex")).to_be_disabled(timeout=10000)
            expect(page.locator("#unifiedBusytex")).not_to_be_checked()
            expect(page.locator("#fontFailureBusytex")).to_have_count(0)
            print("PASS: runtime selection locked during real compilation",flush=True)
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        actual=page.locator("#status").inner_text()
        assert "PDF 已生成" in actual, actual
    except Exception:
        print("FAIL compile engine="+engine,flush=True)
        for field in ("status","engineProgress","projectNotes","compileAdvice","log","retryReport","engineTrace"):
            try:
                value=page.locator("#"+field).text_content(timeout=2000) or ""
                print("["+field+"] "+value[:6000]+("\n…\n"+value[-12000:] if len(value)>6000 else ""),flush=True)
            except Exception as exc:
                print("["+field+"] unavailable: "+str(exc)[:300],flush=True)
        raise
    with page.expect_download() as event:
        page.locator("#pdfDownload").click()
    data=pathlib.Path(event.value.path()).read_bytes()
    assert data.startswith(b"%PDF-") and data.rstrip().endswith(b"%%EOF"), "Invalid PDF bytes"
    print("PASS compile engine="+engine+" PDF bytes="+str(len(data)),flush=True)
    return event.value.path()
def check_text(path,marker):
    text=subprocess.check_output(["pdftotext",str(path),"-"],text=True)
    assert marker in text,text
def smoke_matrix(browser):
    # Each row starts with fresh browser storage. Switch rows share exactly one context.
    # Fixtures contain public original test text only; never upload or test user manuscripts.
    rows=[("shared-pdf-cold",False,("pdflatex",)),
          ("shared-xe-cold",False,("xelatex",)),
          ("isolated-pdf-cold",True,("pdflatex",)),
          ("isolated-xe-cold",True,("xelatex",)),
          ("shared-pdf-to-xe",False,("pdflatex","xelatex")),
          ("shared-xe-to-pdf",False,("xelatex","pdflatex"))]
    failures=[]
    for label,isolated,engines in rows:
        print("START "+label,flush=True)
        context=browser.new_context(accept_downloads=True,service_workers="block")
        page=context.new_page()
        page.on("pageerror",lambda error:print("Page error: "+str(error)[:1000],flush=True))
        try:
            page.goto(url,wait_until="domcontentloaded")
            expect(page.locator("#compile")).to_be_enabled(timeout=30000)
            if isolated:
                page.locator("#isolatedCompile").check()
            # An unused dependency exercises byte-exact project preservation without changing TeX semantics.
            attachment=b"\xef\xbb\xbfRHMath recovery fixture\r\nSecond line\r\n"
            page.locator("#extras").set_input_files({"name":"recovery-fixture.txt","mimeType":"text/plain","buffer":attachment})
            expect(page.locator("#files li").filter(has_text="recovery-fixture.txt")).to_have_count(1)
            for i,engine in enumerate(engines):
                marker="RHMathProbe"+str(i)+engine
                source=r"\documentclass{article}\begin{document}"+marker+r"\end{document}"
                try:
                    result=compile_pdf(page,source,engine,check_runtime_lock=True)
                except AssertionError:
                    # Preserve the original Xe failure as a release blocker, but
                    # exercise the next engine without manually resetting the
                    # runtime in this switch row. Other rows still test handoff.
                    if label=="shared-xe-to-pdf" and engine=="xelatex" and i==0 and "cannot read font names" in page.locator("#engineTrace").inner_text():
                        failures.append(label+"/xelatex")
                        print("FAIL "+label+"/xelatex: font initialization; probing next engine in unchanged context",flush=True)
                        expect(page.locator("#source")).to_have_value(source)
                        expect(page.locator("#engine")).to_have_value(engine)
                        expect(page.locator("#compile")).to_be_enabled()
                        expect(page.locator("#unifiedBusytex")).not_to_be_checked()
                        expect(page.locator("#pdfActions")).to_be_hidden()
                        continue
                    if engine=="xelatex" and "cannot read font names" in page.locator("#engineTrace").inner_text():
                        button=page.locator("#fontFailureHandoff")
                        expect(button).to_be_enabled()
                        # Export reads attachments asynchronously before presenting its
                        # confirmation. Wait for I/O to finish before registering
                        # the next handler, otherwise both once listeners may handle
                        # the same delayed dialog.
                        decisions=[]
                        unexpected_dialogs=[]
                        downloads=[]
                        def handle_export_dialog(dialog):
                            if dialog.type!="confirm" or "确认导出" not in dialog.message or len(decisions)>=2:
                                unexpected_dialogs.append((dialog.type,dialog.message))
                                dialog.dismiss()
                                return
                            accept=bool(decisions)
                            decisions.append(accept)
                            if accept:
                                dialog.accept()
                            else:
                                dialog.dismiss()
                        def record_export(download):
                            downloads.append(download)
                        page.on("dialog",handle_export_dialog)
                        page.on("download",record_export)
                        try:
                            button.click()
                            expect(button).to_be_enabled(timeout=15000)
                            assert decisions==[False], decisions
                            assert not unexpected_dialogs, unexpected_dialogs
                            assert not downloads, "Cancelled export produced a download"
                            expect(page.locator("#source")).to_have_value(source)
                            expect(page.locator("#engine")).to_have_value(engine)
                            expect(page.locator("#pdfActions")).to_be_hidden()
                            with page.expect_download(timeout=15000) as exported:
                                button.click()
                            expect(button).to_be_enabled(timeout=15000)
                            assert decisions==[False,True], decisions
                            assert not unexpected_dialogs, unexpected_dialogs
                            assert len(downloads)==1, len(downloads)
                        finally:
                            page.remove_listener("dialog",handle_export_dialog)
                            page.remove_listener("download",record_export)
                        with zipfile.ZipFile(exported.value.path()) as z:
                            assert z.read("main.tex").decode()==source
                            assert z.read("recovery-fixture.txt")==attachment
                            profiles=[name for name in z.namelist() if name.endswith(".json")]
                            assert len(profiles)==1
                            profile=json.loads(z.read(profiles[0]))
                            assert profile["engine"]=="xelatex"
                        expect(page.locator("#source")).to_have_value(source)
                        expect(page.locator("#engine")).to_have_value(engine)
                        recovery=page.locator("#fontFailureBusytex")
                        expect(recovery).to_be_enabled()
                        expect(page.locator("#unifiedBusytex")).not_to_be_checked()
                        # Exercise the real failure UI at a mobile viewport. Keep the
                        # detached element to verify its callback cannot act twice.
                        page.set_viewport_size({"width":390,"height":844})
                        page.locator("#autoCompile").check()
                        stale=recovery.element_handle()
                        recovery.click()
                        expect(page.locator("#unifiedBusytex")).to_be_checked()
                        expect(page.locator("#autoCompile")).not_to_be_checked()
                        expect(page.locator("#source")).to_have_value(source)
                        expect(page.locator("#engine")).to_have_value(engine)
                        expect(page.locator("#pdfActions")).to_be_hidden()
                        expect(page.locator("#status")).to_contain_text("尚未编译")
                        expect(page.locator("#compile")).to_be_enabled()
                        expect(recovery).to_have_count(0)
                        expect(button).to_have_count(0)
                        page.locator("#unifiedBusytex").uncheck()
                        stale.evaluate("(button)=>button.click()")
                        expect(page.locator("#unifiedBusytex")).not_to_be_checked()
                        expect(page.locator("#source")).to_have_value(source)
                        expect(page.locator("#engine")).to_have_value(engine)
                        expect(page.locator("#files li").filter(has_text="recovery-fixture.txt")).to_have_count(1)
                        page.locator("#exportZip").evaluate("(button)=>{for(let p=button.parentElement;p;p=p.parentElement){if(p.tagName===\u0027DETAILS\u0027)p.open=true}}")
                        with page.expect_download(timeout=15000) as preserved:
                            page.locator("#exportZip").click()
                        with zipfile.ZipFile(preserved.value.path()) as z:
                            assert z.read("recovery-fixture.txt")==attachment
                        print("PASS: manual BusyTeX recovery preserves source and engine; disables auto compile and rejects detached action",flush=True)
                        page.locator("#source").fill(source+"\n% edited after failed compile")
                        expect(button).to_have_count(0)
                        print("PASS: native font failure local advanced ZIP handoff; original compiler failure retained",flush=True)
                    raise
                check_text(result,marker)
                if label=="shared-xe-to-pdf" and engine=="pdflatex" and label+"/xelatex" in failures:
                    expect(page.locator("#unifiedBusytex")).not_to_be_checked()
                    expect(page.locator("#files li").filter(has_text="recovery-fixture.txt")).to_have_count(1)
                    print("PASS diagnostic: pdfLaTeX recovered after Xe failure in unchanged context; Xe release blocker retained",flush=True)
            if label+"/xelatex" not in failures:
                print("PASS "+label,flush=True)
        except Exception as exc:
            failures.append(label)
            print("FAIL "+label+": "+str(exc)[:1500],flush=True)
        finally:
            context.close()
    assert not failures, "Failed real compiler probes: "+", ".join(failures)
def module_probe(page):
    # Actual embedded tool readiness and computation, without starting TeX.
    for root in ('rhEvidence','rhMeasurement'):
        expect(page.locator('#'+root)).to_have_attribute('data-rhmath-mount','ready',timeout=15000)
    page.locator("#rhMeasurement-value").fill("2")
    page.locator("#rhMeasurement-convert").click()
    expect(page.locator("#rhMeasurement-conversion")).to_have_text("2000000 Pa")
    page.locator("#rhMeasurement-compute").click()
    expect(page.locator("#rhMeasurement-export")).to_be_enabled()
    measurement=json.loads(page.locator("#rhMeasurement-output").inner_text())
    assert measurement["value"]==9 and measurement["unit"]=="J",measurement
    page.locator("#rhEvidence-question").fill("UnifiedReviewMarker")
    page.locator("#rhEvidence-criteria").fill("纳入明确公开研究；排除重复记录")
    page.locator("#rhEvidence-create").click()
    expect(page.locator("#rhEvidence-protocol")).to_contain_text("UnifiedReviewMarker")
    with page.expect_download() as review_download:
        page.locator("#rhEvidence-save").click()
    review_record=json.loads(pathlib.Path(review_download.value.path()).read_text(encoding="utf-8"))
    assert review_record["question"]=="UnifiedReviewMarker",review_record
    print("PASS same-page mobile measurement and evidence project",flush=True)

def advanced_profile_handoff_probe(browser):
    # No engine or third-party resource requests are necessary for this path.
    context=browser.new_context(accept_downloads=True,service_workers="block")
    page=context.new_page()
    page.on("dialog",lambda d:d.accept())
    external=[]
    origin=url.rsplit("/",1)[0]
    def route(request_route):
        if request_route.request.url.startswith(origin+"/"):
            request_route.continue_()
        else:
            external.append(request_route.request.url)
            request_route.abort()
    context.route("**/*",route)
    try:
        page.goto(url,wait_until="domcontentloaded")
        expect(page.locator("#compile")).to_be_enabled(timeout=30000)
        source=r"\documentclass{article}\begin{document}\input{chapters/proof}\end{document}"
        child=b"RHMathProfileHandoffMarker"
        for engine,biber,index in (("lualatex",False,False),("xelatex",True,False),("pdflatex",False,True)):
            profile={"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":engine,"template":"paper","advanced":{"collection":"extra","biber":biber,"bibtex":False,"index":index,"scope":"project"}}
            bundle=io.BytesIO()
            with zipfile.ZipFile(bundle,"w",zipfile.ZIP_DEFLATED) as z:
                z.writestr("main.tex",source)
                z.writestr("chapters/proof.tex",child)
                z.writestr("rhmath-project.json",json.dumps(profile))
            page.locator("#importZip").set_input_files({"name":"advanced.zip","mimeType":"application/zip","buffer":bundle.getvalue()})
            expect(page.locator("#applyZip")).to_be_enabled(timeout=20000)
            page.locator("#restoreProfile").check()
            page.locator("#applyZip").click()
            expect(page.locator("#source")).to_have_value(source)
            page.locator("#compile").click()
            button=page.locator("#profileFailureHandoff")
            expect(button).to_be_enabled()
            expect(page.locator("#pdfActions")).to_be_hidden()
            expect(page.locator("#engineProgress")).to_have_text("")
            with page.expect_download(timeout=15000) as exported:
                button.click()
            with zipfile.ZipFile(exported.value.path()) as z:
                assert z.read("main.tex").decode()==source
                assert z.read("chapters/proof.tex")==child
                assert json.loads(z.read("rhmath-project.json"))==profile
            page.locator("#source").fill(source+"\n% changed")
            expect(button).to_have_count(0)
        # Same real publication fixture as the independent remote-book matrix.
        root=pathlib.Path("cloudflare-rh/public/latex/examples/combined")
        originals={name:(root/name).read_bytes() for name in ("main.tex","sections/proof.tex","references.bib")}
        for engine in ("xelatex","lualatex"):
            profile={"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":engine,"template":"book","advanced":{"collection":"extra","biber":True,"bibtex":False,"index":True,"scope":"project"}}
            bundle=io.BytesIO()
            with zipfile.ZipFile(bundle,"w",zipfile.ZIP_DEFLATED) as z:
                for name,content in originals.items():
                    z.writestr(name,content)
                z.writestr("rhmath-project.json",json.dumps(profile))
            if args.handoff_input:
                returned=args.handoff_input/(engine+".zip")
                assert returned.is_file() and 0<returned.stat().st_size<=2*1024*1024
                raw=returned.read_bytes()
                with zipfile.ZipFile(io.BytesIO(raw)) as z:
                    assert len(z.namelist())==4 and set(z.namelist())==set(originals)|{"rhmath-project.json"}
                    assert json.loads(z.read("rhmath-project.json"))==profile
                    assert all(z.read(name)==content for name,content in originals.items())
                print("PASS: exact independent browser ZIP received",engine,hashlib.sha256(raw).hexdigest(),flush=True)
            else:
                raw=bundle.getvalue()
            page.locator("#importZip").set_input_files({"name":"combined.zip","mimeType":"application/zip","buffer":raw})
            expect(page.locator("#applyZip")).to_be_enabled(timeout=20000)
            page.locator("#restoreProfile").check()
            page.locator("#applyZip").click()
            expect(page.locator("#source")).to_have_value(originals["main.tex"].decode())
            page.locator("#compile").click()
            expect(page.locator("#profileFailureHandoff")).to_be_enabled()
            with page.expect_download(timeout=15000) as exported:
                page.locator("#profileFailureHandoff").click()
            with zipfile.ZipFile(exported.value.path()) as z:
                assert set(z.namelist())==set(originals)|{"rhmath-project.json"}
                assert json.loads(z.read("rhmath-project.json"))==profile
                assert all(z.read(name)==content for name,content in originals.items())
            expect(page.locator("#pdfActions")).to_be_hidden()
            if args.handoff_input:
                print("PASS: independent ZIP restored and re-exported byte-exact from main site",engine,flush=True)
            if args.handoff_output:
                target=args.handoff_output/(engine+".zip")
                exported.value.save_as(str(target))
                assert target.read_bytes()==pathlib.Path(exported.value.path()).read_bytes()
                print("PASS: actual main-site browser export",engine,hashlib.sha256(target.read_bytes()).hexdigest(),flush=True)
        assert not external,external
        print("PASS: unsupported-profile and combined Chinese book local ZIP roundtrips; no engine requests",flush=True)
    finally:
        context.close()

try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        if args.handoff_only:
            advanced_profile_handoff_probe(browser)
            browser.close()
            raise SystemExit(0)
        if args.smoke:
            smoke_matrix(browser)
            browser.close()
            raise SystemExit(0)
        page=browser.new_page(accept_downloads=True,viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
        page.on("dialog",lambda d:d.accept())
        page.goto(url,wait_until="domcontentloaded")
        expect(page.locator("#compile")).to_be_enabled(timeout=30000)
        expect(page.locator("#saveStatus")).to_contain_text("本机工程已保存",timeout=30000)
        module_probe(page)
        if args.modules_only:
            advanced_profile_handoff_probe(browser)
            # Also check the original lightweight independent pages.
            for kind in ('review','measurement'):
                standalone=browser.new_page(accept_downloads=True,viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
                standalone.goto(url.replace('/latex.html','/research-'+kind+'.html'),wait_until="domcontentloaded")
                expect(standalone.locator('body')).to_have_attribute('data-rhmath-mount','ready')
                if kind=='measurement':
                    standalone.locator('#value').fill('2')
                    standalone.locator('#convert').click()
                    expect(standalone.locator('#conversion')).to_have_text('2000000 Pa')
                    standalone.locator('#compute').click()
                    assert json.loads(standalone.locator('#output').inner_text())['value']==9
                else:
                    standalone.locator('#question').fill('StandaloneReviewMarker')
                    standalone.locator('#criteria').fill('纳入公开研究')
                    standalone.locator('#create').click()
                    expect(standalone.locator('#protocol')).to_contain_text('StandaloneReviewMarker')
                standalone.close()
            # Missing review core on the unified page must not stop real measurement.
            broken=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
            broken.route('**/research-review-core.js',lambda route:route.abort())
            broken.goto(url,wait_until="domcontentloaded")
            expect(broken.locator('#rhEvidence')).to_have_attribute('data-rhmath-mount','error')
            expect(broken.locator('#rhEvidence-notice')).to_contain_text('本模块资源不完整')
            expect(broken.locator('#rhEvidence-question')).to_be_disabled()
            expect(broken.locator('#rhMeasurement')).to_have_attribute('data-rhmath-mount','ready')
            broken.locator('#rhMeasurement-compute').click()
            assert json.loads(broken.locator('#rhMeasurement-output').inner_text())['value']==9
            expect(broken.locator('#compile')).to_be_enabled()
            print("PASS real browser independent pages and missing-review isolation",flush=True)
            toolbox=browser.new_page(accept_downloads=True,viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
            errors=[];toolbox.on("pageerror",lambda error:errors.append(str(error)))
            toolbox.goto(url.replace('/latex.html','/toolbox/index.html'),wait_until="domcontentloaded")
            try:
                expect(toolbox.locator('#count')).to_have_text('171 项本地工具 + 18 项私有服务工具')
            except AssertionError as e:
                raise AssertionError(f'工具箱初始化失败，页面错误：{errors}') from e
            toolbox.locator('#category').select_option('private')
            expect(toolbox.locator('#count')).to_have_text('0 项本地工具 + 18 项私有服务工具')
            toolbox.get_by_role('button',name='图片文字识别（PaddleOCR 私有服务）',exact=True).click()
            requests=[]
            toolbox.on('request',lambda req:requests.append(req.url) if '/rhmath-private-native/professional' in req.url else None)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('请选择')
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':b'\x89PNG\r\n\x1a\n'})
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('令牌')
            toolbox.locator('#fields input[type=password]').fill('a'*32)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('HTTPS')
            expect(toolbox.locator('#fields input[type=password]')).to_have_value('')
            assert not requests,requests
            toolbox.get_by_role('button',name='PDF 密码加密（AES-256 私有服务）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':b'%PDF-fixture'})
            for i,v in enumerate(['a'*32,'Owner-secret-123','User-secret-456']):toolbox.locator('#fields input[type=password]').nth(i).fill(v)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('HTTPS')
            for i in range(3):expect(toolbox.locator('#fields input[type=password]').nth(i)).to_have_value('')
            assert not requests,requests
            toolbox.get_by_role('button',name='Word 转 PDF（LibreOffice 原生渲染，私有服务）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.docx','mimeType':'application/octet-stream','buffer':b'PK\x03\x04'})
            toolbox.locator('#fields input[type=password]').fill('a'*32)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('HTTPS')
            expect(toolbox.locator('#fields input[type=password]')).to_have_value('')
            assert not requests,requests
            toolbox.get_by_role('button',name='PDF 数字签名验签（完整性与覆盖范围）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':b'%PDF-fixture'})
            toolbox.locator('#fields input[type=password]').fill('a'*32)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('HTTPS')
            expect(toolbox.locator('#fields input[type=password]')).to_have_value('')
            assert not requests,requests
            toolbox.locator('#category').select_option('')
            toolbox.locator('#query').fill('简体繁体转换')
            toolbox.get_by_role('button',name='简体繁体转换（OpenCC 地区词汇）',exact=True).click()
            toolbox.locator('#fields textarea').fill('汉语与软件')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#result')).to_have_text('漢語與軟件',timeout=30000)
            toolbox.locator('#fields textarea').fill('漢語與軟件')
            toolbox.locator('#fields input').nth(0).fill('t')
            toolbox.locator('#fields input').nth(1).fill('cn')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#result')).to_have_text('汉语与软件',timeout=30000)
            toolbox.locator('#query').fill('文字转拼音')
            toolbox.get_by_role('button',name='文字转拼音（多音字词典）',exact=True).click()
            toolbox.locator('#fields textarea').fill('重庆银行')
            toolbox.locator('#fields input').fill('none')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#result')).to_have_text('chong qing yin hang',timeout=30000)
            # Speech is device-dependent; assert the missing-local-voice rejection with a controlled browser API.
            toolbox.evaluate("""()=>{Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{lang:'zh-CN',localService:false}],cancel:()=>{}}})}""")
            toolbox.locator('#query').fill('文本转语音')
            toolbox.get_by_role('button',name='文本转语音（设备本地朗读，不导出音频）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('禁止回退云端')
            print('PASS native language conversion and nonlocal speech rejection',flush=True)
            toolbox.locator('#query').fill('汉字读音查询')
            toolbox.get_by_role('button',name='汉字读音查询（多音字与语境拼音）',exact=True).click()
            toolbox.locator('#fields input').nth(1).fill('num')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机文字转换',timeout=30000)
            readings=json.loads(toolbox.locator('#result').inner_text())['entries']
            assert [r['contextual'] for r in readings]==['chong2','qing4','yin2','hang2'],readings
            assert {'chong2','zhong4'}<=set(readings[0]['readings']),readings
            assert {'hang2','xing2'}<=set(readings[3]['readings']),readings
            toolbox.locator('#query').fill('合同 PDF 验签')
            toolbox.get_by_role('button',name='合同 PDF 验签（完整性及指纹核对）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':b'%PDF-fixture'})
            toolbox.locator('#fields input[type=password]').fill('a'*32)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('HTTPS')
            expect(toolbox.locator('#fields input[type=password]')).to_have_value('')
            assert not requests,requests
            print('PASS actual pinyin dictionary contextual/polyphonic readings and contract HTTPS guard',flush=True)
            # Real WASM OCR with an independently drawn English fixture. No remote requests.
            ocr_image=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=900;c.height=180;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,900,180);x.fillStyle='black';x.font='bold 60px sans-serif';x.fillText('RHMATH 12345',30,110);const b=await new Promise(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b.arrayBuffer()))}"""))
            ocr_network=[]
            toolbox.on('request',lambda r:ocr_network.append((r.method,r.url)))
            toolbox.locator('#query').fill('图片 OCR')
            toolbox.get_by_role('button',name='图片 OCR（本机中英文）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'text.png','mimeType':'image/png','buffer':ocr_image})
            toolbox.locator('#fields input').nth(1).fill('eng')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#run')).to_be_enabled(timeout=185000)
            assert '本机 OCR 转录' in toolbox.locator('#status').inner_text(),toolbox.locator('#status').inner_text()
            assert '12345' in toolbox.locator('#result').inner_text(),toolbox.locator('#result').inner_text()
            assert all(m=='GET' and u.startswith('http://127.0.0.1:') for m,u in ocr_network),ocr_network
            print('PASS real local Tesseract WASM OCR and no remote upload',flush=True)
            table_fixture=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=800;c.height=320;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,800,320);x.fillStyle='black';x.font='bold 70px sans-serif';x.fillText('123',70,110);x.fillText('456',470,110);x.fillText('789',70,270);x.fillText('246',470,270);const b=await new Promise(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b.arrayBuffer()))}"""))
            toolbox.locator('#query').fill('图片转 Excel')
            toolbox.get_by_role('button',name='图片转 Excel（手动网格 OCR，须核对）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'table.png','mimeType':'image/png','buffer':table_fixture})
            toolbox.locator('#fields input').nth(1).fill('eng')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#run')).to_be_enabled(timeout=185000)
            assert '本机表格 OCR' in toolbox.locator('#status').inner_text(),toolbox.locator('#status').inner_text()
            rows=json.loads(toolbox.locator('#result').inner_text())['rows']
            assert rows==[['123','456'],['789','246']],rows
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            with zipfile.ZipFile(saved.value.path()) as z:
                xml=z.read('xl/worksheets/sheet1.xml').decode()
                assert all(s in xml for s in ['123','456','789','246']) and '<f>' not in xml
            print('PASS real grid OCR to native XLSX with four verified cell positions',flush=True)
            for title,source,field,expected in [
                ('发票字段提取','发票号码: 00123456','number','00123456'),
                ('运单字段提取','Tracking number: ABC123456','tracking','ABC123456'),
                ('名片字段提取','Email: test@example.invalid','email','test@example.invalid'),
                ('营业执照字段提取','企业名称: 示例公司','organization','示例公司'),
                ('集装箱编号提取','Container no: ABCU1234567','container','ABCU1234567'),
                ('身份证字段提取（号码隐藏）','身份证号: 000000000000001234','documentNumber','****1234'),
                ('银行卡字段提取（号码隐藏）','卡号: 0000000000005678','cardNumber','****5678'),
                ('护照字段提取（号码隐藏）','Passport number: SAMPLE1234','documentNumber','****1234'),
                ('港澳台证件字段提取（号码隐藏）','证件号码: SAMPLE5678','documentNumber','****5678'),
                ('车辆证件字段提取（号牌隐藏）','车牌号: 示例A12345','plate','****45'),
                ('银行回单字段提取','交易金额: 123.45','amount','123.45'),
                ('完税证明字段提取','实缴税额: 20.00','amount','20.00'),
                ('医疗票据金额提取','个人支付: 10.50','selfPaid','10.50'),
                ('网约车行程单字段提取','行程日期: 2024-02-29','date','2024-02-29')]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title+'（本机 OCR / 文本，须核对）',exact=True).click()
                toolbox.locator('#fields textarea').fill(source)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机字段候选')
                report=json.loads(toolbox.locator('#result').inner_text())
                assert report['reviewRequired'] is True
                assert '000000000000001234' not in json.dumps(report) and '0000000000005678' not in json.dumps(report)
                assert any(f['field']==field and f['value']==expected and f['status']=='candidate' for f in report['fields']),report
            # Real OCR path on a synthetic, non-personal label.
            document_fixture=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=1200;c.height=200;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,1200,200);x.fillStyle='black';x.font='bold 64px sans-serif';x.fillText('Invoice no: 12345678',30,120);const b=await new Promise(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b.arrayBuffer()))}"""))
            toolbox.locator('#query').fill('发票字段提取')
            toolbox.get_by_role('button',name='发票字段提取（本机 OCR / 文本，须核对）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'invoice-fixture.png','mimeType':'image/png','buffer':document_fixture})
            toolbox.locator('#fields input').nth(1).fill('eng')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#run')).to_be_enabled(timeout=185000)
            assert '本机字段候选' in toolbox.locator('#status').inner_text(),toolbox.locator('#status').inner_text()
            report=json.loads(toolbox.locator('#result').inner_text())
            assert report['fields'][0]['value']=='12345678',report
            print('PASS fourteen document text templates and real synthetic invoice OCR candidate',flush=True)
            toolbox.locator('#query').fill('YAML 转 JSON')
            toolbox.get_by_role('button',name='YAML 转 JSON（安全子集）',exact=True).click()
            toolbox.locator('#fields textarea').fill('name: RHMath\nitems:\n  - 1\n  - 2')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机安全子集转换',timeout=10000)
            assert json.loads(toolbox.locator('#result').inner_text())=={'name':'RHMath','items':[1,2]}
            toolbox.locator('#fields textarea').fill('a: &ref [1,2]\nb: *ref')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('不接受锚点')
            toolbox.locator('#query').fill('JSON 转 YAML')
            toolbox.get_by_role('button',name='JSON 转 YAML（安全子集）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机安全子集转换',timeout=10000)
            converted=toolbox.locator('#result').inner_text()
            toolbox.locator('#query').fill('YAML 转 JSON')
            toolbox.get_by_role('button',name='YAML 转 JSON（安全子集）',exact=True).click()
            toolbox.locator('#fields textarea').fill(converted)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机安全子集转换',timeout=10000)
            assert json.loads(toolbox.locator('#result').inner_text())=={'name':'RHMath','items':[1,2]}
            print('PASS actual YAML parser roundtrip and anchor rejection',flush=True)
            toolbox.locator('#query').fill('文件头与SHA-256')
            toolbox.get_by_role('button',name='文件头与SHA-256检查（非杀毒）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'abc.txt','mimeType':'text/plain','buffer':b'abc'})
            toolbox.locator('#run').click()
            digest='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
            expect(toolbox.locator('#status')).to_have_text('完成（未提供预期摘要，非安全认证）')
            report=json.loads(toolbox.locator('#result').inner_text())
            assert report['sha256']==digest and report['size']==3 and report['expectedSha256'] is None and report['checksumStatus']=='not-provided',report
            expected=toolbox.locator('#fields input[type=text]')
            expected.fill(digest.upper())
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_have_text('SHA-256 匹配（非来源或安全认证）')
            report=json.loads(toolbox.locator('#result').inner_text())
            assert report['sha256']==digest and report['expectedSha256']==digest and report['checksumStatus']=='matched',report
            expected.fill('0'*64)
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_have_text('SHA-256 不匹配：请勿将此文件视为预期原件')
            report=json.loads(toolbox.locator('#result').inner_text())
            assert report['sha256']==digest and report['expectedSha256']=='0'*64 and report['checksumStatus']=='mismatch',report
            apk=io.BytesIO()
            with zipfile.ZipFile(apk,'w',compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr('AndroidManifest.xml',b'fixture')
                z.writestr('classes.dex',b'dex fixture')
            toolbox.locator('#query').fill('APK安装包结构检查')
            toolbox.get_by_role('button',name='APK安装包结构检查（不验证签名）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.apk','mimeType':'application/vnd.android.package-archive','buffer':apk.getvalue()})
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_have_text('完成（未提供预期摘要，非安全认证）')
            report=json.loads(toolbox.locator('#result').inner_text())
            assert report['entries']==2 and report['dexEntries']==1 and not report['apkSigningBlockEnvelopePresent']
            assert report['expectedSha256'] is None and report['checksumStatus']=='not-provided',report
            print('PASS file SHA-256 and APK structure inspection',flush=True)
            toolbox.locator('#query').fill('食物热量计算')
            toolbox.get_by_role('button',name='食物热量计算（自填营养标签）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机计算')
            assert json.loads(toolbox.locator('#result').inner_text())['totalKcal']==294
            toolbox.locator('#query').fill('手持弹幕')
            toolbox.get_by_role('button',name='手持弹幕 LED（本机滚动显示）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#files canvas')).to_have_count(1)
            expect(toolbox.locator('#status')).to_contain_text('本机弹幕')
            for title,value,field,expected in [('中国历史朝代查询（精选纪年）','1100','matches',3),('国家首都查询（精选44国）','JP','matches',1),('亲戚称谓查询（常见明确路径）','父亲,哥哥','titles',1),('常见成语查询（精选词库）','亡羊补牢','matches',1),('成语接龙（同字，精选词库）','一心一意','matches',1),('歇后语查询（精选词库）','竹篮','matches',1)]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input').fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('完成')
                out=json.loads(toolbox.locator('#result').inner_text())
                assert len(out[field])==expected,out
            print('PASS six selected educational lookup interfaces',flush=True)
            for title,value,check in [('汉字偏旁查询（精选40字）','江海明诗',lambda r:len(json.loads(r)['items'])==4),('火星文趣味转换（有限替换）','我们爱学习',lambda r:r=='莪捫噯學習'),('古诗文取名灵感（精选10组）','论语',lambda r:len(json.loads(r)['matches'])==3)]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields textarea' if '火星' in title else '#fields input').fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('完成')
                assert check(toolbox.locator('#result').inner_text())
            print('PASS three selected text and classical reference interfaces',flush=True)
            for title,values,key,count in [('词语注解（精选20个学习术语）',['all'],'matches',20),('中文取名灵感（自填姓氏）',['欧阳','5'],'names',5),('垃圾分类学习查询（精选12例）',['纸箱'],'matches',1)]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                for i,value in enumerate(values):toolbox.locator('#fields input').nth(i).fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('完成')
                assert len(json.loads(toolbox.locator('#result').inner_text())[key])==count
            print('PASS selected glossary, surname naming and waste learning interfaces',flush=True)
            for title,value,key,expected in [('固定电话区号查询（320条历史参考）','+8621','code','021'),('车牌省级前缀查询（31省级）','粤B','province','广东省')]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input').fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('完成')
                assert json.loads(toolbox.locator('#result').inner_text())['matches'][0][key]==expected
            toolbox.locator('#query').fill('高校名单查询')
            toolbox.get_by_role('button',name='高校名单查询（官方TSV导入）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('完成')
            assert json.loads(toolbox.locator('#result').inner_text())['matches'][0]['code']=='0000000001'
            print('PASS area and plate lookup, local school TSV import interface',flush=True)
            toolbox.locator('#query').fill('食物热量表')
            toolbox.get_by_role('button',name='食物热量表（461项USDA参考）',exact=True).click()
            toolbox.locator('#fields input').nth(1).fill('150')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('完成')
            nutrition=json.loads(toolbox.locator('#result').inner_text())
            banana=next(r for r in nutrition['matches'] if r['slug']=='banana')
            assert nutrition['recordCount']==461 and banana['per100g']['energyKcal']==89 and banana['forWeight']['energyKcal']==133.5
            toolbox.locator('#fields input').nth(0).fill('all')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('完成')
            assert json.loads(toolbox.locator('#result').inner_text())['matchCount']==461
            print('PASS real bundled food dataset search and weighted kcal conversion',flush=True)
            toolbox.locator('#query').fill('中国邮编查询')
            toolbox.get_by_role('button',name='中国邮编查询（2352条地区参考）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('完成')
            postal=json.loads(toolbox.locator('#result').inner_text())
            assert postal['recordCount']==2352 and postal['matches'][0]['place']=='Beijing'
            toolbox.locator('#query').fill('IP归属地查询')
            toolbox.get_by_role('button',name='IP归属地查询（IPv4/IPv6，国家或地区）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机国家或地区级参考',timeout=65000)
            geo=json.loads(toolbox.locator('#result').inner_text())
            assert geo['countryCode']=='AU' and geo['databaseRanges']>100000,geo
            assert toolbox.get_by_role('link',name='IP Geolocation by DB-IP').get_attribute('href')=='https://db-ip.com'
            toolbox.locator('#fields input').fill('2001:4860:4860::8888')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机国家或地区级参考',timeout=65000)
            geo6=json.loads(toolbox.locator('#result').inner_text())
            assert geo6['family']==6 and geo6['status']=='matched' and geo6['databaseRanges']>10000,geo6
            assert geo6['conflictingRanges']>0 and geo6['firstConflict']['rows'] and not geo6['ambiguousCodes'],geo6
            print('PASS actual bundled IPv4/IPv6 DB-IP range lookup and regional postal dataset',flush=True)
            toolbox.locator('#query').fill('元素周期表')
            toolbox.get_by_role('button',name='元素周期表（118元素查询与下载）',exact=True).click()
            expect(toolbox.locator('#files canvas')).to_have_count(0)
            toolbox.locator('#fields input').fill('Fe')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机教育工具')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').filter(has_text='rhmath-elements.csv').click()
            csv=pathlib.Path(saved.value.path()).read_text(encoding='utf-8-sig')
            assert '26,Fe,铁,4,8' in csv and len(csv.splitlines())==2,csv
            toolbox.locator('#query').fill('便捷思维导图')
            toolbox.get_by_role('button',name='便捷思维导图（缩进大纲转 PNG）',exact=True).click()
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机教育工具')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            assert pathlib.Path(saved.value.path()).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
            toolbox.locator('#query').fill('字帖生成')
            toolbox.get_by_role('button',name='字帖生成（田字格/米字格 A4 PDF）',exact=True).click()
            toolbox.locator('#fields textarea').fill('天地玄黄宇宙洪荒日月盈昃')
            toolbox.locator('#fields input').nth(0).fill('mi')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机教育工具')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            raw=pathlib.Path(saved.value.path()).read_bytes()
            assert raw.startswith(b'%PDF-') and raw.rstrip().endswith(b'%%EOF')
            count=toolbox.evaluate("""async data=>{const p=await import('/static/pdf/pdf.mjs');p.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';const d=p.getDocument({data:new Uint8Array(data),isEvalSupported:false,useWasm:false});try{return (await d.promise).numPages}finally{await d.destroy()}}""",list(raw))
            assert count==2,count
            print('PASS element CSV lookup, mind-map PNG and two-page A4 handwriting PDF',flush=True)
            toolbox.locator('#query').fill('进制')
            toolbox.get_by_role('button',name='任意进制整数转换',exact=True).click()
            toolbox.locator('#run').click();expect(toolbox.locator('#result')).to_have_text('11111111')
            toolbox.locator('#query').fill('JSON')
            toolbox.get_by_role('button',name='JSON 格式化与校验',exact=True).click()
            toolbox.locator('#fields textarea').fill('{"fixture":1}')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机计算')
            assert json.loads(toolbox.locator('#result').inner_text())=={"fixture":1}
            with toolbox.expect_download() as downloaded:
                toolbox.locator('#download').click()
            assert json.loads(pathlib.Path(downloaded.value.path()).read_text())=={"fixture":1}
            import struct,zlib
            def chunk(kind,data):
                return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
            png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',6,6,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+b'\xff\0\0'*6)*6))+chunk(b'IEND',b'')
            for name in ('图片灰度化','九宫格切图','图片格式转换','图片质量压缩','图片尺寸调整','图片像素化','图片旋转','图片翻转','图片裁剪'):
                toolbox.locator('#query').fill(name)
                toolbox.get_by_role('button',name=name,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
                if name=='图片尺寸调整':
                    toolbox.locator('#fields input').nth(1).fill('4');toolbox.locator('#fields input').nth(2).fill('5')
                if name=='图片裁剪':
                    toolbox.locator('#fields input').nth(3).fill('2');toolbox.locator('#fields input').nth(4).fill('3')
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理',timeout=15000)
                expect(toolbox.locator('#files a')).to_have_count(9 if name=='九宫格切图' else 1)
                with toolbox.expect_download() as downloaded:
                    toolbox.locator('#files a').first.click()
                result=pathlib.Path(downloaded.value.path()).read_bytes()
                if name=='图片质量压缩':assert result.startswith(b'\xff\xd8')
                else:
                    assert result.startswith(b'\x89PNG\r\n\x1a\n')
                    w,h=struct.unpack('>II',result[16:24])
                    assert (w,h)==((2,2) if name=='九宫格切图' else (4,5) if name=='图片尺寸调整' else (2,3) if name=='图片裁剪' else (6,6)),(name,w,h)
            assert not errors,errors
            def image_download(title,values):
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
                for i,value in enumerate(values,1):toolbox.locator('#fields input').nth(i).fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理',timeout=20000)
                with toolbox.expect_download() as saved:toolbox.locator('#files a').first.click()
                return pathlib.Path(saved.value.path()).read_bytes()
            bmp=image_download('图片格式转换',['bmp'])
            assert bmp[:2]==b'BM' and struct.unpack_from('<ii',bmp,18)==(6,6)
            assert struct.unpack_from('<I',bmp,2)[0]==len(bmp) and bmp[54:57]==b'\x00\x00\xff'
            ascii_rows=image_download('图片转字符画',['8']).decode().splitlines()
            assert ascii_rows==['########']*4,ascii_rows
            compressed=image_download('图片目标体积压缩',['jpeg','1'])
            assert compressed.startswith(b'\xff\xd8') and len(compressed)<=1024
            for title,values,dims in [
                ('证件照尺寸裁剪（无自动抠图）',['32','40','#FFFFFF'],(32,40)),
                ('图片亮度对比度饱和度',['0','0','-100'],(6,6)),
                ('文档图片黑白扫描（阈值）',['128'],(6,6)),
                ('表情包文字制作',['Hi','8','#FFFFFF'],(6,21)),
                ('图片文字水印',['Hi','8','#FFFFFF','40'],(6,6))]:
                raw=image_download(title,values)
                assert raw.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack('>II',raw[16:24])==dims,title
                pixel=toolbox.evaluate("""async raw=>{const i=await createImageBitmap(new Blob([new Uint8Array(raw)],{type:'image/png'}));const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);i.close();return Array.from(x.getImageData(0,0,1,1).data)}""",list(raw))
                if title=='图片亮度对比度饱和度':assert pixel==[54,54,54,255],pixel
                if title=='文档图片黑白扫描（阈值）':assert pixel==[0,0,0,255],pixel
            toolbox.locator('#query').fill('图片目标体积压缩')
            toolbox.get_by_role('button',name='图片目标体积压缩',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
            toolbox.locator('#fields input').nth(2).fill('0')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('整数范围')
            expect(toolbox.locator('#files a')).to_have_count(0)
            toolbox.locator('#query').fill('文档图片黑白扫描')
            toolbox.get_by_role('button',name='文档图片黑白扫描（阈值）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
            toolbox.locator('#fields input').nth(1).fill('')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('请输入整数')
            expect(toolbox.locator('#files a')).to_have_count(0)
            assert not errors,errors
            print("PASS real browser toolbox image downloads, BMP pixels, ASCII, target size and seven additional image tools",flush=True)
            # Independent white/red/white-island fixture; actual exported PNG pixels.
            advanced=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=c.height=20;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,20,20);x.fillStyle='#f00';x.fillRect(4,4,12,12);x.fillStyle='#fff';x.fillRect(8,8,4,4);const b=await new Promise(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b.arrayBuffer()))}"""))
            for title,params in [('纯色背景去除（边缘连通，非AI）',['#FFFFFF','0']),('油画滤镜（局部色阶）',['1','16']),('图片中值去噪（非AI修复）',['1']),('文档图片四点透视矫正',['0,0;19,0;19,19;0,19','20','20'])]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':advanced})
                for i,v in enumerate(params,1):toolbox.locator('#fields input').nth(i).fill(v)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                result=pathlib.Path(saved.value.path()).read_bytes()
                pixels=toolbox.evaluate("""async bytes=>{const im=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const p=(a,b)=>Array.from(x.getImageData(a,b,1,1).data);const r={w:im.width,h:im.height,edge:p(0,0),red:p(5,5),center:p(9,9)};im.close();return r}""",list(result))
                assert (pixels['w'],pixels['h'])==(20,20),pixels
                assert pixels['red'][0]>240 and pixels['red'][1]<20,pixels
                if '背景' in title:assert pixels['edge'][3]==0 and pixels['center']==[255,255,255,255],pixels
            toolbox.locator('#query').fill('多图拼接')
            toolbox.get_by_role('button',name='多图拼接（横向/纵向）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files([{'name':'a.png','mimeType':'image/png','buffer':advanced},{'name':'b.png','mimeType':'image/png','buffer':advanced}])
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            result=pathlib.Path(saved.value.path()).read_bytes()
            assert result.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack('>II',result[16:24])==(48,20)
            print('PASS advanced local image exports, background connectivity, filters, perspective and stitching',flush=True)
            for title,params in [('取样前景分割（非AI，连通颜色）',['5','5','0','0','0']),('小选区插值修复（非AI）',['8','8','4','4','80']),('彩色摩尔纹抑制（色度平滑）',['2','100'])]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':advanced})
                for i,v in enumerate(params,1):toolbox.locator('#fields input').nth(i).fill(v)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                result=pathlib.Path(saved.value.path()).read_bytes()
                colors=toolbox.evaluate("""async bytes=>{const im=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const p=(a,b)=>Array.from(x.getImageData(a,b,1,1).data);const r={edge:p(0,0),red:p(5,5),center:p(9,9),w:im.width,h:im.height};im.close();return r}""",list(result))
                assert (colors['w'],colors['h'])==(20,20),colors
                if '分割' in title:assert colors['edge'][3]==0 and colors['center'][3]==0 and colors['red']==[255,0,0,255],colors
                if '修复' in title:assert colors['center']==[255,0,0,255] and colors['edge']==[255,255,255,255],colors
                if '摩尔纹' in title:assert colors['edge']==[255,255,255,255] and colors['center'][3]==255,colors
            print('PASS sampled foreground, local defect repair and chroma smoothing PNG exports',flush=True)
            mask_fixture=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=c.height=20;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,20,20);x.fillStyle='#fff';x.fillRect(4,4,12,12);return Array.from(new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer()))}"""))
            for title,params in [('灰度遮罩抠图（提供遮罩，非AI）',['normal']),('图片锐化（传统边缘增强）',['50','10']),('卡通描边滤镜（非AI）',['6','40']),('头像挂饰（圆形/方形边框）',['64','4','#336699','circle'])]:
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                payload={'name':'a-source.png','mimeType':'image/png','buffer':advanced}
                if '遮罩' in title:
                    payload=[payload,{'name':'b-mask.png','mimeType':'image/png','buffer':mask_fixture}]
                toolbox.locator('#fields input[type=file]').set_input_files(payload)
                for i,v in enumerate(params,1):toolbox.locator('#fields input').nth(i).fill(v)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                result=pathlib.Path(saved.value.path()).read_bytes()
                colors=toolbox.evaluate("""async bytes=>{const im=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const p=(a,b)=>Array.from(x.getImageData(a,b,1,1).data);const r={corner:p(0,0),inside:p(5,5),center:p(Math.floor(im.width/2),Math.floor(im.height/2)),top:p(Math.floor(im.width/2),2),w:im.width,h:im.height};im.close();return r}""",list(result))
                if '遮罩' in title:assert colors['corner'][3]==0 and colors['inside']==[255,0,0,255],colors
                elif '挂饰' in title:assert (colors['w'],colors['h'])==(64,64) and colors['corner'][3]==0 and colors['top']==[51,102,153,255],colors
                else:assert (colors['w'],colors['h'])==(20,20) and colors['corner'][3]==255,colors
            print('PASS actual mask transparency, sharpen/comic and avatar border PNG exports',flush=True)
            toolbox.locator('#query').fill('文字隐写（加密文字）')
            toolbox.get_by_role('button',name='文字隐写（加密文字）',exact=True).click()
            toolbox.locator('#fields textarea').nth(1).fill('若水 fixture')
            toolbox.locator('#fields input[type=password]').fill('fixture-password-123')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机加密隐写')
            hidden=toolbox.locator('#result').text_content()
            toolbox.locator('#query').fill('文字隐写提取')
            toolbox.get_by_role('button',name='文字隐写提取（若水格式）',exact=True).click()
            toolbox.locator('#fields textarea').fill(hidden)
            toolbox.locator('#fields input[type=password]').fill('fixture-password-123')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机加密隐写')
            assert toolbox.locator('#result').text_content()=='若水 fixture'
            fixture=bytes(toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='#aabbcc';x.fillRect(0,0,64,64);return Array.from(new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer()))}"""))
            toolbox.locator('#query').fill('图片隐写（加密文本或小文件）')
            toolbox.get_by_role('button',name='图片隐写（加密文本或小文件）',exact=True).click()
            toolbox.locator('#fields input[type=file]').nth(0).set_input_files({'name':'carrier.png','mimeType':'image/png','buffer':fixture})
            toolbox.locator('#fields textarea').fill('若水 PNG')
            toolbox.locator('#fields input[type=password]').fill('fixture-password-123')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机加密隐写')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            hidden_png=pathlib.Path(saved.value.path()).read_bytes()
            toolbox.locator('#query').fill('图片隐写提取')
            toolbox.get_by_role('button',name='图片隐写提取（若水PNG）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'hidden.png','mimeType':'image/png','buffer':hidden_png})
            toolbox.locator('#fields input[type=password]').fill('fixture-password-123')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机加密隐写')
            assert toolbox.locator('#result').text_content()=='若水 PNG'
            print('PASS authenticated text and actual PNG hide/reveal roundtrips',flush=True)
            toolbox.locator('#query').fill('二维码生成')
            toolbox.get_by_role('button',name='二维码生成（短文本）',exact=True).click()
            toolbox.locator('#fields textarea').fill('AAAAA')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            qr=pathlib.Path(saved.value.path()).read_bytes()
            assert qr.startswith(b'\x89PNG') and struct.unpack('>II',qr[16:24])==(232,232)
            hash_value=toolbox.evaluate("""async raw=>{const im=await createImageBitmap(new Blob([new Uint8Array(raw)]));const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);let h=2166136261;for(let y=0;y<21;y++)for(let z=0;z<21;z++)h=Math.imul(h^(x.getImageData((z+4)*8+4,(y+4)*8+4,1,1).data[0]<128?1:0),16777619)>>>0;im.close();return h}""",list(qr))
            assert hash_value==1303389595
            for title in ('二维码美化（高对比配色）','二维码名片（短 vCard）'):
                toolbox.locator('#query').fill(title);toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
                expect(toolbox.locator('#files a')).to_have_count(1)
            toolbox.locator('#query').fill('二维码扫描');toolbox.get_by_role('button',name='二维码扫描（浏览器接口）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'qr.png','mimeType':'image/png','buffer':qr})
            supported=toolbox.evaluate("async()=>typeof BarcodeDetector!=='undefined'&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code')")
            toolbox.locator('#run').click()
            if supported:
                expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                assert json.loads(pathlib.Path(saved.value.path()).read_text())==['AAAAA']
            else:expect(toolbox.locator('#status')).to_contain_text('没有二维码识别接口')
            blue=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',6,6,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+b'\0\0\xff'*6)*6))+chunk(b'IEND',b'')
            toolbox.locator('#query').fill('GIF 合成');toolbox.get_by_role('button',name='GIF 合成（多图）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files([{'name':'red.png','mimeType':'image/png','buffer':png},{'name':'blue.png','mimeType':'image/png','buffer':blue}])
            toolbox.locator('#fields input').nth(1).fill('20');toolbox.locator('#fields input').nth(2).fill('20')
            toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机图像处理')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            gif=pathlib.Path(saved.value.path()).read_bytes()
            assert gif[:6]==b'GIF89a' and struct.unpack('<HH',gif[6:10])==(20,20) and gif[-1]==59
            toolbox.locator('#query').fill('GIF 分解');toolbox.get_by_role('button',name='GIF 分解（逐帧 PNG）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'animated.gif','mimeType':'image/gif','buffer':gif})
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本机图像处理',timeout=20000)
            expect(toolbox.locator('#files a')).to_have_count(3)
            for i,expected in enumerate(([255,0,0,255],[0,0,255,255])):
                with toolbox.expect_download() as saved:toolbox.locator('#files a').nth(i).click()
                raw=pathlib.Path(saved.value.path()).read_bytes()
                pixel=toolbox.evaluate("""async raw=>{const im=await createImageBitmap(new Blob([new Uint8Array(raw)]));const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);im.close();return Array.from(x.getImageData(0,0,1,1).data)}""",list(raw))
                assert pixel==expected,pixel
            with toolbox.expect_download() as saved:toolbox.locator('#files a').nth(2).click()
            assert [x['durationMs'] for x in json.loads(pathlib.Path(saved.value.path()).read_text())]==[200,200]
            assert not errors,errors
            print("PASS QR reference pixels and actual GIF frame roundtrip",flush=True)
            # Record a synthetic canvas stream through the actual MediaRecorder, not real user screen.
            # This validates encoding/stop/track lifecycle without requiring interactive screen permission.
            media=toolbox.evaluate("""async()=>{const c=document.createElement('canvas');c.width=96;c.height=64;const ctx=c.getContext('2d');let i=0;const paint=()=>{ctx.fillStyle=i++%2?'#ff0000':'#0000ff';ctx.fillRect(0,0,96,64)};paint();const stream=c.captureStream(10),track=stream.getVideoTracks()[0];const timer=setInterval(paint,100);try{const {captureScreen}=await import('/toolbox/toolbox-video.js');const r=await captureScreen(['2','10'],{capture:async()=>stream});return {name:r.name,type:r.blob.type,bytes:Array.from(new Uint8Array(await r.blob.arrayBuffer())),ended:track.readyState==='ended'}}finally{clearInterval(timer);track.stop()}}""")
            assert media['ended'] and len(media['bytes'])>100 and media['name'].endswith('.webm'),media['name']
            # MediaRecorder WebM sometimes omits duration metadata; create a seekable fixture via actual ffmpeg.
            with tempfile.TemporaryDirectory() as td:
                video_path=pathlib.Path(td)/'fixture.webm'
                subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=red:s=96x64:r=10:d=1','-f','lavfi','-i','color=c=blue:s=96x64:r=10:d=1','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libvpx','-y',str(video_path)],check=True,timeout=30)
                toolbox.locator('#query').fill('视频转 GIF')
                toolbox.get_by_role('button',name='视频转 GIF（片段采样）',exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files(str(video_path))
                for idx,val in enumerate(['0','2','2','96'],1):toolbox.locator('#fields input').nth(idx).fill(val)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('完成（本机媒体处理）',timeout=60000)
                with toolbox.expect_download() as download:toolbox.locator('#files a').click()
                out=pathlib.Path(download.value.path()).read_bytes()
                assert out[:6]==b'GIF89a'
                frames=toolbox.evaluate("""async bytes=>{const d=new ImageDecoder({data:new Uint8Array(bytes),type:'image/gif'});try{await d.tracks.ready;const colors=[];for(let i=0;i<d.tracks.selectedTrack.frameCount;i++){const {image}=await d.decode({frameIndex:i});const c=document.createElement('canvas');c.width=image.displayWidth;c.height=image.displayHeight;const x=c.getContext('2d');x.drawImage(image,0,0);colors.push(Array.from(x.getImageData(20,20,1,1).data));image.close()}return colors}finally{d.close()}}""",list(out))
                assert len(frames)==4 and frames[0][0]>200 and frames[-1][2]>200,frames
            print("PASS real MediaRecorder encoding and seekable video to GIF frame colors",flush=True)
            toolbox.locator('#query').fill('多张图片转 PDF')
            toolbox.get_by_role('button',name='多张图片转 PDF（按选择顺序）').click()
            toolbox.locator('#fields input[type=file]').set_input_files([{'name':'one.png','mimeType':'image/png','buffer':png},{'name':'two.png','mimeType':'image/png','buffer':png}])
            toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=20000)
            with toolbox.expect_download() as saved:
                toolbox.locator('#files a').click()
            pdf=pathlib.Path(saved.value.path()).read_bytes()
            assert pdf.startswith(b'%PDF-1.4') and pdf.rstrip().endswith(b'%%EOF')
            for query,title in [('PDF 逐页转 PNG','PDF 逐页转 PNG'),('PDF 转纯图 PDF','PDF 转纯图 PDF（有损栅格化）'),('PDF 文本提取','PDF 文本提取（不含 OCR）'),('PDF 元数据','PDF 元数据与页数读取')]:
                toolbox.locator('#query').fill(query);toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':pdf})
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=30000)
                expect(toolbox.locator('#files a')).to_have_count(2 if title=='PDF 逐页转 PNG' else 1)
                with toolbox.expect_download() as saved:
                    toolbox.locator('#files a').first.click()
                result=pathlib.Path(saved.value.path()).read_bytes()
                if title=='PDF 逐页转 PNG':assert result.startswith(b'\x89PNG\r\n\x1a\n')
                elif title.startswith('PDF 转纯图'):assert result.startswith(b'%PDF-1.4')
                elif title.startswith('PDF 元数据'):assert json.loads(result)['pages']==2
                else:assert '第 2 页' in result.decode()
            assert not errors,errors
            print("PASS five actual PDF toolbox operations and two-page roundtrip",flush=True)
            for title in ('PDF 转长图 PNG','PDF 转 HTML（图像保版式与提取文本）','PDF 提取嵌入图像（解码PNG）'):
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':pdf})
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=30000)
                expect(toolbox.locator('#files a')).to_have_count(2 if '提取嵌入' in title else 1)
                with toolbox.expect_download() as saved:toolbox.locator('#files a').first.click()
                result=pathlib.Path(saved.value.path()).read_bytes()
                if 'HTML' in title:assert result.count(b'data:image/png;base64,')==2 and b'Content-Security-Policy' in result
                else:
                    assert result.startswith(b'\x89PNG\r\n\x1a\n')
                    w,h=struct.unpack('>II',result[16:24])
                    assert (w,h)==((9,18) if '长图' in title else (6,6)),(title,w,h)
            print("PASS PDF long PNG, offline HTML and decoded embedded images",flush=True)
            # Build a vector/text fixture, not a raster-only PDF. Inspect every edit's actual output.
            vector=bytes(toolbox.evaluate("""async()=>{
                const {PDFDocument,StandardFonts}=await import('/toolbox/pdf-lib.mjs');
                const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
                doc.setTitle('Original');
                for(const [word,size] of [['FIRSTVECTOR',[200,300]],['SECONDVECTOR',[220,320]]]){
                    const p=doc.addPage(size);p.drawText(word,{x:30,y:100,size:14,font});
                }
                return Array.from(await doc.save());
            }"""))
            toolbox.locator('#query').fill('本地 PDF 文件搜索')
            toolbox.get_by_role('button',name='本地 PDF 文件搜索（最多5份，非互联网）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files([{'name':'one.pdf','mimeType':'application/pdf','buffer':vector},{'name':'two.pdf','mimeType':'application/pdf','buffer':vector}])
            toolbox.locator('#fields input').nth(1).fill('secondvector')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('本地 PDF 文字搜索',timeout=30000)
            search=json.loads(toolbox.locator('#result').inner_text())
            assert search['pagesSearched']==4 and search['totalHits']==2
            assert all(f['matches'][0]['page']==2 for f in search['files']),search
            print('PASS local PDF multi-file text search with verified page hits',flush=True)
            def edit_pdf(title,fields=None,multiple=False):
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                upload={'name':'vector.pdf','mimeType':'application/pdf','buffer':vector}
                toolbox.locator('#fields input[type=file]').set_input_files([upload,{**upload,'name':'second.pdf'}] if multiple else upload)
                if fields:
                    for i,value in enumerate(fields,1):toolbox.locator('#fields input').nth(i).fill(value)
                toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=30000)
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                path=pathlib.Path(saved.value.path());raw=path.read_bytes()
                assert raw.startswith(b'%PDF-') and raw.rstrip().endswith(b'%%EOF')
                info=toolbox.evaluate("""async raw=>{
                    const {PDFDocument}=await import('/toolbox/pdf-lib.mjs'),doc=await PDFDocument.load(new Uint8Array(raw));
                    return {pages:doc.getPages().map(p=>({size:p.getSize(),crop:p.getCropBox(),rotation:p.getRotation().angle})),title:doc.getTitle(),author:doc.getAuthor()};
                }""",list(raw))
                import subprocess
                extracted=subprocess.run(['pdftotext',str(path),'-'],capture_output=True,text=True,check=True).stdout
                return info,extracted
            info,words=edit_pdf('PDF 合并（保留页面对象）',multiple=True)
            assert len(info['pages'])==4 and words.count('FIRSTVECTOR')==2 and words.count('SECONDVECTOR')==2,(info,words)
            info,words=edit_pdf('PDF 拆分 / 提取指定页',['2'])
            assert len(info['pages'])==1 and 'SECONDVECTOR' in words and 'FIRSTVECTOR' not in words
            info,words=edit_pdf('PDF 页面管理（重排、删除、重复）',['2,1,2'])
            assert len(info['pages'])==3 and words.index('SECONDVECTOR')<words.index('FIRSTVECTOR') and words.count('SECONDVECTOR')==2
            info,words=edit_pdf('PDF 页面旋转',['1','90'])
            assert info['pages'][0]['rotation']==90 and info['pages'][1]['rotation']==0 and 'SECONDVECTOR' in words
            info,words=edit_pdf('PDF 页面裁剪（点 pt）',['1','10','10','10','10'])
            assert info['pages'][0]['crop']['width']==180 and info['pages'][0]['crop']['height']==280
            info,words=edit_pdf('PDF 页面尺寸调整（拉伸至指定尺寸）',['1','400','600'])
            assert info['pages'][0]['size']=={'width':400,'height':600} and 'FIRSTVECTOR' in words
            info,words=edit_pdf('PDF 加页码',['1,2','12','17'])
            assert 'FIRSTVECTOR' in words and '17' in words and '18' in words
            info,words=edit_pdf('PDF 添加文字水印',['1,2','测试水印','60','0.25'])
            assert len(info['pages'])==2 and 'FIRSTVECTOR' in words and 'SECONDVECTOR' in words
            info,words=edit_pdf('修改 PDF 元数据',['Updated','RHMath','Test','one,two','Fixture'])
            assert info['title']=='Updated' and info['author']=='RHMath' and 'FIRSTVECTOR' in words
            assert not errors,errors
            info,words=edit_pdf('PDF 跨文件插页',['1','2'],multiple=True)
            assert len(info['pages'])==3 and words.count('SECONDVECTOR')==2 and words.index('FIRSTVECTOR')<words.index('SECONDVECTOR')
            info,words=edit_pdf('PDF 签名外观（非数字签名）',['1','本人测试','60','8','30'])
            assert len(info['pages'])==2 and 'FIRSTVECTOR' in words and 'SECONDVECTOR' in words
            # Verify that only the selected page has a visible image object.
            toolbox.locator('#query').fill('PDF 签名外观');toolbox.get_by_role('button',name='PDF 签名外观（非数字签名）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'vector.pdf','mimeType':'application/pdf','buffer':vector})
            toolbox.locator('#fields input').nth(1).fill('1')
            toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机PDF处理')
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            signed=pathlib.Path(saved.value.path()).read_bytes()
            image_counts=toolbox.evaluate("""async raw=>{const pdf=await import('/static/pdf/pdf.mjs');pdf.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';const t=pdf.getDocument({data:new Uint8Array(raw),isEvalSupported:false,useWasm:false});try{const d=await t.promise,counts=[];for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i),o=await p.getOperatorList();counts.push(o.fnArray.filter(v=>v===pdf.OPS.paintImageXObject||v===pdf.OPS.paintInlineImageXObject).length)}return counts}finally{await t.destroy()}}""",list(signed))
            assert image_counts==[1,0],image_counts
            # Generate a real high-resolution embedded image PDF; recompression must be smaller.
            large=bytes(toolbox.evaluate("""async()=>{const {PDFDocument}=await import('/toolbox/pdf-lib.mjs');const d=await PDFDocument.create(),c=document.createElement('canvas');c.width=c.height=400;const x=c.getContext('2d'),a=x.createImageData(400,400);let s=1234567;for(let i=0;i<a.data.length;i+=4){for(let j=0;j<3;j++){s=(Math.imul(s,1664525)+1013904223)>>>0;a.data[i+j]=s>>>24}a.data[i+3]=255}x.putImageData(a,0,0);const blob=await new Promise(r=>c.toBlob(r,'image/png'));const img=await d.embedPng(await blob.arrayBuffer());for(let i=0;i<2;i++)d.addPage([200,200]).drawImage(img,{x:0,y:0,width:200,height:200});return Array.from(await d.save())}"""))
            toolbox.locator('#query').fill('PDF 瘦身');toolbox.get_by_role('button',name='PDF 瘦身（有损纯图，全部页面）',exact=True).click()
            toolbox.locator('#fields input[type=file]').set_input_files({'name':'large.pdf','mimeType':'application/pdf','buffer':large})
            toolbox.locator('#fields input').nth(1).fill('72');toolbox.locator('#fields input').nth(3).fill('0.3')
            toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=30000)
            with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
            compressed=pathlib.Path(saved.value.path()).read_bytes()
            assert len(compressed)<len(large)
            count=toolbox.evaluate("""async raw=>{const {PDFDocument}=await import('/toolbox/pdf-lib.mjs');const d=await PDFDocument.load(new Uint8Array(raw));return d.getPages().map(p=>p.getSize())}""",list(compressed))
            assert count==[{'width':200,'height':200}]*2,count
            assert not errors,errors
            import zipfile,xml.etree.ElementTree as ET
            for title,extension,part in [
                ('PDF 转 Word（可编辑文本重排）','docx','word/document.xml'),
                ('PDF 转 Excel（逐行文本，非表格识别）','xlsx','xl/worksheets/sheet1.xml'),
                ('PDF 转 PPT（可编辑文本重排）','pptx','ppt/slides/slide1.xml')]:
                toolbox.locator('#query').fill(title);toolbox.get_by_role('button',name=title,exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'vector.pdf','mimeType':'application/pdf','buffer':vector})
                toolbox.locator('#fields input').nth(1).fill('2,1')
                toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机PDF处理',timeout=30000)
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                assert saved.value.suggested_filename.endswith('.'+extension)
                with zipfile.ZipFile(saved.value.path()) as z:
                    assert z.testzip() is None
                    xml=z.read(part).decode()
                    ET.fromstring(xml)
                    assert 'SECONDVECTOR' in xml
                    if extension=='pptx':assert 'FIRSTVECTOR' in z.read('ppt/slides/slide2.xml').decode()
                    else:assert xml.index('SECONDVECTOR')<xml.index('FIRSTVECTOR')
            assert not errors,errors
            # Reverse text-report conversion from real OOXML files, with independent ZIP/XML checks above.
            for kind,title in [('docx','Word'),('xlsx','Excel'),('pptx','PPT')]:
                source=bytes(toolbox.evaluate("""async kind=>{const {pdfOffice}=await import('/toolbox/office.mjs');return Array.from(new Uint8Array(await pdfOffice(kind,[{page:1,lines:['中文测试','FIRSTVECTOR']},{page:2,lines:['SECONDVECTOR']}]).blob.arrayBuffer()))}""",kind))
                groups=toolbox.evaluate("""async ([kind,raw])=>{const {officeText}=await import('/toolbox/office.mjs');return officeText(new Uint8Array(raw),kind)}""",[kind,list(source)])
                flat=' '.join(line for group in groups for line in group['lines'])
                assert '中文测试' in flat and flat.index('FIRSTVECTOR')<flat.index('SECONDVECTOR'),(kind,flat)
                toolbox.locator('#query').fill(title+' 转 PDF')
                toolbox.get_by_role('button',name=title+' 转 PDF（内容重排，非原版式）',exact=True).click()
                toolbox.locator('#fields input[type=file]').set_input_files({'name':'source.'+kind,'mimeType':'application/octet-stream','buffer':source})
                toolbox.locator('#run').click();expect(toolbox.locator('#status')).to_contain_text('本机文档内容重排',timeout=30000)
                with toolbox.expect_download() as saved:toolbox.locator('#files a').click()
                converted=pathlib.Path(saved.value.path()).read_bytes()
                assert converted.startswith(b'%PDF-') and converted.rstrip().endswith(b'%%EOF')
                rendered=toolbox.evaluate("""async raw=>{const p=await import('/static/pdf/pdf.mjs');p.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';const t=p.getDocument({data:new Uint8Array(raw),isEvalSupported:false,useWasm:false});try{const d=await t.promise,page=await d.getPage(1),v=page.getViewport({scale:1}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);const x=c.getContext('2d');await page.render({canvas:c,canvasContext:x,viewport:v}).promise;const a=x.getImageData(0,0,c.width,c.height).data;let ink=0;for(let i=0;i<a.length;i+=4)if(a[i]<160&&a[i+1]<160&&a[i+2]<160)ink++;return {pages:d.numPages,ink}}finally{await t.destroy()}}""",list(converted))
                assert rendered['pages']>=1 and rendered['ink']>100,(kind,rendered)
            assert not errors,errors
            print("PASS Office text extraction and raster PDF report download",flush=True)
            def local_tool(title,values=None):
                toolbox.locator('#query').fill(title)
                toolbox.get_by_role('button',name=title,exact=True).click()
                if values:
                    for i,value in enumerate(values):toolbox.locator('#fields input,#fields textarea').nth(i).fill(value)
                toolbox.locator('#run').click()
                expect(toolbox.locator('#status')).to_contain_text('本机计算',timeout=15000)
                return toolbox.locator('#result').inner_text()
            assert local_tool('科学计算器（弧度）',['2^3^2'])=='512'
            assert local_tool('MD5 摘要（非加密）',['abc'])=='900150983cd24fb0d6963f7d28e17f72'
            diff=json.loads(local_tool('文本完整行级差异',['a\nb','a\nc\nb']))
            assert [x['type'] for x in diff]==['equal','insert','equal']
            cipher=local_tool('AES-256-GCM 文本加密',['浏览器实际加密','fixture-passphrase-123'])
            assert local_tool('AES-256-GCM 文本解密',[cipher,'fixture-passphrase-123'])=='浏览器实际加密'
            matches=json.loads(local_tool('正则表达式校验（独立线程）',[r'\d+','g','A12 B34']))
            assert [(x['index'],x['text']) for x in matches]==[(1,'12'),(5,'34')]
            toolbox.locator('#fields textarea').nth(0).fill('(a+)+$')
            toolbox.locator('#fields textarea').nth(1).fill('a'*10000+'!')
            toolbox.locator('#run').click()
            expect(toolbox.locator('#status')).to_contain_text('正则匹配超时',timeout=10000)
            assert local_tool('科学计算器（弧度）',['6*7'])=='42'
            assert not errors,errors
            print("PASS developer browser calculator, MD5, AES roundtrip, diff, regex and timeout isolation",flush=True)
            toolbox.locator('#query').fill('Markdown 编辑器')
            toolbox.get_by_role('button',name='Markdown 编辑器与 HTML 导出',exact=True).click()
            toolbox.locator('#fields textarea').fill('# Fixture\n\n**Bold** ~~Strike~~\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n![external](https://example.org/test.png)\n\n[x](javascript:alert(1))')
            expect(toolbox.locator('#markdownPreview h1')).to_have_text('Fixture')
            expect(toolbox.locator('#markdownPreview strong')).to_have_text('Bold')
            expect(toolbox.locator('#markdownPreview del')).to_have_text('Strike')
            expect(toolbox.locator('#markdownPreview td')).to_have_count(2)
            assert toolbox.locator('#markdownPreview script,#markdownPreview img,#markdownPreview a').count()==0
            with toolbox.expect_download() as saved:toolbox.locator('#download').click()
            exported=pathlib.Path(saved.value.path()).read_text()
            assert '<strong>Bold</strong>' in exported and '&lt;script&gt;' in exported and '<script>' not in exported
            assert not errors,errors
            print("PASS Markdown GFM live preview, HTML export and inert untrusted content",flush=True)
            toolbox.close()
            browser.close()
            raise SystemExit(0)
        page.locator("#liveHighlight").check()
        page.locator("#source").fill("\\documentclass{article}\n% 中文测试\n")
        expect(page.locator("#sourceMirror .lx-command").first).to_be_visible()
        expect(page.locator("#sourceLines")).to_have_text("1\n2\n3\u200b")
        page.locator("#source").dispatch_event("compositionstart")
        expect(page.locator("#sourceMirror")).to_be_hidden()
        page.locator("#source").dispatch_event("compositionend")
        expect(page.locator("#sourceMirror .lx-command").first).to_be_visible()
        page.locator("#source").fill("x"*48001)
        expect(page.locator("#sourceMirror")).to_be_hidden()
        page.locator("#liveHighlight").uncheck()
        # Whole-project undo/redo: typing groups into one bounded history entry.
        page.locator("#source").fill("HistoryBaseMarker")
        page.wait_for_timeout(1000)
        page.locator("#source").fill("HistoryChangedMarker")
        expect(page.locator("#historyUndo")).to_be_enabled(timeout=10000)
        page.locator("#historyUndo").click()
        expect(page.locator("#source")).to_have_value("HistoryBaseMarker")
        expect(page.locator("#historyRedo")).to_be_enabled()
        page.locator("#historyRedo").click()
        expect(page.locator("#source")).to_have_value("HistoryChangedMarker")
        tex=r"\documentclass{article}\begin{document}RHMathSmoke\newpage SecondPage\end{document}"
        result=compile_pdf(page,tex,"pdflatex")
        check_text(result,"RHMathSmoke")
        page.locator("#compile").click()
        expect(page.locator("#status")).to_contain_text("复用本次会话完全相同",timeout=10000)
        page.locator("#forceCompile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("PDF 已生成")
        assert "复用本次会话" not in page.locator("#status").inner_text()
        expect(page.locator("#pageInfo")).to_have_text("1 / 2",timeout=30000)
        expect(page.locator("#pdfCanvas canvas")).to_have_count(1,timeout=30000)
        page.locator("#pageNext").click()
        expect(page.locator("#pageInfo")).to_have_text("2 / 2")
        expect(page.locator("#pdfCanvas canvas[aria-label='PDF 第 2 页']")).to_have_count(1,timeout=30000)
        result=compile_pdf(page,r"\documentclass{article}\begin{document}XeMathSmoke\end{document}","xelatex")
        check_text(result,"XeMathSmoke")
        sync_source="\\documentclass{article}\n\\begin{document}\nSyncMainMarker\n\\newpage\nSyncSecondMarker\n\\end{document}"
        result=compile_pdf(page,sync_source,"xelatex")
        expect(page.locator("#syncDownload")).to_be_enabled(timeout=30000)
        with page.expect_download() as event:
            page.locator("#syncDownload").click()
        assert b"SyncTeX Version:1" in pathlib.Path(event.value.path()).read_bytes()
        expect(page.locator("#syncMain")).to_be_enabled()
        page.locator("#source").evaluate("(el)=>{let n=el.value.indexOf('SyncSecondMarker');el.focus();el.setSelectionRange(n,n)}")
        page.locator("#syncMain").click()
        expect(page.locator("#pageInfo")).to_have_text("2 / 2",timeout=30000)
        expect(page.locator("#syncInfo")).to_contain_text("已定位 main.tex:5",timeout=30000)
        page.get_by_text("PDF 目录与正文搜索",exact=True).click()
        page.locator("#pdfQuery").fill("SyncMainMarker")
        page.locator("#pdfSearch").click()
        expect(page.locator("#pdfSearchInfo")).to_contain_text("找到 1 个匹配页面",timeout=30000)
        page.locator("#pdfResults button").click()
        expect(page.locator("#pdfCanvas canvas")).to_have_attribute("aria-label","PDF 第 1 页",timeout=30000)
        page.locator("#previewMode").select_option("native")
        page.locator("#syncMain").click()
        expect(page.locator("#pdfCanvas canvas")).to_have_attribute("aria-label","PDF 第 2 页",timeout=30000)
        expect(page.locator("#syncInfo")).to_contain_text("已定位 main.tex:5",timeout=30000)
        page.locator("#source").fill(sync_source+"\n% changed")
        expect(page.locator("#syncMain")).to_be_disabled()
        expect(page.locator("#syncDownload")).to_be_disabled()
        # Experimental isolated mode: cancel during startup, then compile again and verify real content.
        page.locator("#isolatedCompile").check()
        page.locator("#source").fill(r"\documentclass{article}\begin{document}CancelledSessionMarker\end{document}")
        page.locator("#forceCompile").click()
        expect(page.locator("iframe[title='独立 LaTeX 编译会话']")).to_have_count(1,timeout=20000)
        page.locator("#cancel").click()
        expect(page.locator("iframe[title='独立 LaTeX 编译会话']")).to_have_count(0)
        result=compile_pdf(page,r"\documentclass{article}\begin{document}FreshSessionMarker\end{document}","xelatex")
        check_text(result,"FreshSessionMarker")
        expect(page.locator("iframe[title='独立 LaTeX 编译会话']")).to_have_count(0)
        page.locator("#isolatedCompile").uncheck()
        # An invalid configured main must never silently fall back to a different entry.
        unchanged=page.locator("#source").input_value()
        invalid=io.BytesIO()
        with zipfile.ZipFile(invalid,"w",zipfile.ZIP_DEFLATED) as z:
            z.writestr("main.tex",b"\xff\xfe")
            z.writestr("other.tex",r"\documentclass{article}\begin{document}WrongEntry\end{document}")
            z.writestr("rhmath-project.json",json.dumps({"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":"xelatex","template":"paper"}))
        page.locator("#importZip").set_input_files({"name":"invalid-main.zip","mimeType":"application/zip","buffer":invalid.getvalue()})
        expect(page.locator("#status")).to_contain_text("不会自动改选其他文件",timeout=20000)
        expect(page.locator("#zipPicker")).to_be_hidden()
        expect(page.locator("#source")).to_have_value(unchanged)
        # Restore a real portable BibTeX project and verify both supported WASM engines.
        bibroot=pathlib.Path("cloudflare-rh/public/latex/examples")
        bibsource=(bibroot/"bibtex.tex").read_text(encoding="utf-8")
        bundle=io.BytesIO()
        with zipfile.ZipFile(bundle,"w",zipfile.ZIP_DEFLATED) as z:
            z.writestr("main.tex",bibsource)
            z.write(bibroot/"references.bib","references.bib")
            z.writestr("rhmath-project.json",json.dumps({"format":"rhmath-latex-project","version":1,"main":"main.tex","mode":"tex","engine":"pdflatex","template":"paper","advanced":{"collection":"extra","biber":False,"bibtex":True,"index":False}}))
        page.locator("#importZip").set_input_files({"name":"bibtex.zip","mimeType":"application/zip","buffer":bundle.getvalue()})
        expect(page.locator("#applyZip")).to_be_enabled(timeout=20000)
        page.locator("#restoreProfile").check()
        page.locator("#applyZip").click()
        expect(page.locator("#handoffInfo")).to_contain_text("BibTeX")
        for engine in ("pdflatex","xelatex"):
            result=compile_pdf(page,bibsource,engine)
            plain="".join(subprocess.check_output(["pdftotext",str(result),"-"],text=True).split())
            for marker in ("Theorem1followsfrom","Thetypesettingreferenceis[1].","TheTeXbook","Addison-Wesley,1984."):
                assert marker in plain,plain
        page.locator("#clearHandoff").click()
        page.locator("#clearFiles").click()
        page.locator("#autoCompile").check()
        page.locator("#source").fill(r"\documentclass{article}\begin{document}AutoCompileMarker\end{document}")
        expect(page.locator("#status")).to_contain_text("PDF 已生成",timeout=280000)
        with page.expect_download() as event:
            page.locator("#pdfDownload").click()
        check_text(event.value.path(),"AutoCompileMarker")
        page.locator("#autoCompile").uncheck()
        # Start a real compile and synchronously modify the source before the job returns.
        stale=r"\documentclass{article}\begin{document}OldSnapshotMarker\end{document}"
        latest=r"\documentclass{article}\begin{document}NewSnapshotMarker\end{document}"
        page.locator("#source").fill(stale)
        page.locator("#forceCompile").click()
        # Preparation is asynchronous and briefly locks the editor. Edit only once the
        # immutable compile snapshot is active, not during the dependency scan.
        page.wait_for_function("""latest=>{const el=document.getElementById('source');if(document.getElementById('cancel').disabled||el.disabled)return false;el.value=latest;el.dispatchEvent(new Event('input',{bubbles:true}));return true}""",arg=latest,timeout=30000)
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("旧快照编译成功")
        expect(page.locator("#source")).to_have_value(latest)
        expect(page.locator("#pdfActions")).to_be_hidden()
        with page.expect_download() as event:
            page.locator("#lastGoodDownload").click()
        check_text(event.value.path(),"OldSnapshotMarker")
        check_text(compile_pdf(page,latest,"xelatex"),"NewSnapshotMarker")
        # Full TeX is exported unchanged, even when it contains Chinese and a Lua directive.
        lua_source="% !TeX program = lualatex\n"+r"\documentclass{ctexart}\begin{document}中文原稿\end{document}"+"\n"
        page.locator("#source").fill(lua_source)
        page.locator("#engine").select_option("auto")
        with page.expect_download() as event:
            page.locator("#downloadTex").click()
        assert pathlib.Path(event.value.path()).read_bytes()==lua_source.encode("utf-8")
        with page.expect_download() as event:
            page.locator("#exportCompileZip").click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert z.read("main.tex")==lua_source.encode("utf-8")
        page.locator("#compile").click()
        expect(page.locator("#status")).to_contain_text("LuaLaTeX")
        chinese=r"""\documentclass{article}
\usepackage{CJKutf8}
\usepackage{amsmath}
\begin{document}
\begin{CJK*}{UTF8}{gbsn}
中文数学测试。\input{chapters/proof}
\end{CJK*}
\end{document}"""
        page.locator("#source").fill(chinese)
        page.locator("details").filter(has=page.locator("#newPath")).evaluate("(node) => node.open = true")
        page.locator("#newPath").fill("chapters/proof.tex")
        page.locator("#newFile").click()
        expect(page.locator("#dependencyText")).to_be_visible(timeout=10000)
        expect(page.locator("#dependencyText")).to_be_enabled()
        page.locator("#dependencyText").fill(r"ProofMarker: \(a^2+b^2\ge 2ab\).")
        page.wait_for_timeout(1000)
        page.locator("#dependencyText").fill("ChildHistoryChangedMarker")
        page.locator("#historyUndo").click()
        expect(page.locator("#dependencyText")).to_have_value(r"ProofMarker: \(a^2+b^2\ge 2ab\).")
        page.locator("#historyRedo").click()
        expect(page.locator("#dependencyText")).to_have_value("ChildHistoryChangedMarker")
        page.locator("#historyUndo").click()
        result=compile_pdf(page,chinese,"pdflatex")
        check_text(result,"ProofMarker")
        expect(page.locator("#dependencyEditor")).to_be_visible()
        assert "ProofMarker" in page.locator("#dependencyText").input_value()
        page.locator("#autoCompile").check()
        page.locator("#dependencyText").fill(r"ProofMarker UpdatedChildMarker: \(a^2+b^2\ge 2ab\).")
        expect(page.locator("#pdfActions")).to_be_visible(timeout=275000)
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("PDF 已生成")
        with page.expect_download() as child_pdf:
            page.locator("#pdfDownload").click()
        check_text(child_pdf.value.path(),"UpdatedChildMarker")
        expect(page.locator("#dependencyEditor")).to_be_visible()
        page.locator("#autoCompile").uncheck()
        page.locator("#dependencyText").fill("ProofMarker ExportDraftMarker")
        with page.expect_download() as draft_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(draft_zip.value.path()) as z:
            assert z.read("chapters/proof.tex")==b"ProofMarker ExportDraftMarker"
        expect(page.locator("#dependencyEditor")).to_be_visible()
        page.locator("#extras").set_input_files({"name":"switch-target.txt","mimeType":"text/plain","buffer":b"destination"})
        page.locator("#dependencyText").fill("ProofMarker SwitchDraftMarker")
        page.locator("#files li").filter(has_text="switch-target.txt").get_by_role("button",name="编辑").click()
        expect(page.locator("#dependencyText")).to_have_value("destination")
        # Quick-open tabs are navigation only; all source still belongs to the
        # current project. Switching from a dirty buffer must commit it first.
        tabs = page.locator("#fileTabs")
        expect(tabs.get_by_role("button", name="chapters/proof.tex", exact=True)).to_be_visible()
        expect(tabs.get_by_role("button", name="switch-target.txt", exact=True)).to_have_attribute("aria-pressed", "true")
        view_text="destination saved by tabs\n"+"\n".join("Editor viewport line "+str(i) for i in range(100))
        page.locator("#dependencyText").fill(view_text)
        saved_view=page.locator("#dependencyText").evaluate("""el=>{
            el.setSelectionRange(4,16,'backward');el.scrollTop=250;
            return [el.selectionStart,el.selectionEnd,el.selectionDirection,el.scrollTop]
        }""")
        assert saved_view[3]>0,saved_view
        tabs.get_by_role("button", name="chapters/proof.tex", exact=True).click()
        expect(page.locator("#dependencyText")).to_have_value("ProofMarker SwitchDraftMarker")
        tabs.get_by_role("button", name="main.tex（主文件）", exact=True).click()
        expect(page.locator("#dependencyEditor")).to_be_hidden()
        expect(page.locator("#source")).to_be_focused()
        tabs.get_by_role("button", name="switch-target.txt", exact=True).click()
        expect(page.locator("#dependencyText")).to_have_value(view_text)
        restored_view=page.locator("#dependencyText").evaluate("el=>[el.selectionStart,el.selectionEnd,el.selectionDirection,el.scrollTop]")
        assert restored_view[:3]==saved_view[:3],(saved_view,restored_view)
        assert abs(restored_view[3]-saved_view[3])<=1,(saved_view,restored_view)
        tabs.get_by_role("button", name="关闭标签 chapters/proof.tex", exact=True).click()
        expect(tabs.get_by_role("button", name="chapters/proof.tex", exact=True)).to_have_count(0)
        expect(page.locator("#files")).to_contain_text("chapters/proof.tex")
        with page.expect_download() as switch_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(switch_zip.value.path()) as z:
            assert z.read("chapters/proof.tex")==b"ProofMarker SwitchDraftMarker"
            assert z.read("switch-target.txt")==view_text.encode("utf-8")
        page.locator("#saveDependency").click()
        expect(page.locator("#dependencyEditor")).to_be_hidden(timeout=30000)
        expect(page.locator("#status")).to_contain_text("保留原始文件字节")
        assert "Missing character:" not in page.locator("#log").inner_text(),"Font missing characters"
        # BibTeX and ordinary text use their own editor modes, not TeX snippets.
        page.locator("#extras").set_input_files({"name":"editor-mode.bib","mimeType":"text/plain","buffer":b"@article{probeKey,\n title={Probe title}\n}\n"})
        page.locator("#files li").filter(has_text="editor-mode.bib").get_by_role("button",name="编辑").click()
        expect(page.locator("#cursorPosition")).to_contain_text("BibTeX")
        expect(page.locator("#outlineList option").filter(has_text="@article probeKey")).to_have_count(1)
        expect(page.locator("#assistApply")).to_be_disabled()
        page.locator("#dependencyText").evaluate("el=>el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))")
        expect(page.locator("#historyUndo")).to_be_disabled()
        expect(page.locator("#historyRedo")).to_be_disabled()
        page.locator("#dependencyText").evaluate("el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))")
        # Bibliography inventory must search the current unsaved draft as well.
        page.locator("#dependencyText").fill("@article{probeKey,\n title={中文文献检索},\n author={Test Author},\n year={2026}\n}\n")
        page.locator("#projectQuery").evaluate("el=>{for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
        page.locator("#projectQuery").fill("中文文献检索")
        page.locator("#projectBibSearch").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("匹配 1 条")
        expect(page.locator("#projectResults")).to_contain_text("probeKey")
        expect(page.locator("#projectResults")).to_contain_text("Test Author")
        page.locator("#projectResults button").first.click()
        expect(page.locator("#dependencyText")).to_be_focused()
        page.locator("#saveDependency").click()
        expect(page.locator("#dependencyEditor")).to_be_hidden()
        # Edit one literal field, preserving BOM, CRLF and untouched fields.
        original_bib="\ufeff% keep comment\r\n@book{safeEdit,\r\n title={Old title},\r\n year=2026,\r\n note={Keep {nested} value}\r\n}\r\n".encode("utf-8")
        page.locator("#extras").set_input_files({"name":"safe-edit.bib","mimeType":"text/plain","buffer":original_bib})
        page.locator("#projectQuery").fill("safeEdit")
        page.locator("#projectBibSearch").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("匹配 1 条")
        page.locator("#projectResults").get_by_role("button",name="选择编辑 safeEdit",exact=True).click()
        expect(page.locator("#bibEditValue")).to_be_focused()
        page.locator("#bibEditField").select_option("title")
        page.locator("#bibEditValue").fill("新文献题名")
        page.locator("#bibEditApply").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("已精确修改文献字段")
        with page.expect_download() as edited_bib_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(edited_bib_zip.value.path()) as z:
            assert z.read("safe-edit.bib")==original_bib.replace(b"Old title","新文献题名".encode("utf-8"))
        page.locator("#historyUndo").click()
        with page.expect_download() as restored_bib_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(restored_bib_zip.value.path()) as z:
            assert z.read("safe-edit.bib")==original_bib
        # Structured new bibliography file: inspect actual ZIP bytes and undo.
        page.locator("#bibAppendPath").evaluate("el=>el.closest('details').open=true")
        page.locator("#bibAppendPath").fill("structured-new.bib")
        page.locator("#bibAppendType").select_option("book")
        page.locator("#bibAppendKey").fill("structuredProbe")
        page.locator("#bibAppendAuthor").fill("Test Author")
        page.locator("#bibAppendTitle").fill("中文数学出版")
        page.locator("#bibAppendYear").fill("2026")
        page.locator("#bibAppendPublisher").fill("Test Press")
        page.locator("#bibAppendApply").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("已新增 structuredProbe")
        with page.expect_download() as new_bib_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(new_bib_zip.value.path()) as z:
            structured=z.read("structured-new.bib")
            assert b"@book{structuredProbe," in structured
            assert "中文数学出版".encode("utf-8") in structured
            assert z.read("safe-edit.bib")==original_bib
        page.locator("#bibAppendApply").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("文献键已存在")
        page.locator("#historyUndo").click()
        with page.expect_download() as undo_new_bib:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(undo_new_bib.value.path()) as z:
            assert "structured-new.bib" not in z.namelist()
            assert z.read("safe-edit.bib")==original_bib
        # Rename only the literal citation and unique bibliography definition.
        rename_source=chinese.replace(r"\end{document}",r"\cite{safeEdit}"+"\n"+r"\end{document}")
        assert rename_source!=chinese
        page.locator("#source").fill(rename_source)
        page.locator("#bibRenameOld").evaluate("el=>el.closest('details').open=true")
        page.locator("#bibRenameOld").fill("safeEdit")
        page.locator("#bibRenameNew").fill("renamedSafeEdit")
        page.locator("#bibRenameApply").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("同步 1 处字面引用")
        expect(page.locator("#source")).to_have_value(rename_source.replace(r"\cite{safeEdit}",r"\cite{renamedSafeEdit}"))
        with page.expect_download() as rename_bib_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(rename_bib_zip.value.path()) as z:
            assert z.read("safe-edit.bib")==original_bib.replace(b"@book{safeEdit,",b"@book{renamedSafeEdit,")
        page.locator("#historyUndo").click()
        expect(page.locator("#source")).to_have_value(rename_source)
        with page.expect_download() as undo_rename_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(undo_rename_zip.value.path()) as z:
            assert z.read("safe-edit.bib")==original_bib
        page.locator("#source").fill(chinese)
        page.locator("#extras").set_input_files({"name":"duplicate-probe.bib","mimeType":"text/plain","buffer":b"@book{probeKey,title={Another entry}}"})
        page.locator("#projectBibDuplicates").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("发现 1 个可能重复键")
        expect(page.locator("#projectResults button")).to_have_count(2)
        # DOI matches are independent of bibliography keys, and auditing is read-only.
        doi_fixture=b'@article{doiProbeA,doi={10.1234/RHMathAuditExample}}\n@article{doiProbeB,doi={https://doi.org/10.1234/rhmathauditexample}}'
        page.locator("#extras").set_input_files({"name":"doi-probe.bib","mimeType":"text/plain","buffer":doi_fixture})
        page.locator("#projectBibDoiDuplicates").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("1 组相同字面 DOI")
        expect(page.locator("#projectResults")).to_contain_text("doiProbeA")
        expect(page.locator("#projectResults")).to_contain_text("doiProbeB")
        expect(page.locator("#projectResults")).to_contain_text("相同字面 DOI ×2")
        with page.expect_download() as doi_audit_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(doi_audit_zip.value.path()) as z:
            assert z.read("doi-probe.bib")==doi_fixture
        page.locator("#projectBibDuplicates").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("发现 1 个可能重复键")
        expect(page.locator("#projectResults button")).to_have_count(2)
        # Static relationship audit must keep duplicate, missing and uncited
        # observations separate and suppress the latter with nocite wildcard.
        audit_source=chinese.replace(r"\end{document}",r"\cite{auditMissing}"+"\n"+r"\end{document}")
        page.locator("#source").fill(audit_source)
        page.locator("#bibAuditFilter").select_option("missing")
        page.locator("#projectBibAudit").click()
        expect(page.locator("#projectResults")).to_contain_text("auditMissing")
        page.locator("#bibAuditFilter").select_option("duplicate")
        page.locator("#projectBibAudit").click()
        expect(page.locator("#projectResults")).to_contain_text("probeKey")
        page.locator("#source").fill(audit_source.replace(r"\end{document}",r"\nocite{*}"+"\n"+r"\end{document}"))
        page.locator("#bibAuditFilter").select_option("unreferenced")
        page.locator("#projectBibAudit").click()
        expect(page.locator("#projectIndexStatus")).to_contain_text("未引用判断已抑制")
        expect(page.locator("#projectResults button")).to_have_count(0)
        page.locator("#source").fill(chinese)

        page.locator("#saveDraft").click()
        expect(page.locator("#saveStatus")).to_contain_text("本机工程已保存",timeout=30000)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#source")).to_have_value(chinese,timeout=30000)
        expect(page.locator("#files")).to_contain_text("chapters/proof.tex")
        with page.expect_download() as event:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert z.read("main.tex").decode()==chinese
            assert b"ProofMarker" in z.read("chapters/proof.tex")
        # Literal project replacement includes child files and supports one atomic undo.
        page.locator("details").filter(has=page.locator("#projectQuery")).evaluate("(node) => node.open = true")
        page.locator("#projectQuery").fill("ProofMarker")
        page.locator("#projectReplacement").fill("ReplacementMarker")
        page.locator("#projectReplace").click()
        expect(page.locator("#projectUndo")).to_be_enabled(timeout=30000)
        with page.expect_download() as replacement_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(replacement_zip.value.path()) as z:
            assert b"ReplacementMarker" in z.read("chapters/proof.tex")
        page.locator("#projectUndo").click()
        expect(page.locator("#projectUndo")).to_be_disabled()
        with page.expect_download() as undo_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(undo_zip.value.path()) as z:
            assert b"ProofMarker" in z.read("chapters/proof.tex")
            assert b"ReplacementMarker" not in z.read("chapters/proof.tex")
        # Reload closes the attachment details. Reopen before using its controls.
        page.locator("details").filter(has=page.locator("#extras")).evaluate("(node) => node.open = true")
        page.locator("#fileTarget").select_option("chapters/proof.tex")
        page.locator("#fileNewPath").fill("chapters/proof-renamed.tex")
        page.locator("#fileMoveRefs").click()
        expect(page.locator("#status")).to_contain_text("更新 1 处字面引用")
        assert r"\input{chapters/proof-renamed}" in page.locator("#source").input_value()
        with page.expect_download() as renamed_zip:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(renamed_zip.value.path()) as z:
            assert "chapters/proof.tex" not in z.namelist()
            assert b"ProofMarker" in z.read("chapters/proof-renamed.tex")
        page.locator("#fileTarget").select_option("chapters/proof-renamed.tex")
        page.locator("#fileNewPath").fill("chapters/proof.tex")
        page.locator("#fileMoveRefs").click()
        expect(page.locator("#status")).to_contain_text("更新 1 处字面引用")
        page.locator("details").filter(has=page.locator("#extras")).evaluate("(node) => node.open = true")
        # Unchanged child text with BOM and CRLF must preserve raw bytes on save.
        original=b"\xef\xbb\xbfline one\r\nline two\r\n"
        page.locator("#extras").set_input_files({"name":"original.txt","mimeType":"text/plain","buffer":original})
        row=page.locator("#files li").filter(has_text="original.txt")
        row.get_by_role("button",name="编辑").click()
        expect(page.locator("#dependencyText")).to_be_visible()
        page.locator("#saveDependency").click()
        expect(page.locator("#status")).to_contain_text("保留原始文件字节")
        with page.expect_download() as event:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert z.read("original.txt")==original
        page.locator("#fileFilter").fill("original.txt")
        expect(page.locator("#fileCount")).to_contain_text("1 /")
        page.locator("#fileTarget").select_option("original.txt")
        page.locator("#fileNewPath").fill("archive/original.txt")
        page.locator("#fileCopy").click()
        expect(page.locator("#status")).to_contain_text("文件已复制")
        page.locator("#fileFilter").fill("")
        page.locator("#fileTarget").select_option("archive/original.txt")
        page.locator("#fileNewPath").fill("archive/renamed.txt")
        page.locator("#fileMove").click()
        expect(page.locator("#status")).to_contain_text("文件已移动")
        with page.expect_download() as event:
            page.locator("#exportZip").click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert z.read("archive/renamed.txt")==original
            assert z.read("original.txt")==original
            assert "archive/original.txt" not in z.namelist()
        page.locator("#starterChoice").select_option("ctexbook")
        page.locator("#loadStarter").click()
        expect(page.locator("#files")).to_contain_text("chapters/chapter01.tex")
        ctex=page.locator("#source").input_value()
        ctex_pdf=compile_pdf(page,ctex,"xelatex")
        ctex_text="".join(subprocess.check_output(["pdftotext",str(ctex_pdf),"-"],text=True).split())
        for marker in ("RHMathChineseBookMarker","中文数学证明","基本不等式","由式(1.1)得到基本不等式"):
            assert marker in ctex_text,ctex_text
        assert "Missing character:" not in page.locator("#log").inner_text()
        # A fresh edition session must not replace the existing project or PDF.
        original_source=page.locator("#source").input_value()
        original_pdf=page.locator("#pdfDownload").get_attribute("href")
        original_files=page.locator("#files").inner_text()
        page.locator("#examTitle").evaluate("(el)=>{for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
        page.locator("#examTitle").fill("数学出版验收")
        page.locator("#examQuestions").fill(r"试题标记 RHMathQuestionMarker。求 $\int_0^1 x\,dx$。")
        page.locator("#examSolutions").fill(r"解析标记 RHMathAnswerMarker。由原函数得 $\frac12$。")
        for edition, button, expected_label in (("questions","examQuestionsCompile","试题版"),
                                                ("solutions","examSolutionsCompile","解析版")):
            page.locator("#"+button).click()
            expect(page.locator("#"+button)).to_be_enabled(timeout=270000)
            expect(page.locator("#examCompileInfo")).to_contain_text(expected_label+" PDF 已生成")
            with page.expect_download() as exam_event:
                page.locator("#examQuestionsPdf" if edition=="questions" else "#examSolutionsPdf").click()
            exam_path=exam_event.value.path()
            exam_pdf=pathlib.Path(exam_path).read_bytes()
            assert exam_pdf.startswith(b"%PDF-") and exam_pdf.rstrip().endswith(b"%%EOF")
            exam_text="".join(subprocess.check_output(["pdftotext",str(exam_path),"-"],text=True).split())
            assert expected_label in exam_text and "RHMathQuestionMarker" in exam_text,exam_text
            assert ("RHMathAnswerMarker" in exam_text)==(edition=="solutions"),exam_text
            assert page.locator("#source").input_value()==original_source
            assert page.locator("#pdfDownload").get_attribute("href")==original_pdf
            assert page.locator("#files").inner_text()==original_files
        # Both editions remain independently downloadable. Editing answers
        # must not invalidate the question PDF or allow an old solution download.
        expect(page.locator("#examQuestionsPdf")).to_be_enabled()
        expect(page.locator("#examSolutionsPdf")).to_be_enabled()
        with page.expect_download() as retained_questions:
            page.locator("#examQuestionsPdf").click()
        retained_text="".join(subprocess.check_output(["pdftotext",str(retained_questions.value.path()),"-"],text=True).split())
        assert "RHMathQuestionMarker" in retained_text and "RHMathAnswerMarker" not in retained_text
        page.locator("#examSolutions").fill("解析已修改")
        expect(page.locator("#examQuestionsPdf")).to_be_enabled()
        expect(page.locator("#examSolutionsPdf")).to_be_disabled()
        page.locator("#examQuestions").fill("已修改")
        expect(page.locator("#examQuestionsPdf")).to_be_disabled()
        expect(page.locator("#examSolutionsPdf")).to_be_disabled()
        page.locator("#starterChoice").select_option("book")
        page.locator("#loadStarter").click()
        expect(page.locator("#files")).to_contain_text("chapters/chapter01.tex")
        page.locator("#projectCheck").click()
        expect(page.locator("#projectCheck")).to_be_enabled(timeout=30000)
        expect(page.locator("#projectNotes")).not_to_contain_text("未找到明确匹配")
        book=page.locator("#source").input_value()
        compile_pdf(page,book,"pdflatex")
        page.locator("details").filter(has=page.locator("#checkpointName")).evaluate("(node) => node.open = true")
        page.locator("#checkpointName").fill("书稿验收副本")
        page.locator("#checkpointSave").click()
        expect(page.locator("#checkpointStatus")).to_contain_text("已另存",timeout=30000)
        page.locator("#source").fill("changed source")
        page.locator("#checkpointCompare").click()
        expect(page.locator("#checkpointDiff")).to_contain_text("主文件正文有变化",timeout=30000)
        expect(page.locator("#source")).to_have_value("changed source")
        page.locator("#checkpointLoad").click()
        expect(page.locator("#checkpointDiff")).to_have_text("")
        expect(page.locator("#source")).to_have_value(book,timeout=30000)
        page.locator("#syntaxEnabled").check()
        expect(page.locator("#syntaxPreview .lx-command").first).to_be_visible(timeout=10000)
        page.locator("#checkpointDelete").click()
        expect(page.locator("#checkpointStatus")).to_contain_text("0 / 12",timeout=30000)
        page.locator("#source").fill(r"\documentclass{article}\begin{document}\DefinitelyUndefinedCommand\end{document}")
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=270000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        expect(page.locator("#pdfActions")).to_be_hidden()
        browser.close()
    print("RHMath real-browser pdfLaTeX, XeLaTeX, Chinese project, mobile pagination, persistence, ZIP and error acceptance passed.")
finally:
    server.shutdown()
