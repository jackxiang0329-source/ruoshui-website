"""Actual local browser -> authenticated HTTP bridge -> native container -> PDF."""
import pathlib
import secrets
import subprocess
import threading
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
        for engine in ("pdflatex", "xelatex", "lualatex"):
            # Lua can be selected through a TeX magic comment even if the main-site
            # WASM engine selector lacks a Lua option.
            page.locator("#engine").select_option("auto")
            page.locator("#mainFile").fill("main.tex")
            page.locator("#mode").select_option("tex")
            marker = "NativeBrowser" + engine
            page.locator("#source").fill("% !TeX program = "+engine+"\n"+r"\documentclass{article}\begin{document}"+marker+r"\end{document}")
            with page.expect_download(timeout=850000) as downloaded:
                page.locator("#nativeRun").click()
            expect(page.locator("#status")).to_contain_text("已导入原生 TeX Live 2026 PDF", timeout=10000)
            with zipfile.ZipFile(downloaded.value.path()) as z:
                import json
                result=json.loads(z.read("result.json"))
                assert result["engine"]==engine and result["status"]=="compiled", result
                text=subprocess.check_output(["pdftotext","-","-"],input=z.read("main.pdf")).decode("utf-8")
                assert marker in text, text
            expect(page.locator("#pdfDownload")).to_be_visible()
            print("PASS native browser actual "+engine,flush=True)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    thread.join()
