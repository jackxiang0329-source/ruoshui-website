"""Real same-origin XZ decompression under strict CSP; no SDK or engine dependency."""
import hashlib
import json
import lzma
import os
import pathlib
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

root = pathlib.Path(os.environ.get("RHMATH_LATEX_DIST", "dist-rh-latex")).resolve()
manifest = json.loads((root / "static/latex/runtime-status.json").read_text())
expected = manifest["assets"]["xzwasm.wasm"]

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm"}

    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; base-uri 'none'")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_GET(self):
        if self.path == "/xz-probe.html":
            body = b"<!doctype html><html><title>RHMath fixed XZ fixture</title></html>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
# Real Python/liblzma XZ stream with UTF-8, zero bytes, and all 256 byte values.
plain = ("RHMath 中文宏包解压验收\n".encode() + bytes(range(256))) * 128
compressed = lzma.compress(plain, format=lzma.FORMAT_XZ)
assert lzma.decompress(compressed) == plain
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(service_workers="block")
        context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:600]))
        page.on("console", lambda m: errors.append(m.text[:600]) if m.type == "error" else None)
        try:
            page.goto(origin + "/xz-probe.html", wait_until="domcontentloaded", timeout=30000)
            with page.expect_response(lambda r: r.url == origin + "/static/latex/xzwasm.wasm", timeout=30000) as observed:
                results = page.evaluate("""async ({compressed,limit})=>{
                  const url='/static/latex/xzwasm.js';
                  const mod=await import(url);
                  let Xz=mod.XzReadableStream??mod.default?.XzReadableStream??mod.default;
                  if(typeof Xz!=='function'&&Object.keys(mod).length===0){
                    // A classic-script build may have no ESM exports.
                    await new Promise((resolve,reject)=>{
                      const script=document.createElement('script');
                      script.src=url;script.onload=resolve;
                      script.onerror=()=>reject(Error('XZ classic script failed'));
                      document.head.appendChild(script);
                    });
                    Xz=typeof XzReadableStream==='function'?XzReadableStream:globalThis.xzwasm?.XzReadableStream;
                  }
                  if(typeof Xz!=='function')throw Error('XZ stream export missing; module keys: '+Object.keys(mod).join(','));
                  const data=Uint8Array.from(compressed);
                  async function run(chunkSize){
                    let pos=0;
                    const source=new ReadableStream({pull(c){
                      if(pos===data.length){c.close();return}
                      const next=data.subarray(pos,pos+chunkSize);
                      pos+=next.length;c.enqueue(next);
                    }});
                    const reader=new Xz(source).getReader();
                    let count=0;
                    const output=new Uint8Array(limit);
                    try{
                      while(true){
                        const {value,done}=await reader.read();
                        if(done)break;
                        if(!(value instanceof Uint8Array)||count+value.length>limit)throw Error('XZ output limit exceeded');
                        output.set(value,count);count+=value.length;
                      }
                    }finally{reader.releaseLock()}
                    const hash=await crypto.subtle.digest('SHA-256',output.subarray(0,count));
                    return {bytes:count,sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')};
                  }
                  let timer;
                  try{return await Promise.race([(async()=>[await run(data.length),await run(17)])(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('XZ decode timeout')),20000)})])}
                  finally{clearTimeout(timer)}
                }""", {"compressed": list(compressed), "limit": len(plain)})
            response = observed.value
            assert response.status == 200
            assert response.headers.get("content-type", "").split(";")[0] == "application/wasm"
            wasm = response.body()
            assert len(wasm) == expected["bytes"] and hashlib.sha256(wasm).hexdigest() == expected["sha256"]
            assert results == [{"bytes": len(plain), "sha256": hashlib.sha256(plain).hexdigest()}] * 2, results
            assert not errors, errors
            print("PASS: strict-CSP same-origin XZ WASM resource and two actual decode streams", results, flush=True)
        finally:
            context.close()
            browser.close()
finally:
    server.shutdown()
    server.server_close()
