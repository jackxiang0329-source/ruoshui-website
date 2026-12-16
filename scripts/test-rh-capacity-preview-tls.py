"""Actual Chromium preview handshake over isolated loopback TLS; never Cloudflare."""
import argparse
import asyncio
import http.client
import importlib.util
import json
import hashlib
import mimetypes
from pathlib import Path
import shutil
import ssl
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote

ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location("bridge",Path(__file__).with_name("test-rh-capacity-main-bridge.py"))
bridge=importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
from playwright.sync_api import sync_playwright, expect
from playwright.async_api import async_playwright

HOST="capacity-fixture.rhmath.pages.dev"
ORIGIN="https://"+HOST
MANIFEST="/texlyre/core/busytex/rhmath-chinese-overlay.json"
QUERY="?rhmath-runtime=capacity1g"
SELECTION_LABEL="1 GiB 独立预览候选内核"


class PreviewNetwork(bridge.LocalPublicationNetwork):
    def __init__(self, *, selective=False):
        super().__init__(bridge.ORIGIN)
        self.origin=ORIGIN
        self.selective=selective

    def bind(self, context):
        if not self.selective:
            return super().bind(context)
        # Leave allowed requests on Chromium's native path; do not pause and
        # continue them through DevTools Fetch interception. DNS remains pinned
        # to loopback and all other HTTP(S) requests and WebSockets are blocked.
        def observe(request):
            if request.url.startswith(("http:","https:")) and not self.allowed(request.url):
                self.blocked+=1
        def websocket(item):
            self.blocked+=1
            item.close(code=1008,reason="Local publication WebSocket forbidden")
        context.on("request",observe)
        context.route(lambda target:not self.allowed(target),lambda item:item.abort())
        context.route_web_socket("**/*",websocket)

    def allowed(self,url):
        if not isinstance(url,str) or any(ord(ch)<=32 or ord(ch)==127 or ch=="\\" for ch in url):
            return False
        try:
            parts=urlsplit(url)
            return parts.scheme=="https" and parts.netloc==HOST and parts.path.startswith("/") and not parts.fragment
        except ValueError:
            return False


def reports():
    value=subprocess.check_output(["node","--input-type=module","-e",
        "import {bridgeReport,capacityPreviewReport,capacityProductionReport} from './cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';console.log(JSON.stringify([bridgeReport(),capacityPreviewReport(),capacityProductionReport()]));"],
        cwd=ROOT,text=True,timeout=30)
    return [json.dumps(row,separators=(",",":")).encode() for row in json.loads(value)]


