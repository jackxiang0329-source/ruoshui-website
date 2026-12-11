"""Real browser navigation against the actual Cloudflare public source tree.
No production access, artifact download or desktop execution. The local server
applies the relevant committed _headers rules; this is not deployed CDN proof.
"""
import argparse
import functools
import http.server
import pathlib
import threading
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path("cloudflare-rh/public"))
parser.add_argument("--output", type=pathlib.Path, required=True)
args = parser.parse_args()
root = args.root.resolve()
args.output.mkdir(parents=True, exist_ok=True)
rules = {}
current = None
for line in (root / "_headers").read_text(encoding="utf-8").splitlines():
    if line.startswith("/"):
        current = line.strip()
        rules[current] = {}
    elif current and line.startswith("  ") and ":" in line:
        name, value = line.strip().split(":", 1)
        rules[current][name] = value.strip()
route = "/disk-time-machine/"
for key in (route, route + "*"):
    policy = rules[key]["Content-Security-Policy"]
    assert "default-src 'none'" in policy and "style-src 'self'" in policy
    assert "form-action 'none'" in policy and "frame-ancestors 'none'" in policy
    assert "script-src" not in policy and "connect-src" not in policy
    assert rules[key]["Referrer-Policy"] == "no-referrer"

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        path = urlsplit(self.path).path
        merged = dict(rules["/*"])
        if path in ("/", "/index.html", "/research-hub.html"):
            merged.update(rules[path])
        elif path.startswith(route):
            merged.update(rules[route + "*"])
            if path in rules:
                merged.update(rules[path])
        elif path.startswith("/toolbox/"):
            merged.update(rules["/toolbox/*"])
        for name, value in merged.items():
            self.send_header(name, value)
        super().end_headers()

server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = "http://127.0.0.1:" + str(server.server_port)

def assert_landing(page):
    expect(page).to_have_url(origin + route)
    expect(page.get_by_role("heading", name="磁盘时光机", exact=True)).to_be_visible()
    expect(page.locator("a.primary")).to_have_attribute("href", "https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48789563909/artifacts/16525095519")
    expect(page.locator("body")).to_contain_text("未签名")
    expect(page.locator("body")).to_contain_text("不自动删除")
    assert page.locator("script, iframe, form, input[type=file]").count() == 0

def assert_policy(response):
    assert response is not None and response.status == 200
    assert response.headers["content-security-policy"] == rules[route]["Content-Security-Policy"]
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["cache-control"] == "no-cache"

def assert_styles(page):
    page.wait_for_load_state("load")
    assert page.locator("link[rel=stylesheet]").count() == 1
    assert page.evaluate("""() => {
      const link=document.querySelector("link[rel=stylesheet]");
      return link.sheet !== null && link.sheet.cssRules.length > 0 &&
        getComputedStyle(document.body).marginTop === "0px" &&
        getComputedStyle(document.querySelector("header")).display === "flex";
    }"""), "Stylesheet not applied: "+page.url
    assert page.locator("script, iframe, form, input[type=file]").count() == 0

def fit(page):
    page.wait_for_load_state("load")
    data = page.evaluate("""() => {
        const width = window.innerWidth;
        return {width, scrollWidth:document.documentElement.scrollWidth,
          overflowing:[...document.querySelectorAll("body *")].filter(e => {
            const r=e.getBoundingClientRect();
            return r.width>0 && (r.right>width+1 || r.left < -1);
          }).slice(0,20).map(e=>({tag:e.tagName,cls:String(e.className),right:Math.round(e.getBoundingClientRect().right),width:Math.round(e.getBoundingClientRect().width)}))};
    }""")
    assert data["scrollWidth"] <= data["width"] + 1, f"Horizontal overflow at {page.url}: {data}"

