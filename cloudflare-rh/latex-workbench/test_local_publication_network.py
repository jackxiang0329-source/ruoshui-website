import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.request import Request
from unittest.mock import Mock

from local_publication_network import LocalPublicationNetwork


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/ok")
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

    def test_real_loopback_and_redirect(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                net = LocalPublicationNetwork(f"http://127.0.0.1:{server.server_port}")
                with net.open(net.origin + "/ok", timeout=2) as response:
                    self.assertEqual(response.read(), b"local")
                with self.assertRaisesRegex(ValueError, "Redirect forbidden"):
                    net.open(net.origin + "/redirect", timeout=2)
            finally:
                server.shutdown()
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


if __name__ == "__main__":
    unittest.main()
