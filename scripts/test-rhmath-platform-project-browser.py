"""真实本机浏览器验收：不调用模型、网络服务或生产数据库。"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        super().end_headers()

root = Path(__file__).resolve().parents[1] / "cloudflare-rh" / "public"
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/research-projects.html"
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(accept_downloads=True)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(f"http://127.0.0.1:{server.server_port}/") else route.abort())
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#status")).to_contain_text("本机存储已就绪")
        page.locator("#new-title").fill("跨模块科研项目")
        page.locator("#create").click()
        expect(page.locator("#project-title")).to_have_text("跨模块科研项目")
        page.locator("#source-file").set_input_files({"name": "data.txt", "mimeType": "text/plain", "buffer": b"abc"})
        page.locator("#add-file").click()
        expect(page.locator("#files")).to_contain_text("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        page.locator("#module").select_option("research")
        page.locator("#task-title").fill("科研计算计划")
        page.locator("#inputs").select_option(index=0)
        page.locator("#add-task").click()
        expect(page.locator("#tasks")).to_contain_text("科研计算计划")
        expect(page.locator("#tasks a")).to_have_attribute("href", "/research-compute.html#rhResearchConsole")
        page.reload()
        expect(page.locator("#revision")).to_contain_text("本机版本 2")
        other = context.new_page()
        other.goto(url)
        expect(other.locator("#revision")).to_contain_text("本机版本 2")
        page.locator("#rename-title").fill("最新名称")
        page.locator("#rename").click()
        expect(page.locator("#revision")).to_contain_text("本机版本 3")
        other.locator("#rename-title").fill("陈旧名称")
        other.locator("#rename").click()
        expect(other.locator("#status")).to_contain_text("项目版本已变化")
        other.locator("#refresh").click()
        expect(other.locator("#project-title")).to_have_text("最新名称")
        with other.expect_download() as info:
            other.locator("#export").click()
        download = info.value
        other.locator("#import-file").set_input_files(str(download.path()))
        other.locator("#import").click()
        expect(other.locator("#revision")).to_contain_text("本机版本 0")
        expect(other.locator("#tasks")).to_contain_text("科研计算计划")
        assert other.locator("#projects option").count() == 2
        browser.close()
        print("真实 IndexedDB 保存、文件摘要、任务导航、跨标签页陈旧版本拒绝与导入导出通过")
finally:
    server.shutdown()
    server.server_close()
