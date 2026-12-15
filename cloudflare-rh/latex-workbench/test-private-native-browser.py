"""Real browser -> local TLS nginx -> private task gateway -> Docker TeX Live.

Temporary server certificate is explicitly accepted ONLY by this isolated CI browser.
A separate CA enforces mutual TLS; missing/untrusted client certs must fail.
No production credentials, no public listener, no mocked engine or PDF.
"""
import re
import json
import pathlib
import secrets
import socket
import ssl
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile

from playwright.sync_api import sync_playwright, expect
from native_service import PrivateServer
from native_pdf_audit import publication_audit

ROOT = pathlib.Path("dist-rh-latex").resolve(strict=True)
IMAGE = subprocess.check_output(["docker", "image", "inspect", "--format", "{{.Id}}",
                                 "rhmath-native-2026"], text=True).strip()
TOKEN = secrets.token_urlsafe(48)
PREFIX = "/rhmath-private-native/"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def containers(running=False):
    args = ["docker", "ps"] + ([] if running else ["-a"])
    return set(subprocess.check_output(args + ["--filter", "name=rhmath-native-",
               "--format", "{{.Names}}"], text=True, timeout=15).splitlines())


def main():
    port = free_port()
    origin = "https://127.0.0.1:" + str(port)
    gateway = PrivateServer(0, origin, IMAGE, TOKEN)
    thread = threading.Thread(target=gateway.serve_forever, daemon=True)
    thread.start()
    nginx = None
    before = containers()
    try:
        with tempfile.TemporaryDirectory(prefix="rhmath-tls-") as tmp:
            d = pathlib.Path(tmp)
            subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048",
                "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
                "-addext", "subjectAltName=IP:127.0.0.1",
                "-keyout", str(d/"key.pem"), "-out", str(d/"cert.pem")],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            # A dedicated operator CA signs only the trusted client certificate.
            def openssl(*args):
                subprocess.run(["openssl", *args], check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                    "-subj", "/CN=RHMath CI operator CA", "-addext", "basicConstraints=critical,CA:TRUE",
                    "-addext", "keyUsage=critical,keyCertSign,cRLSign",
                    "-keyout", str(d/"ca-key.pem"), "-out", str(d/"ca.pem"))
            (d/"client.ext").write_text("basicConstraints=critical,CA:FALSE\n"
                                       "keyUsage=critical,digitalSignature\n"
                                       "extendedKeyUsage=clientAuth\n")
            openssl("req", "-new", "-newkey", "rsa:2048", "-nodes",
                    "-subj", "/CN=RHMath CI operator",
                    "-keyout", str(d/"client-key.pem"), "-out", str(d/"client.csr"))
            openssl("x509", "-req", "-in", str(d/"client.csr"), "-CA", str(d/"ca.pem"),
                    "-CAkey", str(d/"ca-key.pem"), "-CAcreateserial", "-days", "1",
                    "-extfile", str(d/"client.ext"), "-out", str(d/"client.pem"))
            openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                    "-subj", "/CN=Untrusted operator",
                    "-addext", "extendedKeyUsage=clientAuth",
                    "-keyout", str(d/"rogue-key.pem"), "-out", str(d/"rogue.pem"))
            # Test exact production proxy path and header forwarding; do not
            # grant this temporary listener any public network exposure.
            config = f"""
pid {d}/nginx.pid;
error_log {d}/error.log warn;
events {{ worker_connections 64; }}
http {{
    include /etc/nginx/mime.types;
    access_log off;
    client_body_temp_path {d}/client;
    proxy_temp_path {d}/proxy;
    fastcgi_temp_path {d}/fastcgi;
    uwsgi_temp_path {d}/uwsgi;
    scgi_temp_path {d}/scgi;
    server {{
        listen 127.0.0.1:{port} ssl;
        server_name 127.0.0.1;
        ssl_certificate {d}/cert.pem;
        ssl_certificate_key {d}/key.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_client_certificate {d}/ca.pem;
        ssl_verify_client on;
        root {ROOT};
        location ^~ /rhmath-private-native/ {{
            client_max_body_size 22m;
            proxy_pass http://127.0.0.1:{gateway.server_port};
            proxy_http_version 1.1;
            proxy_set_header Host $http_host;
            proxy_set_header Origin $http_origin;
            proxy_set_header Authorization $http_authorization;
            proxy_set_header Cookie "";
            proxy_request_buffering on;
            proxy_buffering off;
            proxy_cache off;
            proxy_read_timeout 120s;
        }}
        location ~ \\.mjs$ {{ types {{ application/javascript mjs; }} try_files $uri =404; }}
        location ~ \\.wasm$ {{ types {{ application/wasm wasm; }} try_files $uri =404; }}
        location / {{ try_files $uri =404; }}
    }}
}}
"""
            (d/"nginx.conf").write_text(config)
            args = ["nginx", "-p", str(d)+"/", "-c", str(d/"nginx.conf")]
            subprocess.run(args + ["-t"], check=True)
            nginx = subprocess.Popen(args + ["-g", "daemon off;"])
            # Trust only the freshly generated test certificate in this probe.
            ctx = ssl.create_default_context(cafile=str(d/"cert.pem"))
            ctx.load_cert_chain(str(d/"client.pem"), str(d/"client-key.pem"))
            for _ in range(100):
                try:
                    with urllib.request.urlopen(origin+PREFIX+"health", context=ctx, timeout=2) as response:
                        assert json.load(response)["mode"] == "private-operator"
                    break
                except urllib.error.HTTPError:
                    raise
                except OSError:
                    time.sleep(.1)
            else:
                raise AssertionError("HTTPS gateway not ready")
            # Verify the reverse proxy denies BOTH unauthenticated and rogue
            # clients before the gateway can accept a job. Verify server TLS
            # normally here; do not treat arbitrary connectivity errors as success.
            for label, cert, key in (("no client certificate", None, None),
                                     ("untrusted client certificate", "rogue.pem", "rogue-key.pem")):
                denied_ctx = ssl.create_default_context(cafile=str(d/"cert.pem"))
                if cert:
                    denied_ctx.load_cert_chain(str(d/cert), str(d/key))
                try:
                    with urllib.request.urlopen(origin+PREFIX+"health", context=denied_ctx, timeout=5):
                        raise AssertionError("mTLS accepted "+label)
                except urllib.error.HTTPError as exc:
                    assert exc.code == 400, (label, exc.code)
                assert containers() == before
                print("PASS mTLS denied "+label, flush=True)
            with sync_playwright() as p:
                browser = p.chromium.launch()
                context = browser.new_context(ignore_https_errors=True, accept_downloads=True,
                                              service_workers="block",
                                              client_certificates=[{"origin": origin,
                                                  "certPath": str(d/"client.pem"),
                                                  "keyPath": str(d/"client-key.pem")}])
                context.route("**/*", lambda route: route.continue_() if
                              route.request.url.startswith(origin+"/") else route.abort())
                page = context.new_page()
                page.on("dialog", lambda dialog: dialog.accept())
                page.goto(origin+"/latex.html", wait_until="domcontentloaded")
                page.locator("#privateNativePanel").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                expect(page.locator("#privateNativePanel")).to_be_visible(timeout=10000)
                expect(page.locator("#nativeLocalPanel")).to_be_hidden()
                page.locator("#mode").select_option("tex")
                page.locator("#mainFile").fill("main.tex")
                page.locator("#nativeEngine").select_option("xelatex")
                # Match the scalable math fonts of the accepted combined Chinese book.
                source = (r"\documentclass[UTF8,fontset=fandol]{ctexart}\usepackage{lmodern,amsmath}"
                          r"\begin{document}私有原生数学验收 PrivateTLSMarker"
                          r"\[ \int_0^1 x^2\,dx=\frac13 \]\end{document}")
                page.locator("#source").fill(source)
                page.locator("#privateNativeToken").fill("x"*48)
                with page.expect_response(lambda r: r.url.endswith(PREFIX+"submit")) as denied:
                    page.locator("#privateNativeRun").click()
                assert denied.value.status == 403
                expect(page.locator("#privateNativeRun")).to_be_enabled(timeout=10000)
                assert containers() == before
                print("PASS HTTPS wrong token rejected before Docker", flush=True)
                page.locator("#privateNativeToken").fill(TOKEN)
                page.locator("#privateNativeRun").click()
                expect(page.locator("#nativeResultDownload")).to_be_visible(timeout=240000)
                expect(page.locator("#privateNativeRun")).to_be_enabled(timeout=10000)
                with page.expect_download() as download:
                    page.locator("#nativeResultDownload").click()
                with zipfile.ZipFile(download.value.path()) as z:
                    result = json.loads(z.read("result.json"))
                    deps = json.loads(z.read("dependencies.json"))
                    if result["status"] != "compiled":
                        # Only synthetic CI manuscript data. Keep final log distinct
                        # from recoverable intermediate passes, never log credentials.
                        print("FINAL PRIVATE FIXTURE FONT DIAGNOSTICS",
                              deps.get("fontDiagnostics"), flush=True)
                        if "main.log" in z.namelist():
                            print("FINAL PRIVATE FIXTURE TEX LOG",
                                  z.read("main.log")[-12000:].decode("utf-8", "replace"),
                                  flush=True)
                    assert result["status"] == "compiled" and result["engine"] == "xelatex", result
                    assert len(result["projectSha256"]) == 64
                    assert deps["packageInventory"]["status"] == "available"
                    text = subprocess.check_output(["pdftotext", "-enc", "UTF-8", "-", "-"],
                                                   input=z.read("main.pdf")).decode("utf-8")
                    assert "私有原生数学验收" in "".join(text.split()) and "PrivateTLSMarker" in text, text
                with gateway.lock:
                    assert gateway.current is None, "completed job not released"
                assert containers() == before
                print("PASS real HTTPS Chinese mathematical PDF and dependencies", flush=True)
                # Real HTTPS chapter preview: first compile an entire two-part book.
                # Explicit paragraph termination keeps the text node attached to
                # the included source line; an implicit EOF paragraph may map to
                # the parent include/clearpage instead and yield no CLI hit.
                page.locator("details").filter(has=page.locator("#extras")).evaluate("(node)=>node.open=true")
                page.locator("#extras").set_input_files([
                    {"name": "one.tex", "mimeType": "text/plain", "buffer": b"RHMathPrivateChapterOne\\par\n\\typeout{RHMATH-EXECUTED-ONE}\n"},
                    {"name": "two.tex", "mimeType": "text/plain", "buffer": b"RHMathPrivateChapterTwo\\par\n\\typeout{RHMATH-EXECUTED-TWO}\n"},
                ])
                expect(page.locator("#fileCount")).to_have_text("显示 2 / 2 个依赖文件")
                for path in ("one.tex", "two.tex"):
                    expect(page.locator("#files li").filter(has_text=path).get_by_role("button", name="编辑", exact=True)).to_be_visible()
                book = "\n".join([r"\documentclass{book}", r"\begin{document}",
                                  r"\include{one}", r"\include{two}", r"\end{document}"])
                page.locator("#source").fill(book)
                # Ordinary editor native SyncTeX is opt-in and must use unchanged TeX.
                page.locator("#privateNativeKeepSync").check()
                page.locator("#privateNativeRun").click()
                expect(page.locator("#nativeExactRelease")).to_be_enabled(timeout=240000)
                expect(page.locator("#privateNativeRun")).to_be_enabled(timeout=10000)
                expect(page.locator("#privateNativeKeepSync")).not_to_be_checked()
                with gateway.lock:
                    assert gateway.current is not None and gateway.current.phase == "ready"
                    ordinary_expiry = gateway.current.expires
                page.locator("#previewMode").select_option("canvas")
                expect(page.locator("#pdfCanvas canvas")).to_be_visible(timeout=30000)
                page.locator("#files li").filter(has_text="two.tex").get_by_role("button", name="编辑", exact=True).click()
                expect(page.locator("#dependencyText")).to_have_value("RHMathPrivateChapterTwo\\par\n\\typeout{RHMATH-EXECUTED-TWO}\n")
                page.locator("#dependencyText").evaluate("(node)=>node.setSelectionRange(0,0)")
                page.locator("#syncChild").click()
                expect(page.locator("#nativeExactInfo")).to_contain_text("原生查询返回", timeout=120000)
                expect(page.locator("#syncInfo")).to_contain_text("原生 SyncTeX 命中", timeout=30000)
                canvas = page.locator("#pdfCanvas canvas")
                marker = canvas.evaluate("""node=>{
                  const {width:w,height:h}=node,data=node.getContext('2d').getImageData(0,0,w,h).data;
                  let minX=w,minY=h,maxX=-1,maxY=-1;
                  for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i+1]<90&&data[i+2]<90&&data[i]>2*data[i+1]){
                    const p=i/4,x=p%w,y=Math.floor(p/w);
                    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
                  }
                  return maxX<0?null:{x:(minX+maxX)/2*node.clientWidth/w,y:(minY+maxY)/2*node.clientHeight/h}
                }""")
                assert marker is not None
                page.locator("#files li").filter(has_text="one.tex").get_by_role("button", name="编辑", exact=True).click()
                expect(page.locator("#dependencyText")).to_have_value("RHMathPrivateChapterOne\\par\n\\typeout{RHMATH-EXECUTED-ONE}\n")
                canvas.dblclick(position=marker)
                expect(page.locator("#syncInfo")).to_contain_text("原生 SyncTeX 命中：two.tex:1", timeout=120000)
                expect(page.locator("#dependencyText")).to_have_value("RHMathPrivateChapterTwo\\par\n\\typeout{RHMATH-EXECUTED-TWO}\n")
                with gateway.lock:
                    assert gateway.current.expires == ordinary_expiry
                page.locator("#nativeExactRelease").click()
                expect(page.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                expect(page.locator("#nativeExactRelease")).to_be_disabled()
                expect(page.locator("#nativeResultDownload")).to_be_visible()
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                page.locator("#closeDependency").click()
                print("PASS ordinary original-TeX native SyncTeX round trip and explicit release", flush=True)
                # The previous full archive remains visible during a new job.
                # A visible link or enabled button before the async journal lock
                # is acquired does not prove the new full result was published.
                previous_full_url = page.locator("#nativeResultDownload").get_attribute("href")
                assert previous_full_url and previous_full_url.startswith("blob:")
                page.locator("#privateNativeRun").click()
                expect(page.locator("#nativeResultDownload")).not_to_have_attribute("href", previous_full_url, timeout=240000)
                expect(page.locator("#nativeResultDownload")).to_be_visible(timeout=240000)
                expect(page.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                expect(page.locator("#privateNativeRun")).to_be_enabled(timeout=10000)
                full_url = page.locator("#nativeResultDownload").get_attribute("href")
                assert full_url and full_url.startswith("blob:") and full_url != previous_full_url
                with page.expect_download() as full_download:
                    page.locator("#nativeResultDownload").click()
                full_archive = full_download.value.path().read_bytes()
                with zipfile.ZipFile(full_download.value.path()) as z:
                    full_text = subprocess.check_output(["pdftotext", "-", "-"], input=z.read("main.pdf")).decode("utf-8")
                    assert "RHMathPrivateChapterOne" in full_text and "RHMathPrivateChapterTwo" in full_text
                    full_log = z.read("main.log").decode("utf-8", "replace").splitlines()
                    assert "RHMATH-EXECUTED-ONE" in full_log and "RHMATH-EXECUTED-TWO" in full_log
                    full_publication = publication_audit(z.read("main.pdf"), markers=["RHMathPrivateChapterOne", "RHMathPrivateChapterTwo"])
                    assert full_publication["missingMarkerPositions"] == []
                page.locator("#nativePublication").evaluate("(node)=>{for(let p=node;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                expect(page.locator("#nativePublicationAutoInfo")).to_contain_text("PDF 指纹匹配")
                expect(page.locator("#nativePublicationAutoInfo")).to_contain_text(str(full_publication["pages"]) + " 页")
                full_report = {"name": "publication.json", "mimeType": "application/json",
                               "buffer": json.dumps(full_publication).encode("utf-8")}
                page.locator("#nativePublicationImport").set_input_files(full_report)
                expect(page.locator("#nativePublicationInfo")).to_contain_text("SHA-256 已匹配")
                expect(page.locator("#nativePublicationInfo")).to_contain_text("文本标记 2/2")
                page.locator("#nativeChapterPanel").evaluate("(node)=>{node.open=true}")
                expect(page.locator("#privateChapterRun")).to_be_visible()
                expect(page.locator("#nativeChapterRun")).to_be_hidden()
                page.locator("#nativeChapterPath").fill("two")
                page.locator("#privateChapterRun").click()
                expect(page.locator("#nativeChapterPdf")).to_be_enabled(timeout=240000)
                expect(page.locator("#privateChapterRun")).to_be_enabled(timeout=10000)
                expect(page.locator("#nativeChapterInfo")).to_contain_text("私有 HTTPS 章节试编 two")
                assert page.locator("#source").input_value() == book
                assert page.locator("#nativeResultDownload").get_attribute("href") == full_url, "Chapter draft changed the full result link"
                expect(page.locator("#nativePublicationInfo")).to_contain_text("文本标记 2/2")
                with page.expect_download() as preserved_download:
                    page.locator("#nativeResultDownload").click()
                assert preserved_download.value.path().read_bytes() == full_archive, "Chapter draft changed the full result bytes"
                with page.expect_download() as draft:
                    page.locator("#nativeChapterArchive").click()
                with zipfile.ZipFile(draft.value.path()) as z:
                    draft_text = subprocess.check_output(["pdftotext", "-", "-"], input=z.read("main.pdf")).decode("utf-8")
                    assert "RHMathPrivateChapterTwo" in draft_text and "RHMathPrivateChapterOne" not in draft_text
                    deps = json.loads(z.read("dependencies.json"))
                    observed = {e["path"] for e in deps["entries"] if e["kind"] == "project"}
                    assert deps["recorder"] == "present" and {"main.tex", "two.tex"} <= observed, observed
                    # The LaTeX kernel may open excluded include files to check
                    # existence. FLS INPUT is file access, not macro execution.
                    # Check independent exact execution markers in the final log.
                    draft_log = z.read("main.log").decode("utf-8", "replace").splitlines()
                    assert "RHMATH-EXECUTED-TWO" in draft_log
                    assert "RHMATH-EXECUTED-ONE" not in draft_log
                    if "one.tex" in observed:
                        expect(page.locator("#nativeChapterInfo")).to_contain_text("记录到其他章节文件访问")
                    print("Chapter recorder observed:", sorted(observed), flush=True)
                with gateway.lock:
                    assert gateway.current is None, "chapter task not released"
                assert containers() == before
                print("PASS real mTLS chapter draft, recorder, full PDF isolation and release", flush=True)
                # A native-only ZIP exceeds the editor's 100-file capacity.
                import io
                payload = io.BytesIO()
                with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED) as z:
                    z.writestr("main.tex", "\n".join([r"\documentclass{article}", r"\begin{document}",
                        *[r"\input{chapters/chapter%03d}" % i for i in range(150)], r"\end{document}"]))
                    for i in range(150):
                        z.writestr("chapters/chapter%03d.tex" % i, "RHMathLargeChapter%03d\\par\n" % i)
                page.locator("#nativeLargeZip").evaluate("(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                page.locator("#nativeLargeZip").set_input_files({"name":"large.zip","mimeType":"application/zip","buffer":payload.getvalue()})
                page.locator("#nativeLargeInspect").evaluate("(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                page.locator("#nativeLargeInspect").click()
                expect(page.locator("#nativeLargeCatalogInfo")).to_contain_text("目录 151 个文件")
                page.locator("#nativeLargeQuery").fill("chapter149")
                expect(page.locator("#nativeLargePage")).to_have_text("显示 1–1 / 1 项")
                page.locator("#nativeLargeRead").click()
                expect(page.locator("#nativeLargeText")).to_have_value("RHMathLargeChapter149\\par\n")
                expect(page.locator("#nativeLargeReadInfo")).to_contain_text("已核验 CRC")
                # The lazy directory only validates a candidate's relative path,
                # not whether its contents form a standalone LaTeX document.
                expect(page.locator("#nativeLargeChooseMain")).to_be_enabled()
                expect(page.locator("#nativeLargeMain")).to_have_value("main.tex")
                page.locator("#nativeLargeChooseMain").click()
                expect(page.locator("#nativeLargeMain")).to_have_value("chapters/chapter149.tex")
                expect(page.locator("#nativeLargeText")).to_have_value("RHMathLargeChapter149\\par\n")
                page.locator("#nativeLargeText").fill("RHMathEditedChapter149\\par\n")
                expect(page.locator("#nativeLargeRun")).to_be_disabled()
                expect(page.locator("#nativeLargeQuery")).to_be_disabled()
                expect(page.locator("#nativeLargeChooseMain")).to_be_disabled()
                page.locator("#nativeLargeDiscard").click()
                expect(page.locator("#nativeLargeText")).to_have_value("RHMathLargeChapter149\\par\n")
                page.locator("#nativeLargeText").fill("RHMathEditedChapter149\\par\n")
                page.locator("#nativeLargeApply").click()
                expect(page.locator("#nativeLargeEditInfo")).to_contain_text("已应用 1 个文件修改")
                expect(page.locator("#nativeLargeZip")).to_be_disabled()
                with page.expect_download() as edited_download:
                    page.locator("#nativeLargeExport").click()
                with zipfile.ZipFile(edited_download.value.path()) as edited, zipfile.ZipFile(io.BytesIO(payload.getvalue())) as original:
                    assert set(edited.namelist()) == set(original.namelist())
                    assert edited.read("chapters/chapter149.tex") == b"RHMathEditedChapter149\\par\n"
                    for filename in original.namelist():
                        if filename != "chapters/chapter149.tex":
                            assert edited.read(filename) == original.read(filename), filename
                page.locator("#nativeLargeQuery").fill("")
                page.locator("#nativeLargeScope").select_option("main")
                # The main-candidate filter is paginated; root main.tex may be on page two.
                page.locator("#nativeLargeQuery").fill("main.tex")
                expect(page.locator('#nativeLargeFiles option[value="main.tex"]')).to_have_count(1)
                page.locator("#nativeLargeFiles").select_option("main.tex")
                page.locator("#nativeLargeChooseMain").click()
                expect(page.locator("#nativeLargeMain")).to_have_value("main.tex")
                expect(page.locator("#nativeLargeText")).to_have_value("")
                with gateway.lock:
                    assert gateway.current is None
                page.locator("#nativeLargeRun").click()
                expect(page.locator("#nativeLargePdf")).to_be_enabled(timeout=240000)
                expect(page.locator("#nativeLargeRun")).to_be_enabled(timeout=10000)
                expect(page.locator("#nativeLargeInfo")).to_contain_text("已核验 151 个文件")
                assert page.locator("#source").input_value() == book
                assert page.locator("#nativeResultDownload").get_attribute("href") == full_url
                with page.expect_download() as large_download:
                    page.locator("#nativeLargeResult").click()
                with zipfile.ZipFile(large_download.value.path()) as z:
                    text = subprocess.check_output(["pdftotext", "-", "-"],input=z.read("main.pdf")).decode("utf-8")
                    assert all("RHMathLargeChapter%03d" % i in text for i in range(149))
                    assert "RHMathEditedChapter149" in text and "RHMathLargeChapter149" not in text
                    large_publication = publication_audit(z.read("main.pdf"), markers=["RHMathLargeChapter000", "RHMathEditedChapter149"])
                    assert large_publication["missingMarkerPositions"] == []
                page.locator("#nativeLargePublication").evaluate("(node)=>{for(let p=node;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                expect(page.locator("#nativeLargePublicationAutoInfo")).to_contain_text("PDF 指纹匹配")
                expect(page.locator("#nativeLargePublicationAutoInfo")).to_contain_text(str(large_publication["pages"]) + " 页")
                page.locator("#nativeLargePublicationImport").set_input_files(full_report)
                expect(page.locator("#nativeLargePublicationInfo")).to_contain_text("SHA-256 不一致")
                page.locator("#nativeLargePublicationImport").set_input_files(
                    {"name": "large-publication.json", "mimeType": "application/json",
                     "buffer": json.dumps(large_publication).encode("utf-8")})
                expect(page.locator("#nativeLargePublicationInfo")).to_contain_text("SHA-256 已匹配")
                expect(page.locator("#nativeLargePublicationInfo")).to_contain_text("文本标记 2/2")
                expect(page.locator("#nativePublicationInfo")).to_contain_text("SHA-256 已匹配")
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                print("PASS real mTLS 151-file native-only ZIP and editor isolation", flush=True)
                # Independent diagnostics use the same verified result archive.
                expect(page.locator("#nativeLargeDiagnostics")).not_to_be_hidden()
                page.locator("#nativeLargeDiagnostics").evaluate("(node)=>{node.open=true}")
                expect(page.locator("#nativeLargeDiagnosticInfo")).to_contain_text("工程 SHA-256")
                expect(page.locator("#nativeLargeDiagnosticInfo")).to_contain_text("缺失 0 项")
                expect(page.locator("#nativeLargeMissingReview")).to_be_hidden()
                with page.expect_download() as dep_download:
                    page.locator("#nativeLargeDependencyExport").click()
                with page.expect_download() as log_download:
                    page.locator("#nativeLargeLogExport").click()
                with zipfile.ZipFile(large_download.value.path()) as z:
                    assert json.loads(pathlib.Path(dep_download.value.path()).read_bytes()) == json.loads(z.read("dependencies.json"))
                    expected_logs = []
                    for member, title in (("main.log", "[TeX 日志]"), ("build.log", "[构建日志]")):
                        if member in z.namelist():
                            log = z.read(member).decode("utf-8", errors="replace")
                            if log:
                                expected_logs.append(title + "\n" + log)
                    assert pathlib.Path(log_download.value.path()).read_bytes().decode("utf-8") == "\n\n".join(expected_logs)
                assert page.locator("#nativeResultDownload").get_attribute("href") == full_url
                print("PASS independent large dependency and complete returned log exports", flush=True)
                # The large result owns a separate PDF canvas and read-only compiled source.
                expect(page.locator("#nativeLargeSyncPanel")).not_to_be_hidden()
                page.locator("#nativeLargeSyncPanel").evaluate("(node)=>{node.open=true}")
                expect(page.locator("#nativeLargeSyncDownload")).to_be_enabled(timeout=30000)
                page.locator("#nativeLargeSyncPath").select_option("chapters/chapter149.tex")
                page.locator("#nativeLargeSyncRead").click()
                expect(page.locator("#nativeLargeSyncSource")).to_have_value("RHMathEditedChapter149\\par\n")
                expect(page.locator("#nativeLargeSyncSource")).to_have_attribute("readonly", "")
                page.locator("#nativeLargeSyncSource").evaluate("(node)=>node.setSelectionRange(0,0)")
                page.locator("#nativeLargeSyncForward").click()
                expect(page.locator("#nativeLargeSyncInfo")).to_contain_text("已定位 chapters/chapter149.tex:1", timeout=30000)
                canvas = page.locator("#nativeLargeCanvas canvas")
                expect(canvas).to_be_visible()
                # Locate the red circle rendered by the forward search, then
                # double click its center in CSS coordinates for inverse lookup.
                marker = canvas.evaluate("""node=>{
                  const {width:w,height:h}=node, data=node.getContext('2d').getImageData(0,0,w,h).data;
                  let minX=w,minY=h,maxX=-1,maxY=-1;
                  for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i+1]<90&&data[i+2]<90&&data[i]>2*data[i+1]){
                    const p=i/4,x=p%w,y=Math.floor(p/w);
                    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
                  }
                  if(maxX<0)return null;
                  return {x:(minX+maxX)/2*node.clientWidth/w,y:(minY+maxY)/2*node.clientHeight/h}
                }""")
                assert marker is not None
                page.locator("#nativeLargeSyncPath").select_option("chapters/chapter000.tex")
                canvas.dblclick(position=marker)
                expect(page.locator("#nativeLargeSyncSourceInfo")).to_contain_text("chapters/chapter149.tex:1", timeout=30000)
                expect(page.locator("#nativeLargeSyncSource")).to_have_value("RHMathEditedChapter149\\par\n")
                # Explicit one-run opt-in keeps the existing ready result for native queries.
                expect(page.locator("#nativeLargeKeepSync")).not_to_be_checked()
                page.locator("#nativeLargeKeepSync").check()
                page.locator("#nativeLargeRun").click()
                expect(page.locator("#nativeLargeExactRelease")).to_be_enabled(timeout=240000)
                expect(page.locator("#nativeLargeKeepSync")).not_to_be_checked()
                expect(page.locator("#privateNativeRecoveryInfo")).to_contain_text("仅重试释放")
                with gateway.lock:
                    assert gateway.current is not None and gateway.current.phase == "ready"
                    original_expiry = gateway.current.expires
                page.locator("#nativeLargeSyncPanel").evaluate("(node)=>{node.open=true}")
                expect(page.locator("#nativeLargeCanvas canvas")).to_be_visible(timeout=30000)
                page.locator("#nativeLargeSyncPath").select_option("chapters/chapter149.tex")
                page.locator("#nativeLargeSyncRead").click()
                expect(page.locator("#nativeLargeSyncSource")).to_have_value("RHMathEditedChapter149\\par\n")
                page.locator("#nativeLargeSyncSource").evaluate("(node)=>node.setSelectionRange(0,0)")
                page.locator("#nativeLargeSyncForward").click()
                expect(page.locator("#nativeLargeExactInfo")).to_contain_text("原生查询返回", timeout=120000)
                expect(page.locator("#nativeLargeSyncInfo")).to_contain_text("原生 SyncTeX 命中", timeout=30000)
                canvas = page.locator("#nativeLargeCanvas canvas")
                native_marker = canvas.evaluate("""node=>{
                  const {width:w,height:h}=node, data=node.getContext('2d').getImageData(0,0,w,h).data;
                  let minX=w,minY=h,maxX=-1,maxY=-1;
                  for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i+1]<90&&data[i+2]<90&&data[i]>2*data[i+1]){
                    const p=i/4,x=p%w,y=Math.floor(p/w);
                    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
                  }
                  return maxX<0?null:{x:(minX+maxX)/2*node.clientWidth/w,y:(minY+maxY)/2*node.clientHeight/h}
                }""")
                assert native_marker is not None
                page.locator("#nativeLargeSyncPath").select_option("chapters/chapter000.tex")
                canvas.dblclick(position=native_marker)
                expect(page.locator("#nativeLargeSyncSourceInfo")).to_contain_text("原生 SyncTeX 命中", timeout=120000)
                expect(page.locator("#nativeLargeSyncSource")).to_have_value("RHMathEditedChapter149\\par\n")
                with gateway.lock:
                    assert gateway.current.expires == original_expiry
                page.locator("#nativeLargeExactRelease").click()
                expect(page.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                expect(page.locator("#nativeLargeExactRelease")).to_be_disabled()
                expect(page.locator("#nativeLargePdf")).to_be_enabled()
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                print("PASS explicit native SyncTeX UI opt-in, round trip, unchanged TTL and release", flush=True)
                # Settings changes invalidate only this large result.
                page.locator("#nativeLargeEngine").select_option("pdflatex")
                expect(page.locator("#nativeLargeSyncPanel")).to_be_hidden()
                expect(page.locator("#nativeLargePdf")).to_be_disabled()
                expect(page.locator("#nativeLargeDiagnostics")).to_be_hidden()
                expect(page.locator("#nativeLargePublication")).to_be_hidden()
                expect(page.locator("#nativeLargePublicationRows")).to_be_empty()
                expect(page.locator("#nativeLargePublicationAutoInfo")).to_be_empty()
                expect(page.locator("#nativePublicationAutoInfo")).to_contain_text("PDF 指纹匹配")
                expect(page.locator("#nativePublicationInfo")).to_contain_text("SHA-256 已匹配")
                expect(page.locator("#nativeLargeDependencyExport")).to_be_disabled()
                expect(page.locator("#nativeLargeLogExport")).to_be_disabled()
                expect(page.locator("#nativeLargeMissingReview")).to_be_hidden()
                expect(page.locator("#nativeLargeSyncSource")).to_have_value("")
                assert page.locator("#nativeResultDownload").get_attribute("href") == full_url
                page.locator("#nativeLargeEngine").select_option("xelatex")
                print("PASS actual large snapshot PDF forward/inverse navigation and invalidation", flush=True)

                # Actual IndexedDB persistence across fresh tabs and conflict checks.
                page.locator("#nativeLargeDraftSave").click()
                expect(page.locator("#nativeLargeDraftInfo")).to_contain_text("已保存本机草稿", timeout=30000)
                restored = context.new_page()
                restored.on("dialog", lambda dialog: dialog.accept())
                restored.goto(origin+"/latex.html", wait_until="domcontentloaded")
                restored.locator("#nativeLargeDraftRestore").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                expect(restored.locator("#privateNativePanel")).to_be_visible(timeout=10000)
                restored.locator("#nativeLargeDraftRestore").click()
                expect(restored.locator("#nativeLargeDraftInfo")).to_contain_text("已恢复", timeout=30000)
                expect(restored.locator("#nativeLargeCatalogInfo")).to_contain_text("151 个文件")
                expect(restored.locator("#nativeLargeEngine")).to_have_value("xelatex")
                expect(restored.locator("#privateNativeToken")).to_have_value("")
                restored.locator("#nativeLargeQuery").fill("chapter149")
                restored.locator("#nativeLargeRead").click()
                expect(restored.locator("#nativeLargeText")).to_have_value("RHMathEditedChapter149\\par\n")
                with restored.expect_download() as recovered_zip:
                    restored.locator("#nativeLargeExport").click()
                with zipfile.ZipFile(recovered_zip.value.path()) as recovered, zipfile.ZipFile(edited_download.value.path()) as edited:
                    assert set(recovered.namelist()) == set(edited.namelist())
                    assert all(recovered.read(n) == edited.read(n) for n in edited.namelist())
                expect(restored.locator("#nativeLargeAutoSave")).not_to_be_checked()
                restored.locator("#nativeLargeAutoSave").check()
                restored.locator("#nativeLargeEngine").select_option("lualatex")
                expect(restored.locator("#nativeLargeAutoInfo")).to_contain_text("空闲 5 秒")
                expect(restored.locator("#nativeLargeDraftInfo")).to_contain_text("已保存本机草稿", timeout=30000)
                expect(restored.locator("#nativeLargeAutoInfo")).to_contain_text("已保存；等待下一次", timeout=30000)
                page.locator("#nativeLargeAutoSave").check()
                page.locator("#nativeLargeEngine").select_option("pdflatex")
                expect(page.locator("#nativeLargeAutoInfo")).to_contain_text("空闲 5 秒")
                expect(page.locator("#nativeLargeDraftInfo")).to_contain_text("其他标签页", timeout=30000)
                expect(page.locator("#nativeLargeAutoSave")).not_to_be_checked()
                expect(page.locator("#nativeLargeAutoInfo")).to_contain_text("已关闭自动保存")
                assert page.locator("#nativeResultDownload").get_attribute("href") == full_url
                restored.reload(wait_until="domcontentloaded")
                restored.locator("#nativeLargeDraftRestore").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                expect(restored.locator("#privateNativePanel")).to_be_visible(timeout=10000)
                restored.locator("#nativeLargeDraftRestore").click()
                expect(restored.locator("#nativeLargeDraftInfo")).to_contain_text("已恢复", timeout=30000)
                expect(restored.locator("#nativeLargeEngine")).to_have_value("lualatex")
                restored.locator("#nativeLargeDraftDelete").click()
                expect(restored.locator("#nativeLargeDraftInfo")).to_contain_text("已删除本机大型草稿")
                expect(restored.locator("#nativeLargeRun")).to_be_enabled()
                # Structural changes operate on the verified restored ZIP, not the original upload.
                restored.locator("#nativeLargeTarget").fill("chapters/new.tex")
                restored.locator("#nativeLargeAdd").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("新增 chapters/new.tex 已完成", timeout=30000)
                restored.locator("#nativeLargeQuery").fill("new.tex")
                restored.locator("#nativeLargeRead").click()
                expect(restored.locator("#nativeLargeReadInfo")).to_contain_text("已核验 CRC")
                restored.locator("#nativeLargeText").fill("RHMathNewChapter\n")
                restored.locator("#nativeLargeApply").click()
                expect(restored.locator("#nativeLargeEditInfo")).to_contain_text("已应用 1 个文件修改")
                restored.locator("#nativeLargeTarget").fill("appendix/new.tex")
                restored.locator("#nativeLargeRename").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("移动 chapters/new.tex → appendix/new.tex 已完成", timeout=30000)
                restored.locator("#nativeLargeQuery").fill("appendix/new.tex")
                restored.locator("#nativeLargeRead").click()
                expect(restored.locator("#nativeLargeText")).to_have_value("RHMathNewChapter\n")
                restored.locator("#nativeLargeQuery").fill("main.tex")
                expect(restored.locator("#nativeLargeRemove")).to_be_disabled()
                expect(restored.locator("#nativeLargeRename")).to_be_disabled()
                # Verify cancel leaves the original path, then opt in and review the actual plan.
                restored.locator("#nativeLargeQuery").fill("chapter147.tex")
                restored.locator("#nativeLargeTarget").fill("appendix/chapter147.tex")
                restored.locator("#nativeLargeRewriteRefs").check()
                restored.locator("#nativeLargeRename").click()
                expect(restored.locator("#nativeLargeRefDialog")).to_be_visible(timeout=30000)
                expect(restored.locator("#nativeLargeRefDetails")).to_contain_text("1 处字面引用")
                expect(restored.locator("#nativeLargeRefDetails")).to_contain_text("appendix/chapter147")
                restored.locator("#nativeLargeRefDialog").get_by_role("button", name="取消").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("原工程保持不变")
                restored.locator("#nativeLargeRename").click()
                expect(restored.locator("#nativeLargeRefDialog")).to_be_visible(timeout=30000)
                restored.locator("#nativeLargeRefCommit").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("已应用字面引用计划", timeout=30000)
                restored.locator("#nativeLargeQuery").fill("main.tex")
                restored.locator("#nativeLargeRead").click()
                expect(restored.locator("#nativeLargeText")).to_have_value(re.compile(r"\\input\{appendix/chapter147(?:\.tex)?\}"))
                restored.locator("#privateNativeToken").fill(TOKEN)
                restored.locator("#nativeLargeEngine").select_option("xelatex")
                restored.locator("#nativeLargeRun").click()
                expect(restored.locator("#nativeLargePdf")).to_be_enabled(timeout=240000)
                expect(restored.locator("#nativeLargeRun")).to_be_enabled(timeout=10000)
                with restored.expect_download() as moved_pdf_result:
                    restored.locator("#nativeLargeResult").click()
                with zipfile.ZipFile(moved_pdf_result.value.path()) as z:
                    moved_text = subprocess.check_output(["pdftotext", "-", "-"], input=z.read("main.pdf")).decode("utf-8")
                    assert all("RHMathLargeChapter%03d" % i in moved_text for i in range(149))
                    assert "RHMathEditedChapter149" in moved_text
                    moved_deps = json.loads(z.read("dependencies.json"))
                    assert any(row.get("path") == "appendix/chapter147.tex" for row in moved_deps["entries"])
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                # Move back to keep the later existing baseline assertions unchanged.
                restored.locator("#nativeLargeQuery").fill("appendix/chapter147.tex")
                restored.locator("#nativeLargeTarget").fill("chapters/chapter147.tex")
                restored.locator("#nativeLargeRewriteRefs").check()
                restored.locator("#nativeLargeRename").click()
                expect(restored.locator("#nativeLargeRefDialog")).to_be_visible(timeout=30000)
                restored.locator("#nativeLargeRefCommit").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("已应用字面引用计划", timeout=30000)
                restored.locator("#nativeLargeQuery").fill("chapter148.tex")
                restored.locator("#nativeLargeRemove").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("删除 chapters/chapter148.tex 已完成", timeout=30000)
                with restored.expect_download() as structural_download:
                    restored.locator("#nativeLargeExport").click()
                with zipfile.ZipFile(structural_download.value.path()) as updated, zipfile.ZipFile(edited_download.value.path()) as baseline:
                    assert len(updated.namelist()) == len(baseline.namelist())
                    assert updated.read("appendix/new.tex") == b"RHMathNewChapter\n"
                    assert "chapters/chapter148.tex" not in updated.namelist()
                    assert "chapters/new.tex" not in updated.namelist()
                    assert all(updated.read(n) == baseline.read(n) for n in baseline.namelist()
                               if n != "chapters/chapter148.tex")
                # Append a batch of real binary and text bytes without uploading.
                import base64
                pixel = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2sAAAAASUVORK5CYII=")
                bib_bytes = b"@book{probe,title={RHMath Attachment},author={Tester},year={2026}}\n"
                restored.locator("#nativeLargeAttach").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                restored.locator("#nativeLargeAttachPrefix").fill("assets")
                restored.locator("#nativeLargeAttachments").set_input_files([
                    {"name":"pixel.png","mimeType":"image/png","buffer":pixel},
                    {"name":"refs.bib","mimeType":"text/plain","buffer":bib_bytes},
                ])
                restored.locator("#nativeLargeAttach").click()
                expect(restored.locator("#nativeLargeAttachInfo")).to_contain_text("已导入 2 个附件", timeout=30000)
                expect(restored.locator("#nativeLargeCatalogInfo")).to_contain_text("153 个文件")
                restored.locator("#nativeLargeAttachments").set_input_files([
                    {"name":"pixel.png","mimeType":"image/png","buffer":b"duplicate"},
                    {"name":"new.txt","mimeType":"text/plain","buffer":b"must not append"},
                ])
                restored.locator("#nativeLargeAttach").click()
                expect(restored.locator("#nativeLargeAttachInfo")).to_contain_text("原工程保持不变", timeout=30000)
                with restored.expect_download() as attachment_download:
                    restored.locator("#nativeLargeExport").click()
                with zipfile.ZipFile(attachment_download.value.path()) as appended, zipfile.ZipFile(structural_download.value.path()) as baseline:
                    assert set(appended.namelist()) == set(baseline.namelist()) | {"assets/pixel.png","assets/refs.bib"}
                    assert appended.read("assets/pixel.png") == pixel
                    assert appended.read("assets/refs.bib") == bib_bytes
                    assert all(appended.read(n) == baseline.read(n) for n in baseline.namelist())
                with gateway.lock:
                    assert gateway.current is None
                print("PASS large attachment batch byte preservation and atomic conflict", flush=True)
                restored.locator("#nativeLargeClose").click()
                expect(restored.locator("#nativeLargeStructureInfo")).to_contain_text("当前大型工程已关闭")
                expect(restored.locator("#nativeLargeZip")).to_be_enabled()
                restored.close()
                with gateway.lock:
                    assert gateway.current is None
                print("PASS actual IndexedDB large draft reload, byte equality, cross-tab conflict and deletion", flush=True)


                # Small, warning-free real fixture. Count actual submit requests,
                # not only the UI's reuse message.
                cache_page = context.new_page()
                cache_page.on("dialog", lambda dialog: dialog.accept())
                cache_submits = []
                cache_page.on("request", lambda req: cache_submits.append(req.url)
                              if req.url.endswith(PREFIX + "submit") else None)
                cache_page.goto(origin+"/latex.html", wait_until="domcontentloaded")
                expect(cache_page.locator("#privateNativePanel")).to_be_visible(timeout=10000)
                cache_page.locator("#privateNativeToken").fill(TOKEN)
                expect(cache_page.locator("#privateNativeReuse")).not_to_be_checked()
                cache_page.locator("#privateNativeReuse").check()
                cache_page.locator("#nativeLargeZip").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                cache_payload = io.BytesIO()
                with zipfile.ZipFile(cache_payload, "w", zipfile.ZIP_STORED) as z:
                    z.writestr("main.tex", r"\documentclass{article}\begin{document}RHMathPrivateCacheProbe\end{document}")
                cache_page.locator("#nativeLargeZip").set_input_files(
                    {"name":"cache.zip","mimeType":"application/zip","buffer":cache_payload.getvalue()})
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#privateNativeCacheInfo")).to_contain_text("已保留无警告成功结果", timeout=240000)
                expect(cache_page.locator("#nativeLargeRun")).to_be_enabled(timeout=10000)
                assert len(cache_submits) == 1
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#privateNativeInfo")).to_contain_text("未运行 TeX", timeout=30000)
                expect(cache_page.locator("#nativeLargeRun")).to_be_enabled(timeout=10000)
                assert len(cache_submits) == 1
                with gateway.lock:
                    assert gateway.current is None
                    gateway.cache_instance = secrets.token_hex(16)
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#privateNativeCacheInfo")).to_contain_text("已保留无警告成功结果", timeout=240000)
                expect(cache_page.locator("#nativeLargeRun")).to_be_enabled(timeout=10000)
                assert len(cache_submits) == 2
                cache_page.locator("#privateNativeClearCache").click()
                expect(cache_page.locator("#privateNativeCacheInfo")).to_contain_text("已清除")
                # Inject one status interruption and one result interruption.
                # A real Docker job must finish through the same job ID.
                cache_page.locator("#privateNativeReuse").uncheck()
                faults = {"status": 0, "result": 0}
                def interrupt_once(route):
                    action = route.request.url.rsplit("/", 1)[-1]
                    faults[action] += 1
                    if faults[action] == 1:
                        route.abort("failed")
                    else:
                        route.continue_()
                status_pattern = "**/rhmath-private-native/status"
                result_pattern = "**/rhmath-private-native/result"
                cache_page.route(status_pattern, interrupt_once)
                cache_page.route(result_pattern, interrupt_once)
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#nativeLargePdf")).to_be_enabled(timeout=240000)
                expect(cache_page.locator("#nativeLargeRun")).to_be_enabled(timeout=30000)
                assert len(cache_submits) == 3 and faults["status"] >= 2 and faults["result"] >= 2
                expect(cache_page.locator("#privateNativeRecovery")).to_be_hidden()
                cache_page.unroute(status_pattern, interrupt_once)
                cache_page.unroute(result_pattern, interrupt_once)
                with gateway.lock:
                    assert gateway.current is None

                # Exhaust the automatic status retries, then recover the
                # previously submitted task without resending any project.
                stopped_requests = []
                def interrupt_status(route):
                    stopped_requests.append(route.request.url)
                    route.abort("failed")
                cache_page.route(status_pattern, interrupt_status)
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#privateNativeRecovery")).to_be_visible(timeout=60000)
                expect(cache_page.locator("#privateNativeRecover")).to_be_enabled()
                assert len(cache_submits) == 4 and len(stopped_requests) == 5
                cache_page.unroute(status_pattern, interrupt_status)
                with cache_page.expect_download(timeout=240000) as recovered_download:
                    cache_page.locator("#privateNativeRecover").click()
                with zipfile.ZipFile(recovered_download.value.path()) as recovered_zip:
                    recovered_text = subprocess.check_output(["pdftotext", "-", "-"], input=recovered_zip.read("main.pdf")).decode("utf-8")
                    assert "RHMathPrivateCacheProbe" in recovered_text
                expect(cache_page.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                assert len(cache_submits) == 4
                assert containers() == before
                with gateway.lock:
                    assert gateway.current is None
                print("PASS private native network interruption, bounded retry and same-job recovery", flush=True)

                # Persist before upload, survive refresh and close, and do not
                # store the credential or manuscript. A second page must honor
                # the same-origin exclusive Web Lock.
                stopped_requests.clear()
                cache_page.route(status_pattern, interrupt_status)
                cache_page.locator("#nativeLargeRun").click()
                expect(cache_page.locator("#privateNativeRecovery")).to_be_visible(timeout=60000)
                expect(cache_page.locator("#privateNativeRecover")).to_be_enabled()
                assert len(cache_submits) == 5 and len(stopped_requests) == 5
                cache_page.unroute(status_pattern, interrupt_status)
                journal = cache_page.evaluate("JSON.parse(localStorage.getItem('rhmath-private-task-v1'))")
                assert set(journal) == {"schema", "jobId", "createdAt", "releaseOnly", "expected"}
                assert set(journal["expected"]) == {"main", "engine", "projectSha256"}
                assert TOKEN not in json.dumps(journal) and not journal["releaseOnly"]
                cache_page.reload(wait_until="domcontentloaded")
                expect(cache_page.locator("#privateNativeRecovery")).to_be_visible(timeout=30000)
                expect(cache_page.locator("#privateNativeToken")).to_have_value("")
                expect(cache_page.locator("#privateNativeRecoveryInfo")).to_contain_text(journal["jobId"])

                resumed = context.new_page()
                resumed.on("request", lambda req: cache_submits.append(req.url)
                           if req.url.endswith(PREFIX + "submit") else None)
                resumed.goto(origin+"/latex.html", wait_until="domcontentloaded")
                expect(resumed.locator("#privateNativeRecovery")).to_be_visible(timeout=30000)
                resumed.locator("#privateNativeToken").fill(TOKEN)
                cache_page.evaluate("""() => {
                  window.journalHeld = false;
                  window.journalDone = navigator.locks.request('rhmath-private-task-v1', async () => {
                    window.journalHeld = true;
                    await new Promise(resolve => window.releaseJournal = resolve);
                  });
                }""")
                cache_page.wait_for_function("window.journalHeld === true")
                resumed.locator("#privateNativeRecover").click()
                expect(resumed.locator("#privateNativeInfo")).to_contain_text("其他标签页正在操作", timeout=10000)
                # Closing the owner page releases the browser lock.
                cache_page.close()
                expect(resumed.locator("#privateNativeRecover")).to_be_enabled()
                with resumed.expect_download(timeout=240000) as resumed_download:
                    resumed.locator("#privateNativeRecover").click()
                with zipfile.ZipFile(resumed_download.value.path()) as resumed_zip:
                    resumed_text = subprocess.check_output(["pdftotext", "-", "-"], input=resumed_zip.read("main.pdf")).decode("utf-8")
                    assert "RHMathPrivateCacheProbe" in resumed_text
                expect(resumed.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                assert resumed.evaluate("localStorage.getItem('rhmath-private-task-v1')") is None
                assert len(cache_submits) == 5
                resumed.close()
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                print("PASS persistent task journal survives refresh and close, exclusive lock and verified download", flush=True)

                # Real staged upload: retain first 1 MiB, fail the next chunk
                # five times, reload and reselect the exact same ZIP.
                chunk_page = context.new_page()
                chunk_page.on("dialog", lambda dialog: dialog.accept())
                chunk_page.goto(origin+"/latex.html", wait_until="domcontentloaded")
                expect(chunk_page.locator("#privateNativeChunks")).to_be_enabled(timeout=30000)
                chunk_page.locator("#privateNativeToken").fill(TOKEN)
                chunk_page.locator("#privateNativeChunks").check()
                chunk_page.locator("#nativeLargeZip").evaluate(
                    "(node)=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
                chunk_payload = io.BytesIO()
                with zipfile.ZipFile(chunk_payload, "w", zipfile.ZIP_STORED) as z:
                    z.writestr("main.tex", r"\documentclass{article}\begin{document}RHMathChunkResumeProbe\end{document}")
                    z.writestr("assets/notes.txt", b"A" * (2*1024*1024))
                chunk_bytes = chunk_payload.getvalue()
                chunk_page.locator("#nativeLargeZip").set_input_files(
                    {"name":"chunk.zip","mimeType":"application/zip","buffer":chunk_bytes})
                chunk_actions = []
                def observe_chunk(req):
                    if PREFIX in req.url and req.method == "POST":
                        chunk_actions.append((req.url.rsplit("/",1)[-1],req.headers.get("x-rhmath-offset")))
                chunk_page.on("request", observe_chunk)
                def stop_after_first(route):
                    if route.request.headers.get("x-rhmath-offset") == "0":
                        route.continue_()
                    else:
                        route.abort("failed")
                chunk_pattern = "**/rhmath-private-native/upload-chunk"
                chunk_page.route(chunk_pattern, stop_after_first)
                chunk_page.locator("#nativeLargeRun").click()
                expect(chunk_page.locator("#privateNativeRecovery")).to_be_visible(timeout=90000)
                expect(chunk_page.locator("#privateNativeRecover")).to_be_enabled()
                with gateway.lock:
                    assert gateway.current is None
                    assert len(gateway.upload.data) == 1024*1024
                assert chunk_actions.count(("upload-start",None)) == 1
                assert chunk_actions.count(("upload-chunk","0")) == 1
                assert chunk_actions.count(("upload-chunk",str(1024*1024))) == 5
                chunk_page.unroute(chunk_pattern, stop_after_first)
                chunk_journal = chunk_page.evaluate("JSON.parse(localStorage.getItem('rhmath-private-task-v1'))")
                assert set(chunk_journal["upload"]) == {"size","sha256"}
                assert chunk_journal["upload"]["size"] == len(chunk_bytes)
                chunk_page.reload(wait_until="domcontentloaded")
                expect(chunk_page.locator("#privateNativeUploadResume")).to_be_visible(timeout=30000)
                expect(chunk_page.locator("#privateNativeToken")).to_have_value("")
                chunk_page.locator("#privateNativeToken").fill(TOKEN)
                wrong_zip = bytearray(chunk_bytes)
                wrong_zip[-1] ^= 1
                chunk_page.locator("#privateNativeResumeZip").set_input_files(
                    {"name":"wrong.zip","mimeType":"application/zip","buffer":bytes(wrong_zip)})
                chunk_page.locator("#privateNativeRecover").click()
                expect(chunk_page.locator("#privateNativeInfo")).to_contain_text("不完全一致",timeout=30000)
                expect(chunk_page.locator("#privateNativeRecover")).to_be_enabled()
                assert chunk_actions.count(("upload-chunk",str(1024*1024))) == 5
                chunk_page.locator("#privateNativeResumeZip").set_input_files(
                    {"name":"chunk.zip","mimeType":"application/zip","buffer":chunk_bytes})
                with chunk_page.expect_download(timeout=240000) as chunk_download:
                    chunk_page.locator("#privateNativeRecover").click()
                with zipfile.ZipFile(chunk_download.value.path()) as result_zip:
                    result_text = subprocess.check_output(["pdftotext","-","-"],input=result_zip.read("main.pdf")).decode("utf-8")
                    assert "RHMathChunkResumeProbe" in result_text
                expect(chunk_page.locator("#privateNativeRecovery")).to_be_hidden(timeout=30000)
                assert chunk_actions.count(("upload-start",None)) == 1
                assert chunk_actions.count(("upload-chunk","0")) == 1
                assert chunk_actions.count(("upload-chunk",str(1024*1024))) == 6
                assert chunk_actions.count(("upload-commit",None)) == 1
                assert not any(a=="submit" for a,_ in chunk_actions)
                with gateway.lock:
                    assert gateway.current is None and gateway.upload is None
                assert containers() == before
                chunk_page.close()
                print("PASS real staged upload, failed chunk retries, reload, wrong ZIP rejection and exact-offset resume",flush=True)

                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                print("PASS private exact-input cache avoids upload and invalidates on service identity change", flush=True)

                page.locator("#clearFiles").click()
                expect(page.locator("#nativeChapterPdf")).to_be_disabled()

                # Confined synthetic fixture: wait for a real running container
                # and actual TeX log, then cancel via the browser.
                page.locator("#nativeEngine").select_option("pdflatex")
                page.locator("#source").fill(r"\documentclass{article}\begin{document}\loop\typeout{PrivateTLSLiveMarker}\iftrue\repeat\end{document}")
                page.locator("#privateNativeRun").click()
                expect(page.locator("#privateNativeCancel")).to_be_enabled(timeout=30000)
                deadline = time.monotonic() + 45
                while time.monotonic() < deadline and not (containers(True)-before):
                    time.sleep(.2)
                assert len(containers(True)-before) == 1
                expect(page.locator("#privateNativeLog")).to_contain_text("PrivateTLSLiveMarker",timeout=90000)
                page.locator("#privateNativeCancel").click()
                expect(page.locator("#privateNativeInfo")).to_contain_text("服务已确认取消",timeout=60000)
                expect(page.locator("#privateNativeRun")).to_be_enabled(timeout=10000)
                assert containers() == before
                with gateway.lock:
                    assert gateway.current is None
                print("PASS real HTTPS running container cancellation and release", flush=True)
                # Repeat cancellation through the new chapter-specific route.
                page.locator("#extras").set_input_files([
                    {"name": "loop.tex", "mimeType": "text/plain",
                     "buffer": br"\loop\typeout{PrivateChapterLiveMarker}\iftrue\repeat"},
                ])
                page.locator("#source").fill("\n".join([r"\documentclass{book}",
                    r"\begin{document}", r"\include{loop}", r"\end{document}"]))
                page.locator("#nativeChapterPath").fill("loop")
                page.locator("#privateChapterRun").click()
                expect(page.locator("#privateNativeCancel")).to_be_enabled(timeout=30000)
                expect(page.locator("#privateNativeLog")).to_contain_text("PrivateChapterLiveMarker", timeout=90000)
                assert len(containers(True)-before) == 1
                page.locator("#privateNativeCancel").click()
                expect(page.locator("#nativeChapterInfo")).to_contain_text("服务已确认取消", timeout=60000)
                expect(page.locator("#privateChapterRun")).to_be_enabled(timeout=10000)
                expect(page.locator("#nativeChapterPdf")).to_be_disabled()
                expect(page.locator("#nativeChapterArchive")).to_be_disabled()
                with gateway.lock:
                    assert gateway.current is None
                assert containers() == before
                print("PASS real HTTPS chapter cancellation and release", flush=True)

                browser.close()
    finally:
        gateway.shutdown()
        gateway.stop_jobs()
        gateway.server_close()
        thread.join(5)
        if nginx:
            nginx.terminate()
            nginx.wait(timeout=10)
    assert containers() == before


if __name__ == "__main__":
    main()
