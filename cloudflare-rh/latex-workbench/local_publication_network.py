"""Loopback HTTP contract for local publication acceptance (not a host firewall)."""
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class RejectRedirect(HTTPRedirectHandler):
    def http_error_302(self, req, fp, code, msg, headers):
        # Refuse even same-origin and unsupported-scheme redirects; close the response.
        fp.close()
        raise ValueError("Redirect forbidden in local publication acceptance")

    http_error_301 = http_error_303 = http_error_307 = http_error_308 = http_error_302


class LocalPublicationNetwork:
    def __init__(self, origin):
        parts = urlsplit(origin)
        if (parts.scheme != "http" or parts.hostname != "127.0.0.1"
                or not parts.port or origin != f"http://127.0.0.1:{parts.port}"):
            raise ValueError("Expected explicit IPv4 loopback HTTP origin")
        self.origin = origin
        self.opener = build_opener(ProxyHandler({}), RejectRedirect())
        self.blocked = 0

    def allowed(self, url):
        if not isinstance(url, str) or not url.startswith(self.origin + "/"):
            return False
        if any(ord(ch) <= 32 or ord(ch) == 127 or ch == "\\" for ch in url):
            return False
        try:
            parts = urlsplit(url)
            return (parts.scheme == "http" and parts.netloc == urlsplit(self.origin).netloc
                    and parts.path.startswith("/") and "#" not in url)
        except ValueError:
            return False

    def open(self, request, **kwargs):
        target = request.full_url if isinstance(request, Request) else request
        if not self.allowed(target):
            raise ValueError("Non-loopback HTTP request forbidden")
        response = self.opener.open(request, **kwargs)
        if response.geturl() != target:
            response.close()
            raise ValueError("Unexpected response URL")
        return response

    def bind(self, context):
        def observe(request):
            if request.url.startswith(("http:", "https:")) and not self.allowed(request.url):
                self.blocked += 1

        def route(item):
            if self.allowed(item.request.url):
                item.continue_()
            else:
                item.abort()

        def websocket(item):
            # The publication fixture requires only HTTP; never connect to a WS server.
            self.blocked += 1
            item.close(code=1008, reason="Local publication WebSocket forbidden")

        context.on("request", observe)
        context.route("**/*", route)
        context.route_web_socket("**/*", websocket)

    def verify(self):
        if self.blocked:
            raise ValueError(f"Unexpected external HTTP or WebSocket attempts: {self.blocked}")