def run_case(browser, label, width, height, javascript=True):
    context = browser.new_context(viewport={"width":width,"height":height}, java_script_enabled=javascript, service_workers="block")
    blocked = []
    stylesheet_responses = []
    def guard(request_route):
        req = request_route.request
        if not req.url.startswith(origin + "/") or req.method not in ("GET","HEAD"):
            blocked.append((req.method,req.url))
            request_route.abort()
        else:
            request_route.continue_()
    context.route("**/*", guard)
    context.on("response", lambda res: stylesheet_responses.append((res.status,res.headers.get("content-type",""))) if res.url == origin+route+"style.css" else None)
    try:
        page = context.new_page()
        for start in ("/", "/research-hub.html", "/toolbox/"):
            response = page.goto(origin+start, wait_until="domcontentloaded")
            assert response.status == 200, start
            if javascript and start != "/toolbox/":
                page.locator("#rhUnifiedQuery").fill("磁盘时光机")
                link = page.locator('#rhUnifiedResults a[href="/disk-time-machine/"]')
                expect(link).to_have_count(1)
                expect(link).to_be_visible()
            else:
                link = page.locator('a[href="/disk-time-machine/"]')
                expect(link).to_have_count(1)
            link.click()
            assert_landing(page)
            assert_styles(page)
            fit(page)
        response = page.goto(origin+route, wait_until="load")
        assert_policy(response)
        assert_landing(page)
        page.locator("details summary").click()
        expect(page.locator("details code")).to_have_count(2)
        expect(page.locator("details code").nth(0)).to_have_text("72d6ab769dbd558063a1b990bde2e0e7c1e142f45c16b6ca933fa81502f99b88")
        expect(page.locator("details code").nth(1)).to_have_text("0182d39a92fb2f51a58ff214987b5d9c2707631ef4b190e11c9dbbf48afc0f57")
        expect(page.locator("details code").nth(0)).to_be_visible()
        expect(page.locator("details code").nth(1)).to_be_visible()
        fit(page)
        page.screenshot(path=str(args.output/(label+"-download.png")),full_page=True)
        expect(page.locator("body")).to_contain_text("不要使用本页校验值核验其他构建")
        with page.expect_navigation(wait_until="load") as guide_nav:
            page.get_by_role("link", name="首次使用与验收").click()
        assert_policy(guide_nav.value)
        assert_styles(page)
        expect(page.locator("body")).to_contain_text("不要使用本页校验值核验其他构建")
        expect(page).to_have_url(origin+route+"acceptance.html")
        expect(page.get_by_role("heading",name="首次使用与验收",exact=True)).to_be_visible()
        fit(page)
        page.screenshot(path=str(args.output/(label+"-guide.png")),full_page=True)
        page.get_by_role("link",name="返回磁盘时光机").click()
        # The guide's existing relative index link resolves to index.html on this server.
        expect(page.get_by_role("heading",name="磁盘时光机",exact=True)).to_be_visible()
        page.locator("header a.brand").click()
        expect(page).to_have_url(origin+"/")
        assert stylesheet_responses and all(status == 200 and mime.startswith("text/css") for status,mime in stylesheet_responses), stylesheet_responses
        assert not blocked, blocked
        print("PASS:",label,"three entrances, search when enabled, local CSP, guide and no horizontal overflow",flush=True)
    except Exception:
        if not page.is_closed():
            try:
                page.screenshot(path=str(args.output/(label+"-failure.png")),full_page=True,timeout=5000)
            except Exception as screenshot_error:
                print("Failure screenshot unavailable:",screenshot_error,flush=True)
        raise
    finally:
        context.close()

failures = []
try:
    with sync_playwright() as p:
        for engine, cases in (
            (p.chromium, [("chromium-desktop",1280,900,True),
                          ("chromium-mobile",390,844,True),
                          ("chromium-narrow-no-js",320,720,False)]),
            (p.webkit, [("webkit-mobile",390,844,True),
                        ("webkit-narrow-no-js",320,720,False)]),
        ):
            browser = None
            try:
                browser = engine.launch()
                for case in cases:
                    try:
                        run_case(browser,*case)
                    except Exception as error:
                        failures.append(case[0])
                        print("FAIL:",case[0],str(error),flush=True)
            except Exception as error:
                failures.append(engine.name+" launch/cleanup")
                print("FAIL:",engine.name,str(error),flush=True)
            finally:
                if browser is not None:
                    browser.close()
finally:
    server.shutdown()
    server.server_close()
assert not failures, "Browser acceptance failed: "+", ".join(failures)
