"""Local real Chromium UI check; mock API, not production authentication."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import os, time
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'cloudflare-rh/public'
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *args):
        pass
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT))
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 375, 'height': 812})
        calls, external, errors = [], [], []
        status = 200
        payload = {'ok': True, 'account': {'id': '11111111-1111-1111-1111-111111111111', 'role': 'member', 'expiresAt': int(time.time()*1000)+3600000}}
        def route(r):
            if not r.request.url.startswith(base+'/'):
                external.append(r.request.url); r.abort(); return
            if '/api/account/' not in r.request.url:
                r.continue_(); return
            calls.append((r.request.method, r.request.url.removeprefix(base), r.request.post_data))
            if r.request.method == 'POST':
                r.fulfill(status=status, json={'ok': status == 200})
            else:
                r.fulfill(status=status, json=payload)
        page.route('**/*', route)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base+'/account-center.html')
        expect(page.locator('#accountLogout')).to_be_disabled()
        assert calls == []
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#accountRefresh').click()
        expect(page.locator('#accountRole')).to_have_text('普通用户')
        expect(page.locator('#accountLogoutAll')).to_be_enabled()
        assert calls == [('GET','/api/account/session',None)]
        page.once('dialog', lambda d: d.dismiss())
        page.locator('#accountLogoutAll').click()
        assert len(calls) == 1
        page.once('dialog', lambda d: d.accept())
        page.locator('#accountLogoutAll').click()
        expect(page.locator('#accountStatus')).to_have_text('已退出。')
        expect(page.locator('#accountDetails')).to_be_hidden()
        assert calls[-1] == ('POST','/api/account/logout-all',None)
        page.locator('#accountRefresh').click()
        expect(page.locator('#accountLogout')).to_be_enabled()
        status = 503
        page.locator('#accountLogout').click()
        expect(page.locator('#accountStatus')).to_contain_text('未确认')
        expect(page.locator('#accountDetails')).to_be_hidden()
        status = 404
        page.locator('#accountRefresh').click()
        expect(page.locator('#accountStatus')).to_contain_text('尚未开放')
        status = 200
        payload['account']['role'] = '<img src=x onerror=alert(1)>'
        page.locator('#accountRefresh').click()
        expect(page.locator('#accountStatus')).to_contain_text('响应无效')
        assert page.evaluate('localStorage.length === 0 && sessionStorage.length === 0')
        assert not external and not errors, (external, errors)
        page.set_viewport_size({'width': 1280, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        browser.close()
        print('真实 Chromium：移动/桌面布局、会话检查、退出确认、失败隔离、恶意响应、无外部请求/本地存储通过（模拟 API）')
finally:
    server.shutdown(); server.server_close()
