"""Real Chromium, local synthetic WASM only; no external requests or credentials."""
import gzip
import hashlib
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
import rhmath_browser_wasm_identity as identity

WASM = b'\x00asm\x01\x00\x00\x00'
EXPECTED = hashlib.sha256(WASM).hexdigest()

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path
        if path == '/':
            body, status, mime = b'<!doctype html><title>WASM control</title>', 200, 'text/html'
        else:
            body, status, mime = WASM, 200, 'application/wasm'
            if path == '/gzip':
                body = gzip.compress(body)
            elif path == '/corrupt':
                body += b'x'
            elif path == '/unavailable':
                status = 403
            elif path == '/partial':
                status = 206
            elif path == '/redirect':
                self.send_response(302)
                self.send_header('Location', '/plain')
                self.end_headers()
                return
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        if path == '/gzip':
            self.send_header('Content-Encoding', 'gzip')
        if path == '/partial':
            self.send_header('Content-Range', 'bytes 0-7/8')
        self.end_headers()
        self.wfile.write(body)

server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'
original_target = identity.TARGET
try:
    with sync_playwright() as p:
        executable = os.environ.get('RHMATH_TEST_CHROMIUM')
        browser = p.chromium.launch(**({'executable_path': executable} if executable else {}))
        for path in ('/plain', '/gzip', '/corrupt', '/unavailable', '/partial', '/redirect'):
            identity.TARGET = origin + path
            context = browser.new_context(service_workers='block')
            delivered, errors, observed = [], [], []
            def handle(route):
                try:
                    delivered.append(identity.verify_and_deliver(route, EXPECTED))
                except Exception as error:
                    errors.append(str(error))
                    route.abort()
            context.route(identity.TARGET, handle)
            context.on('response', lambda r: observed.append(r.status) if r.url == identity.TARGET else None)
            try:
                page = context.new_page()
                page.goto(origin)
                result = page.evaluate('''async url=>{try{const r=await fetch(url);const bytes=await r.arrayBuffer();await WebAssembly.instantiate(bytes);return {ok:true,bytes:bytes.byteLength,status:r.status}}catch(e){return {ok:false}}}''', identity.TARGET)
                if path in ('/plain', '/gzip'):
                    assert result == {'ok': True, 'bytes': 8, 'status': 200}, (path, result, errors)
                    assert len(delivered) == 1 and delivered[0]['sha256'] == EXPECTED and observed == [200] and not errors
                else:
                    assert result == {'ok': False} and errors and not delivered and not observed, (path, result, errors)
                print('PASS: real Chromium controlled WASM', path, flush=True)
            finally:
                context.close()
        browser.close()
finally:
    identity.TARGET = original_target
    server.shutdown()
    server.server_close()
