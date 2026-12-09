"""Actual local browser -> authenticated HTTP bridge -> native container -> PDF."""
import pathlib
import secrets
import subprocess
import threading
import time
import zipfile
from playwright.sync_api import sync_playwright, expect
from native_bridge import LocalServer

root = pathlib.Path("dist-rh-latex").resolve(strict=True)
image = subprocess.check_output(["docker", "image", "inspect", "--format", "{{.Id}}", "rhmath-native-2026"], text=True).strip()
token = secrets.token_urlsafe(32)
server = LocalServer(root, 0, image, token)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(accept_downloads=True)
        page.on("dialog", lambda d: d.accept())
        page.goto("http://" + server.host + "/latex.html", wait_until="domcontentloaded")
        page.locator("#nativeLocalPanel").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        expect(page.locator("#nativeLocalPanel")).to_be_visible(timeout=10000)
        page.locator("#nativeToken").fill(token)
        page.locator("#previewMode").select_option("canvas")
        compile_requests = []
        page.on("request", lambda request: compile_requests.append(request.url) if request.url.endswith("/rhmath-native/compile") else None)
        # Import the actual catalog exported by the preceding CI step.
        catalog = pathlib.Path("/tmp/rhmath-fonts.json")
        if not catalog.is_file():
            raise AssertionError("Actual native font catalog not exported")
        page.locator("#nativeFontImport").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        page.locator("#nativeFontImport").set_input_files(str(catalog))
        expect(page.locator("#nativeFontInfo")).to_contain_text("目录镜像：sha256:")
        page.locator("#nativeFontScope").select_option("probes")
        page.locator("#nativeFontQuery").fill("FandolSong-Regular")
        expect(page.locator("#nativeFontRows")).to_contain_text("FandolSong-Regular.otf")
        expect(page.locator("#nativeFontPage")).to_have_text("显示 1–1 / 1 项")
        page.locator("#nativeFontQuery").fill("rhmath-no-such-font")
        expect(page.locator("#nativeFontPage")).to_have_text("无匹配结果")
        page.locator("#nativeFontClear").click()
        expect(page.locator("#nativeFontQuery")).to_be_disabled()
        assert not compile_requests, compile_requests
        print("PASS native browser actual font catalog import and search", flush=True)
        package_path = pathlib.Path("/tmp/rhmath-packages.json")
        assert package_path.is_file(), "Actual package catalog missing"
        page.locator("#nativePackageImport").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        page.locator("#nativePackageImport").set_input_files(str(package_path))
        expect(page.locator("#nativePackageInfo")).to_contain_text("安装数据库 SHA-256")
        page.locator("#nativePackageQuery").fill("amsmath")
        expect(page.locator("#nativePackageRows")).to_contain_text("amsmath")
        page.locator("#nativePackageBaseline").click()
        expect(page.locator("#nativePackageDiffInfo")).to_contain_text("新增 0，移除 0，修订号升高 0，降低 0")
        page.locator("#nativePackageQuery").fill("rhmath-absent-package-probe")
        expect(page.locator("#nativePackagePage")).to_have_text("无匹配宏包")
        page.locator("#nativePackageClear").click()
        expect(page.locator("#nativePackageQuery")).to_be_disabled()
        assert not compile_requests
        print("PASS native browser actual package catalog search and baseline", flush=True)

        # Exercise the actual browser-generated standalone project, then import
        # the isolated native result without replacing the active manuscript.
        from native_bridge import docker_args
        import tempfile
        import io
        import json
        page.locator("#nativeFontSampleExport").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        source_before = page.locator("#source").input_value()
        page.locator("#nativeFontSampleExtra").fill("U+10FFFF")
        with tempfile.TemporaryDirectory() as tmp:
            sample_zip = pathlib.Path(tmp) / "sample.zip"
            with page.expect_download() as event:
                page.locator("#nativeFontSampleExport").click()
            event.value.save_as(str(sample_zip))
            name = "rhmath-font-sample-" + secrets.token_hex(8)
            try:
                native = subprocess.run(docker_args(image, name, "xelatex", "main.tex"),
                                        input=sample_zip.read_bytes(), stdout=subprocess.PIPE,
                                        stderr=subprocess.PIPE, timeout=780, check=False)
                assert native.returncode == 0, native.stderr[-6000:]
                with zipfile.ZipFile(io.BytesIO(native.stdout)) as z:
                    report = json.loads(z.read("result.json"))
                    assert report["status"] in ("compiled", "review"), z.read("build.log")[-6000:]
                    log = z.read("main.log")
                    assert b"RHMathFontCoverage: U+4E2D PRESENT" in log, log[-6000:]
                    assert b"RHMathFontCoverage: U+10FFFF MISSING" in log, log[-6000:]
                    assert z.read("main.pdf").startswith(b"%PDF-")
                result_path = pathlib.Path(tmp) / "sample-result.zip"
                result_path.write_bytes(native.stdout)
                page.locator("#nativeFontSampleImport").set_input_files(str(result_path))
                expect(page.locator("#nativeFontSampleInfo")).to_contain_text("已取得全部码位日志标记", timeout=30000)
                expect(page.locator("#nativeFontSampleRows")).to_contain_text("U+10FFFF — 字体面缺少该字形")
                expect(page.locator("#nativeFontSamplePdf")).to_be_enabled()
                assert page.locator("#source").input_value() == source_before
                assert not compile_requests, compile_requests
                page.locator("#nativeFontSampleExtra").fill("")
                expect(page.locator("#nativeFontSamplePdf")).to_be_disabled()
            finally:
                subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, timeout=20, check=False)
        print("PASS browser-generated native XeLaTeX font sample and coverage import", flush=True)

        page.locator("#nativeReuse").check()
        page.locator("#nativeConfigLoad").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        page.locator("#nativeConfigLoad").click()
        expect(page.locator("#nativeIndexMode")).to_have_value("makeindex")
        page.locator("#nativeConfigSave").click()
        expect(page.locator("#nativeConfigInfo")).to_contain_text("构建配置已保存")
        expect(page.locator("#nativeManifestState")).to_contain_text("已有构建清单")
        for engine in ("pdflatex", "xelatex", "lualatex"):
            # Lua can be selected through a TeX magic comment even if the main-site
            # WASM engine selector lacks a Lua option.
            page.locator("#engine").select_option("auto")
            page.locator("#nativeEngine").select_option(engine)
            page.locator("#mainFile").fill("main.tex")
            page.locator("#mode").select_option("tex")
            marker = "NativeBrowser" + engine
            page.locator("#source").fill("% !TeX program = "+engine+"\n"+r"\documentclass{article}\begin{document}"+marker+r"\end{document}")
            page.locator("#nativeRun").click()
            expect(page.locator("#nativeResultDownload")).to_be_visible(timeout=850000)
            expect(page.locator("#status")).to_contain_text("已导入原生 TeX Live 2026 PDF", timeout=10000)
            with page.expect_download(timeout=10000, predicate=lambda item: item.suggested_filename.endswith("-native-result.zip")) as downloaded:
                page.locator("#nativeResultDownload").click()
            with zipfile.ZipFile(downloaded.value.path()) as z:
                import json
                result=json.loads(z.read("result.json"))
                assert result["engine"]==engine and result["status"]=="compiled", result
                assert result["indexMode"]=="makeindex", result
                text=subprocess.check_output(["pdftotext","-","-"],input=z.read("main.pdf")).decode("utf-8")
                assert marker in text, text
            expect(page.locator("#pdfDownload")).to_be_visible()
            # A native result should expose decoded SyncTeX independently of
            # whether its coordinate convention is supported by the point reader.
            if engine == "pdflatex":
                expect(page.locator("#syncDownload")).to_be_enabled(timeout=10000)
                with page.expect_download(timeout=10000, predicate=lambda item: item.suggested_filename.endswith(".synctex")) as sync_file:
                    page.locator("#syncDownload").click()
                sync_text = pathlib.Path(sync_file.value.path()).read_text(encoding="utf-8")
                assert "SyncTeX Version:" in sync_text and "Input:" in sync_text
                print("PASS native SyncTeX decoded download", flush=True)
            print("PASS native browser actual "+engine,flush=True)
            if engine == "pdflatex":
                before_requests = len(compile_requests)
                page.locator("#nativeRun").click()
                expect(page.locator("#status")).to_contain_text("未重新运行 TeX", timeout=10000)
                assert len(compile_requests) == before_requests, "Exact input reuse issued a new compile request"
                page.locator("#nativeForce").click()
                expect(page.locator("#status")).to_contain_text("已导入原生 TeX Live 2026 PDF", timeout=180000)
                assert len(compile_requests) == before_requests + 1, "Force did not issue a new compile request"
                print("PASS native exact reuse and forced actual compile", flush=True)
                # Rotate the authenticated instance while retaining the same
                # token and input. A fresh compile, not an old hit, is required.
                previous_instance = server.cache_instance
                server.cache_instance = secrets.token_hex(16)
                assert server.cache_instance != previous_instance
                before_requests = len(compile_requests)
                with page.expect_request(lambda req: req.url.endswith("/rhmath-native/compile"), timeout=10000):
                    page.locator("#nativeRun").click()
                expect(page.locator("#nativeCacheInfo")).to_contain_text("已保留无警告成功结果", timeout=180000)
                assert len(compile_requests) == before_requests + 1, "Changed bridge instance reused stale result"
                print("PASS native cache instance rotation triggers actual compile", flush=True)
                # Change a real input in the same authenticated instance.
                # The comparison must report the changed file and a new native
                # job must still be submitted.
                before_requests = len(compile_requests)
                page.locator("#source").fill(r"\documentclass{article}\begin{document}RHMathChangedSource\end{document}")
                with page.expect_request(lambda req: req.url.endswith("/rhmath-native/compile"), timeout=10000):
                    page.locator("#nativeRun").click()
                expect(page.locator("#nativeChangeInfo")).to_contain_text("新增 0，修改 1，删除 0")
                expect(page.locator("#nativeChangeRows")).to_contain_text("修改 main.tex（上次 TeX 已记录）")
                expect(page.locator("#nativeCacheInfo")).to_contain_text("已保留无警告成功结果", timeout=180000)
                assert len(compile_requests) == before_requests + 1
                print("PASS actual modified source comparison and full recompilation", flush=True)


        # Synthetic nonterminating TeX fixture, confined to CI's resource-limited
        # container. Wait until Docker reports a real running container before
        # clicking cancel, so an upload-only cancellation cannot pass.
        def native_containers(running=False):
            args = ["docker", "ps"]
            if not running:
                args.append("-a")
            args += ["--filter", "name=rhmath-native-", "--format", "{{.Names}}"]
            return set(subprocess.check_output(args, text=True, timeout=15).splitlines())
        before = native_containers()
        page.locator("#engine").select_option("pdflatex")
        page.locator("#nativeEngine").select_option("pdflatex")
        page.locator("#source").fill(r"\documentclass{article}\begin{document}\newcount\probe\probe=0\loop\typeout{RHMathLiveMarker}\advance\probe by1\ifnum\probe<1024\repeat\loop\iftrue\repeat\end{document}")
        page.locator("#nativeRun").click()
        expect(page.locator("#nativeStopWaiting")).to_be_visible(timeout=10000)
        deadline = time.monotonic() + 45
        running = set()
        while time.monotonic() < deadline:
            running = native_containers(True) - before
            if running:
                break
            page.wait_for_timeout(200)
        assert len(running) == 1, "Expected one real running native container"
        live_failure = None
        try:
            expect(page.locator("#nativeLiveLog")).to_contain_text("RHMathLiveMarker", timeout=90000)
            print("PASS live native build output before completion", flush=True)
        except AssertionError as exc:
            live_failure = exc
            print("FAIL live marker: " + page.locator("#nativeLiveLog").inner_text()[-4000:], flush=True)
        # Keep cancellation independently testable even if the marker is buffered.
        page.locator("#nativeStopWaiting").click()
        expect(page.locator("#status")).to_contain_text("原生任务已取消，容器已清理", timeout=60000)
        assert not (native_containers() - before), "Cancelled native container was not removed"
        # The gate must be reusable after cancellation.
        page.locator("#source").fill(r"\documentclass{article}\begin{document}NativeAfterCancel\end{document}")
        page.locator("#nativeRun").click()
        expect(page.locator("#nativeResultDownload")).to_be_visible(timeout=180000)
        with page.expect_download(timeout=10000, predicate=lambda item: item.suggested_filename.endswith("-native-result.zip")) as again:
            page.locator("#nativeResultDownload").click()
        with zipfile.ZipFile(again.value.path()) as z:
            text=subprocess.check_output(["pdftotext","-","-"],input=z.read("main.pdf")).decode("utf-8")
            assert "NativeAfterCancel" in text
        print("PASS real running container cancellation and recompilation", flush=True)
        # Independent chapter draft must not replace a full native result.
        page.locator("#nativeEngine").select_option("xelatex")
        page.locator("#extras").set_input_files([
            {"name": "one.tex", "mimeType": "text/plain", "buffer": b"RHMathChapterOneMarker\\par\n\\typeout{RHMATH-LOCAL-EXECUTED-ONE}\n"},
            {"name": "two.tex", "mimeType": "text/plain", "buffer": b"RHMathChapterTwoMarker\\par\n\\typeout{RHMATH-LOCAL-EXECUTED-TWO}\n"},
        ])
        book = "\n".join([r"\documentclass{book}", r"\begin{document}",
                         r"\include{one}", r"\include{two}", r"\end{document}"])
        page.locator("#source").fill(book)
        page.locator("#nativeRun").click()
        expect(page.locator("#nativeResultDownload")).to_be_visible(timeout=180000)
        full_url = page.locator("#nativeResultDownload").get_attribute("href")
        with page.expect_download(timeout=10000) as full_download:
            page.locator("#nativeResultDownload").click()
        full_archive = full_download.value.path().read_bytes()
        with zipfile.ZipFile(full_download.value.path()) as z:
            full_text = subprocess.check_output(["pdftotext", "-", "-"], input=z.read("main.pdf")).decode("utf-8")
            assert "RHMathChapterOneMarker" in full_text and "RHMathChapterTwoMarker" in full_text
            full_log = z.read("main.log").decode("utf-8", "replace").splitlines()
            assert "RHMATH-LOCAL-EXECUTED-ONE" in full_log and "RHMATH-LOCAL-EXECUTED-TWO" in full_log
        page.locator("#nativeChapterPath").evaluate("(node) => { for(let p=node.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true; }")
        page.locator("#nativeChapterPath").fill("two")
        page.locator("#nativeChapterRun").click()
        expect(page.locator("#nativeChapterPdf")).to_be_enabled(timeout=180000)
        expect(page.locator("#nativeChapterInfo")).to_contain_text("章节试编 two：compiled")
        expect(page.locator("#nativeChapterInfo")).to_contain_text("recorder 不证明")
        assert page.locator("#source").input_value() == book
        assert page.locator("#nativeResultDownload").get_attribute("href") == full_url
        with page.expect_download(timeout=10000) as preserved_download:
            page.locator("#nativeResultDownload").click()
        assert preserved_download.value.path().read_bytes() == full_archive
        with page.expect_download(timeout=10000) as draft_archive:
            page.locator("#nativeChapterArchive").click()
        with zipfile.ZipFile(draft_archive.value.path()) as z:
            deps = json.loads(z.read("dependencies.json"))
            observed = {e["path"] for e in deps["entries"] if e["kind"] == "project"}
            assert deps["recorder"] == "present" and {"main.tex", "two.tex"} <= observed, observed
            draft_log = z.read("main.log").decode("utf-8", "replace").splitlines()
            assert "RHMATH-LOCAL-EXECUTED-TWO" in draft_log
            assert "RHMATH-LOCAL-EXECUTED-ONE" not in draft_log
            if "one.tex" in observed:
                expect(page.locator("#nativeChapterInfo")).to_contain_text("记录到其他章节文件访问")
            print("Local chapter recorder observed:", sorted(observed), flush=True)
        with page.expect_download(timeout=10000) as draft_download:
            page.locator("#nativeChapterPdf").click()
        draft_text = subprocess.check_output(["pdftotext", str(draft_download.value.path()), "-"]).decode("utf-8")
        assert "RHMathChapterTwoMarker" in draft_text and "RHMathChapterOneMarker" not in draft_text
        before_requests = len(compile_requests)
        page.locator("#nativeRun").click()
        expect(page.locator("#status")).to_contain_text("未重新运行 TeX", timeout=10000)
        assert len(compile_requests) == before_requests, "Chapter preview replaced the full-book cache"
        print("PASS actual native chapter preview, original project and full cache isolation", flush=True)

        browser.close()
        if live_failure is not None:
            raise live_failure
finally:
    # Ensure a failed test also requests cancellation before shutting down.
    with server.job_lock:
        if server.current:
            server.current[1].set()
    server.shutdown()
    server.server_close()
    thread.join()