def handler(manifests,site=None,runtime=None):
    # In complete-site mode the exact built HTML and JS are served unchanged.
    # R2 bytes come solely from the independently reverified handoff.
    pins=bridge.fixed_assets()
    pins.update(bridge.EXPECTED_PAIR)
    pins.update(bridge.PREVIEW_EXTRA)
    resource_prefix=MANIFEST.removesuffix("rhmath-chinese-overlay.json")
    def local_file(raw):
        path=unquote(urlsplit(raw).path,errors="strict")
        if not path.startswith("/") or path.startswith("//") or any(c in path for c in ("\\","\x00")):
            raise ValueError("Invalid static path")
        parts=path[1:].split("/")
        if any(p in (".","..") for p in parts):
            raise ValueError("Invalid static path")
        if path.startswith(resource_prefix):
            name=path[len(resource_prefix):]
            if name not in pins:
                return None
            target=runtime/name
            base=runtime
        else:
            if path.startswith("/texlyre/core/busytex/"):
                return None
            if path in ("/_worker.js","/_headers","/_routes.json") or path.startswith("/api/"):
                return None
            target=site.joinpath(*parts)
            base=site
            if path.endswith("/"):
                target=target/"index.html"
        if target.is_symlink() or not target.is_file() or not target.resolve().is_relative_to(base):
            return None
        return target

    class Proxy(BaseHTTPRequestHandler):
        # Complete Pages uses length-framed HTTP/1.1, avoiding a TLS shutdown
        # immediately after each large data response. The nginx proxy fixture
        # remains HTTP/1.0 because upstream framing is not always preserved.
        protocol_version="HTTP/1.1" if site is not None else "HTTP/1.0"
        def setup(self):
            super().setup()
            self.connection.settimeout(120)
        def log_message(self,*args):
            pass

        def do_HEAD(self):
            self.do_GET()

        def do_GET(self):
            if self.headers.get("Host")!=HOST or not self.path.startswith("/") or self.path.startswith("//"):
                self.send_error(400)
                return
            if self.path==MANIFEST:
                body=manifests[0]
                self.send_response(200)
                self.send_header("Content-Type","application/json")
                self.send_header("Content-Length",str(len(body)))
                self.send_header("Cache-Control","no-store")
                self.end_headers()
                if self.command=="GET":
                    self.wfile.write(body)
                return
            if site is not None:
                try:
                    target=local_file(self.path)
                except (ValueError,UnicodeError):
                    self.send_error(400)
                    return
                if target is None:
                    self.send_error(404)
                    return
                content_type={".js":"application/javascript",".mjs":"application/javascript",".wasm":"application/wasm",".data":"application/octet-stream"}.get(target.suffix,mimetypes.guess_type(target.name)[0] or "application/octet-stream")
                self.send_response(200)
                self.send_header("Content-Type",content_type)
                self.send_header("Content-Length",str(target.stat().st_size))
                self.send_header("Cache-Control","no-store")
                self.send_header("X-Content-Type-Options","nosniff")
                self.end_headers()
                if self.command=="GET":
                    try:
                        with target.open("rb") as handle:
                            if not urlsplit(self.path).path.startswith(resource_prefix):
                                shutil.copyfileobj(handle,self.wfile,length=1024*1024)
                            else:
                                # A successful socket write is server-side evidence only;
                                # it does not substitute for Chromium requestfinished.
                                count=0
                                digest=hashlib.sha256()
                                name=target.name
                                try:
                                    while chunk:=handle.read(1024*1024):
                                        written=self.wfile.write(chunk)
                                        if written!=len(chunk):
                                            raise OSError("short socket write")
                                        count+=written
                                        digest.update(chunk)
                                    self.wfile.flush()
                                    assert {"bytes":count,"sha256":digest.hexdigest()}==pins[name],name
                                    print("TLS_RESOURCE_SEND "+json.dumps({"name":name,"bytes":count,
                                          "sha256":digest.hexdigest(),"state":"server-complete"}),flush=True)
                                except (OSError,ssl.SSLError) as error:
                                    print("TLS_RESOURCE_SEND "+json.dumps({"name":name,"bytes":count,
                                          "expectedBytes":pins[name]["bytes"],"state":"server-interrupted",
                                          "errorType":type(error).__name__}),flush=True)
                                    raise
                    except (BrokenPipeError,ConnectionResetError,ssl.SSLError,TimeoutError):
                        self.close_connection=True
                return
            # All resources are streamed from the existing verified local nginx, not the public DNS name.
            connection=http.client.HTTPConnection("127.0.0.1",4173,timeout=120)
            try:
                headers={"Accept-Encoding":"identity"}
                if self.headers.get("Range"):
                    headers["Range"]=self.headers["Range"]
                connection.request(self.command,self.path,headers=headers)
                response=connection.getresponse()
                if 300<=response.status<400:
                    self.send_error(502,"Redirect forbidden")
                    return
                # Simulate the real Pages default-off HTML; all scripts and resources
                # are the exact already-built bytes. Do not modify loopback fixtures.
                if urlsplit(self.path).path=="/latex.html" and response.status==200 and self.command=="GET":
                    raw=response.read(8*1024*1024+1)
                    assert len(raw)<=8*1024*1024
                    anchor=b'<input id="unifiedBusytex" type="checkbox" checked>'
                    assert raw.count(anchor)==1
                    body=raw.replace(anchor,b'<input id="unifiedBusytex" type="checkbox">')
                    self.send_response(200)
                    self.send_header("Content-Type","text/html; charset=utf-8")
                    self.send_header("Content-Length",str(len(body)))
                    self.send_header("Cache-Control","no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return
                self.send_response(response.status)
                for name,value in response.getheaders():
                    if name.lower() not in {"connection","transfer-encoding","server","date","set-cookie","keep-alive"}:
                        self.send_header(name,value)
                self.end_headers()
                if self.command=="GET":
                    shutil.copyfileobj(response,self.wfile,length=1024*1024)
            except (BrokenPipeError,ConnectionResetError,ssl.SSLError):
                # Real compile cancellation closes an in-flight connection.
                pass
            finally:
                connection.close()
    return Proxy


def verify_tls_framing(port,cert):
    # Pin the ephemeral local CA. The connection is to loopback only, with
    # a fixed Host header; the browser separately checks the isolated origin.
    trust=ssl.create_default_context(cafile=str(cert))
    trust.check_hostname=False
    connection=http.client.HTTPSConnection("127.0.0.1",port,context=trust,timeout=15)
    try:
        headers={"Host":HOST,"Accept-Encoding":"identity"}
        connection.request("GET",MANIFEST,headers=headers)
        response=connection.getresponse()
        assert response.status==200 and response.version==11 and not response.will_close
        assert int(response.headers["Content-Length"])>0
        assert len(response.read())==int(response.headers["Content-Length"])
        sock=connection.sock
        assert sock is not None
        path=MANIFEST.removesuffix("rhmath-chinese-overlay.json")+"busytex_biber.js"
        connection.request("HEAD",path,headers=headers)
        response=connection.getresponse()
        assert response.status==200 and response.version==11 and not response.will_close
        assert int(response.headers["Content-Length"])==3688 and response.read()==b""
        assert connection.sock is sock
        connection.request("GET",path,headers=headers)
        response=connection.getresponse()
        body=response.read()
        assert response.status==200 and response.version==11 and not response.will_close
        assert len(body)==3688 and hashlib.sha256(body).hexdigest()==bridge.PREVIEW_EXTRA["busytex_biber.js"]["sha256"]
        assert connection.sock is sock
        print("PASS: actual local TLS HTTP/1.1 manifest/HEAD/GET framing and persistent socket, fixed wrapper bytes",flush=True)
    finally:
        connection.close()


def phase(name):
    # Flush before each potentially blocking browser API; usable even if the
    # outer command deadline terminates the process before its final report.
    print("TLS_BROWSER_PHASE "+json.dumps({"phase":name}),flush=True)


def bounded_browser_probe(page, expression, argument=None, *, timeout):
    # evaluate() awaits returned promises without a Playwright timeout.
    # Start the async work without returning its promise, then use a bounded
    # wait_for_function. The outer process deadline still covers driver hangs.
    page.evaluate("""arg=>{
        const probe=globalThis.__rhmathAcceptanceProbe={done:false};
        Promise.resolve().then(()=>("""+expression+""")(arg))
          .then(value=>{probe.value=value;probe.done=true},
                error=>{probe.error=String(error).slice(0,240);probe.done=true});
    }""",argument)
    page.wait_for_function("globalThis.__rhmathAcceptanceProbe?.done===true",timeout=timeout)
    result=page.evaluate("globalThis.__rhmathAcceptanceProbe")
    if "error" in result:
        raise AssertionError(result["error"])
    return result["value"]


def worker_network_differential(browser):
    """Read the same immutable bytes in a dedicated Worker with two routing modes.

    The selective route still blocks every non-allowlisted URL and WebSocket.
    Neither mode changes the actual compiler acceptance or its original assertions.
    """
    name="texlive-rhmath-zh.data"
    url=ORIGIN+MANIFEST.removesuffix("rhmath-chinese-overlay.json")+name
    pin=bridge.fixed_assets()[name]
    outcomes=[]
    for mode in ("intercept-all","intercept-denied-only"):
        phase("worker-"+mode+"-context")
        network=PreviewNetwork(selective=mode=="intercept-denied-only")
        context=browser.new_context(ignore_https_errors=True,service_workers="block")
        finished=[]
        failed=[]
        try:
            phase("worker-"+mode+"-bind")
            network.bind(context)
            context.on("requestfinished",lambda req:finished.append(req.url) if req.url==url else None)
            context.on("requestfailed",lambda req:failed.append(req.failure) if req.url==url else None)
            page=context.new_page()
            # A fixed same-origin JSON document avoids running any site scripts.
            phase("worker-"+mode+"-navigate")
            page.goto(ORIGIN+MANIFEST,wait_until="domcontentloaded",timeout=30000)
            assert page.evaluate("location.origin")==ORIGIN
            phase("worker-"+mode+"-xhr")
            observed=bounded_browser_probe(page,"""({url,bytes,sha256})=>new Promise((resolve,reject)=>{
                const script=`
                self.onmessage=async({data})=>{
                  try{
                    const xhr=new XMLHttpRequest();
                    xhr.open('GET',data.url);
                    xhr.responseType='arraybuffer';
                    xhr.timeout=60000;
                    const buffer=await new Promise((ok,bad)=>{
                      xhr.onload=()=>xhr.status===200&&xhr.responseURL===data.url
                        &&xhr.getResponseHeader('Content-Length')===String(data.bytes)
                        &&!xhr.getResponseHeader('Content-Range')
                        ?ok(xhr.response):bad(Error('Worker response identity mismatch'));
                      xhr.onerror=xhr.onabort=xhr.ontimeout=()=>bad(Error('Worker XHR failed'));
                      xhr.send();
                    });
                    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),
                      x=>x.toString(16).padStart(2,'0')).join('');
                    self.postMessage({bytes:buffer.byteLength,sha256:digest});
                  }catch(e){self.postMessage({error:String(e).slice(0,200)})}
                };`;
                const objectURL=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
                const worker=new Worker(objectURL);
                const finish=(error,result)=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(objectURL);error?reject(error):resolve(result)};
                const timer=setTimeout(()=>finish(Error('Worker diagnostic timeout')),75000);
                worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data);
                worker.onerror=()=>finish(Error('Worker diagnostic error'));
                worker.postMessage({url,bytes,sha256});
            })""",{"url":url,**pin},timeout=90000)
            assert observed==pin, "Dedicated Worker received wrong fixed bytes"
            network.verify()
            outcomes.append({"mode":mode,"observed":observed,"completedEvents":len(finished),"failedEvents":failed})
        finally:
            phase("worker-"+mode+"-close-context")
            context.close()
            network.verify()
    print("WORKER_NETWORK_DIFFERENTIAL "+json.dumps({"scope":"diagnostic-only-not-compiler-acceptance","outcomes":outcomes}),flush=True)


async def bind_selective_async(network, context):
    # Keep the exact HTTP allowlist and deny all WebSockets before connecting.
    def observe(request):
        if request.url.startswith(("http:","https:")) and not network.allowed(request.url):
            network.blocked+=1
    async def route(item):
        await item.abort()
    async def websocket(item):
        network.blocked+=1
        await item.close(code=1008,reason="Local publication WebSocket forbidden")
    context.on("request",observe)
    await context.route(lambda target:not network.allowed(target),route)
    await context.route_web_socket("**/*",websocket)


async def verify_selective_denials(page, network, denied, socket_url):
    phase("selective-negative-http")
    assert await asyncio.wait_for(page.evaluate("""async()=>{try{await fetch('https://blocked.invalid/resource',{mode:'no-cors',signal:AbortSignal.timeout(5000)});return false}catch{return true}}"""),timeout=10)
    assert "https://blocked.invalid/resource" in denied
    phase("selective-negative-websocket")
    closed=await asyncio.wait_for(page.evaluate("""url=>new Promise(resolve=>{
        const socket=new WebSocket(url);
        const timer=setTimeout(()=>resolve(false),5000);
        socket.onopen=()=>{clearTimeout(timer);socket.close();resolve(false)};
        socket.onclose=event=>{clearTimeout(timer);resolve(event.code===1008&&event.reason==='Local publication WebSocket forbidden')};
    })""",socket_url),timeout=10)
    assert closed, "WebSocket was not rejected before opening with policy close code"
    assert network.blocked>=2
    try:
        network.verify()
    except ValueError:
        pass
    else:
        raise AssertionError("Denied network attempts were not reported")


async def verify_selective_blocking(launch_args):
    # A sync Playwright WebSocket close callback can deadlock its dispatcher.
    # Use an independent async browser for the negative gate, retaining the
    # fixed origin and rejecting all non-allowlisted requests.
    async with async_playwright() as p:
        phase("selective-negative-browser-launch")
        browser=await p.chromium.launch(args=launch_args)
        try:
            phase("selective-negative-context")
            network=PreviewNetwork(selective=True)
            context=await browser.new_context(ignore_https_errors=True,service_workers="block")
            try:
                phase("selective-negative-bind")
                await bind_selective_async(network,context)
                denied=[]
                context.on("requestfailed",lambda req:denied.append(req.url))
                phase("selective-negative-new-page")
                page=await context.new_page()
                phase("selective-negative-navigate")
                await page.goto(ORIGIN+MANIFEST,wait_until="domcontentloaded",timeout=30000)
                assert await page.evaluate("location.origin")==ORIGIN
                await verify_selective_denials(page,network,denied,"wss://"+HOST+"/blocked-test")
                print("PASS: selective network blocks nonlocal HTTPS and same-origin WebSocket; negative context only",flush=True)
            finally:
                phase("selective-negative-close-context")
                await context.close()
        finally:
            phase("selective-negative-browser-close")
            await browser.close()


def verify_explicit_selection(browser):
    network=PreviewNetwork()
    context=browser.new_context(ignore_https_errors=True,service_workers="block")
    network.bind(context)
    attempted=[]
    context.on("request",lambda req:attempted.append(req.url))
    try:
        page=context.new_page()
        for query in ("",QUERY+"&x=1","?rhmath-runtime=capacity1g" if QUERY.endswith("-v1") else "?rhmath-runtime=capacity1g-v1",QUERY):
            page.goto(ORIGIN+"/latex.html"+query,wait_until="domcontentloaded",timeout=30000)
            if query==QUERY:
                expect(page.locator("#unifiedBusytex")).to_be_checked()
                expect(page.locator("#runtimeSelectionInfo")).to_contain_text(SELECTION_LABEL)
                page.locator("#unifiedBusytex").uncheck()
                expect(page.locator("#runtimeSelectionInfo")).to_contain_text("旧 Siglum")
                page.locator("#unifiedBusytex").check()
                expect(page.locator("#runtimeSelectionInfo")).to_contain_text(SELECTION_LABEL)
            else:
                expect(page.locator("#unifiedBusytex")).not_to_be_checked()
                expect(page.locator("#runtimeSelectionInfo")).to_contain_text("旧 Siglum")
            expect(page.locator("#pdfActions")).to_be_hidden()
        assert not any("/texlyre/core/busytex/" in url or "/texlyre/rhmath-bridge/" in url or url.endswith("/static/latex/worker.js") for url in attempted)
        network.verify()
        print("PASS: default-off Pages HTML exact preview URL selects candidate; ordinary and ambiguous URLs stay off; no automatic compilation",flush=True)
    finally:
        context.close()
        network.verify()


def reject_old_manifest(browser):
    network=PreviewNetwork()
    context=browser.new_context(ignore_https_errors=True,service_workers="block")
    network.bind(context)
    seen=[]
    context.on("request",lambda req:seen.append(req.url))
    try:
        page=context.new_page()
        page.goto(ORIGIN+"/latex.html"+QUERY,wait_until="domcontentloaded",timeout=30000)
        assert page.evaluate("location.origin")==ORIGIN
        expect(page.locator("#unifiedBusytex")).to_be_checked()
        page.locator("#source").fill(bridge.source_for("xelatex"))
        page.locator("#engine").select_option("xelatex")
        page.locator("#compile").click()
        expect(page.locator("#compile")).to_be_enabled(timeout=40000)
        expect(page.locator("#status")).to_contain_text("编译失败")
        assert ORIGIN+MANIFEST in seen
        assert not any("/texlyre/core/busytex/" in url and url!=ORIGIN+MANIFEST for url in seen)
        assert not any(url.endswith("/static/latex/worker.js") for url in seen)
        assert page.locator('iframe[src^="/texlyre/rhmath-bridge/bridge.html"]').count()==0
        assert page.locator("#pdfActions").is_hidden()
        network.verify()
        print("PASS: explicit candidate rejects wrong manifest before compiler resources",flush=True)
    finally:
        context.close()
        network.verify()


def main():
    global HOST, ORIGIN, MANIFEST, QUERY, SELECTION_LABEL
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--site",type=Path)
    parser.add_argument("--runtime",type=Path)
    parser.add_argument("--production-candidate",action="store_true",help="Only local TLS with fixed production origin; never public DNS")
    args=parser.parse_args()
    if bool(args.site)!=bool(args.runtime):
        parser.error("--site and --runtime must be supplied together")
    site=args.site.resolve(strict=True) if args.site else None
    runtime=args.runtime.resolve(strict=True) if args.runtime else None
    if args.production_candidate:
        if site is None:
            parser.error("production candidate requires complete site and runtime")
        HOST="rhmath.pages.dev"
        ORIGIN="https://"+HOST
        MANIFEST="/texlyre/core/busytex/capacity1g-v1/rhmath-chinese-overlay.json"
        QUERY="?rhmath-runtime=capacity1g-v1"
        SELECTION_LABEL="1 GiB 正式发布候选内核"
    identity=None
    if site is not None:
        assert site.is_dir() and runtime.is_dir()
        assert not (site/"texlyre/core").exists()
        html=(site/"latex.html").read_bytes()
        assert html.count(b'<input id="unifiedBusytex" type="checkbox">')==1
        assert b'<input id="unifiedBusytex" type="checkbox" checked>' not in html
        release=json.loads((site/"open-math-release.json").read_bytes())
        assert release["openMathSchema"]=="0009"
        identity={"checkout":release["revision"],"htmlSha256":hashlib.sha256(html).hexdigest()}

    if not __debug__:
        raise RuntimeError("Assertions must remain enabled")
    old,new,production=reports()
    manifests=[production if args.production_candidate else new]
    result={"scope":"isolated-local-tls-preview-not-cloudflare","origin":ORIGIN,
            "releaseReady":False,"remoteWriteAllowed":False,"trials":{}}
    if site is not None:
        result.update(scope="isolated-production-candidate-tls-not-cloudflare" if args.production_candidate else "isolated-complete-pages-tls-not-cloudflare",siteIdentity=identity)
    with tempfile.TemporaryDirectory() as folder:
        cert=Path(folder)/"cert.pem"
        key=Path(folder)/"key.pem"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1",
                        "-subj","/CN="+HOST,"-addext","subjectAltName=DNS:"+HOST,
                        "-keyout",str(key),"-out",str(cert)],check=True,capture_output=True,timeout=30)
        server=ThreadingHTTPServer(("127.0.0.1",0),handler(manifests,site,runtime))
        tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert,key)
        server.socket=tls.wrap_socket(server.socket,server_side=True)
        port=server.server_address[1]
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            if site is not None:
                verify_tls_framing(port,cert)
            # Chromium's fixed host resolver sends the named HTTPS origin solely to local TLS.
            # The request allowlist additionally rejects every other HTTP(S)/WebSocket destination.
            launch_args=["--no-proxy-server",f"--host-resolver-rules=MAP {HOST}:443 127.0.0.1:{port}, MAP * ~NOTFOUND"]
            if site is not None:
                phase("selective-negative-start")
                asyncio.run(verify_selective_blocking(launch_args))
            with sync_playwright() as p:
                if site is not None:
                    phase("diagnostic-browser-launch")
                    browser=p.chromium.launch(args=launch_args)
                    try:
                        phase("worker-differential-start")
                        worker_network_differential(browser)
                    finally:
                        phase("diagnostic-browser-close")
                        browser.close()
                phase("explicit-selection-browser-launch")
                browser=p.chromium.launch(args=launch_args)
                try:
                    phase("explicit-selection-start")
                    verify_explicit_selection(browser)
                finally:
                    phase("explicit-selection-browser-close")
                    browser.close()
                print("COMPILER_NETWORK_MODE "+("intercept-denied-only" if site is not None else "intercept-all"),flush=True)
                for label,engine,viewport in (("preview-xe","xelatex",{"width":1280,"height":900}),
                                             ("preview-lua","lualatex",{"width":390,"height":844})):
                    phase(label+"-browser-launch")
                    browser=p.chromium.launch(args=launch_args)
                    try:
                        phase(label+"-compiler-start")
                        result["trials"][label]=bridge.trial(browser,engine,viewport,label,
                            network=PreviewNetwork(selective=site is not None),origin=ORIGIN,preview=True,production_candidate=args.production_candidate)
                    finally:
                        phase(label+"-browser-close")
                        browser.close()
                manifests[0]=new if args.production_candidate else old
                phase("wrong-manifest-browser-launch")
                browser=p.chromium.launch(args=launch_args)
                try:
                    phase("wrong-manifest-start")
                    reject_old_manifest(browser)
                    result["trials"]["reject-baseline"]={"status":"pass"}
                finally:
                    browser.close()
            if site is not None:
                assert hashlib.sha256((site/"latex.html").read_bytes()).hexdigest()==identity["htmlSha256"]
                print("PASS: exact complete Pages default-off HTML, no rewrite; fixed handoff runtime",flush=True)
            result["complete"]=True
        finally:
            phase("tls-server-shutdown")
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)
            args.output.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")


if __name__=="__main__":
    main()
