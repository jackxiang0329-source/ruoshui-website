"""Loopback HTTP contract for local publication acceptance (not a host firewall)."""
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class RejectRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Redirect forbidden in local publication acceptance")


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
        return isinstance(url, str) and url.startswith(self.origin + "/")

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

        context.on("request", observe)
        context.route("**/*", route)

    def verify(self):
        if self.blocked:
            raise ValueError(f"Unexpected external HTTP request attempts: {self.blocked}")
