import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.request import Request
from unittest.mock import Mock

from local_publication_network import LocalPublicationNetwork


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.visits.append(self.path)
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/ok")
            self.end_headers()
            return
        if self.path == "/redirect-other":
            self.send_response(307)
            self.send_header("Location", self.server.redirect_target)
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"local")


class NetworkTests(unittest.TestCase):
    def test_origins(self):
        for bad in ("https://127.0.0.1:4173", "http://localhost:4173",
                    "http://127.0.0.1", "http://127.0.0.1:4173/path",
                    "http://127.0.0.1:4173@external.example", "http://127.0.0.1:4173?x"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                LocalPublicationNetwork(bad)
        net = LocalPublicationNetwork("http://127.0.0.1:4173")
        self.assertTrue(net.allowed(net.origin + "/path"))
        for bad in ("https://127.0.0.1:4173/path", "http://127.0.0.1:4174/path",
                    "http://127.0.0.1:4173@external.example/path",
                    "http://127.0.0.1:4173.external.example/path", "file:///tmp/a"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                net.open(Request(bad), timeout=1)

    def test_url_syntax(self):
        net = LocalPublicationNetwork("http://127.0.0.1:4173")
        for suffix in ("/x#fragment", "/x#", "/x y", "/x\n", "/x\t", "/x\\other", "/x\x7f"):
            with self.subTest(suffix=suffix):
                self.assertFalse(net.allowed(net.origin + suffix))
                with self.assertRaises(ValueError):
                    net.open(net.origin + suffix)
        self.assertTrue(net.allowed(net.origin + "/x%20y?name=ctexbook.cls"))

    def test_real_loopback_and_redirect(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, ThreadingHTTPServer(("127.0.0.1", 0), Handler) as other:
            server.visits = []
            other.visits = []
            server.redirect_target = f"http://127.0.0.1:{other.server_port}/never"
            threads = [Thread(target=item.serve_forever, daemon=True) for item in (server, other)]
            for thread in threads:
                thread.start()
            try:
                net = LocalPublicationNetwork(f"http://127.0.0.1:{server.server_port}")
                with net.open(net.origin + "/ok", timeout=2) as response:
                    self.assertEqual(response.read(), b"local")
                for path in ("/redirect", "/redirect-other"):
                    with self.assertRaisesRegex(ValueError, "Redirect forbidden"):
                        net.open(net.origin + path, timeout=2)
                self.assertEqual(server.visits, ["/ok", "/redirect", "/redirect-other"])
                self.assertEqual(other.visits, [])
            finally:
                for item in (server, other):
                    item.shutdown()
                for thread in threads:
                    thread.join()

    def test_browser_attempt_observation(self):
        net = LocalPublicationNetwork("http://127.0.0.1:4173")
        context = Mock()
        net.bind(context)
        observe = context.on.call_args.args[1]
        route = context.route.call_args.args[1]
        local = Mock()
        local.request.url = net.origin + "/ok"
        observe(local.request)
        route(local)
        local.continue_.assert_called_once()
        net.verify()
        external = Mock()
        external.request.url = "https://external.example/path"
        observe(external.request)
        route(external)
        external.abort.assert_called_once()
        with self.assertRaisesRegex(ValueError, "attempts: 1"):
            net.verify()
        websocket = context.route_web_socket.call_args.args[1]
        ws = Mock()
        websocket(ws)
        ws.close.assert_called_once_with(code=1008, reason="Local publication WebSocket forbidden")
        ws.connect_to_server.assert_not_called()
        with self.assertRaisesRegex(ValueError, "attempts: 2"):
            net.verify()


if __name__ == "__main__":
    unittest.main()
