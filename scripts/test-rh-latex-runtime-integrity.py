"""无网络回归：仅加载主站探针的独立读回函数，避免启动浏览器。"""
import ast
import hashlib
import io
from pathlib import Path
import unittest
from unittest.mock import Mock
from urllib.request import Request, HTTPRedirectHandler

SOURCE = Path(__file__).with_name('test-rh-latex-sdk-probe.py')
TREE = ast.parse(SOURCE.read_text(encoding='utf-8'))
FUNCTION = next(n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name == 'remote_runtime_identity')
WASM = b'\x00asm\x01\x00\x00\x00'
RELEASE = 'tl2026-0cc2592f50103429'
TARGET = 'https://packages.siglum.org/releases/' + RELEASE + '/wasm/busytex.wasm'


class Response(io.BytesIO):
    def __init__(self, body=WASM, headers=None, status=200, url=TARGET):
        super().__init__(body)
        self.headers = {} if headers is None else headers
        self.status = status
        self.url = url

    def geturl(self):
        return self.url


class Integrity(unittest.TestCase):
    def setUp(self):
        self.opener = Mock()
        namespace = dict(hashlib=hashlib, Request=Request, HTTPRedirectHandler=HTTPRedirectHandler,
                         build_opener=Mock(return_value=self.opener))
        exec(compile(ast.Module(body=[FUNCTION], type_ignores=[]), str(SOURCE), 'exec'), namespace)
        self.verify = namespace['remote_runtime_identity']
        self.local = dict(release=RELEASE, upstreamManifestSha256='a'*64,
                          upstreamWasmSha256=hashlib.sha256(WASM).hexdigest())

    def test_verified(self):
        for headers in ({}, {'Content-Length':'8'}, {'Content-Encoding':'identity'}):
            with self.subTest(headers=headers):
                self.opener.open.return_value = Response(headers=headers)
                self.assertEqual(self.verify(self.local)['status'], 'verified')
                self.assertTrue(self.opener.open.return_value.closed)

    def test_bad_manifest(self):
        for digest in (None, '', 'g'*64, 123, 'A'*64):
            with self.subTest(digest=digest), self.assertRaises(ValueError):
                self.verify(dict(self.local, upstreamWasmSha256=digest))
        self.opener.open.assert_not_called()

    def test_bad_release(self):
        with self.assertRaises(ValueError):
            self.verify(dict(self.local, release='other'))
        self.opener.open.assert_not_called()

    def test_bad_response(self):
        for response in (Response(status=206), Response(status=403), Response(url=TARGET+'/other'),
                         Response(headers={'Content-Range':'bytes 0-7/8'}),
                         Response(headers={'Content-Encoding':'gzip'}),
                         Response(headers={'Content-Length':'9'}), Response(headers={'Content-Length':'7'}),
                         Response(headers={'Content-Length':'８'}), Response(headers={'Content-Length':'8, 8'}),
                         Response(headers={'Content-Length':'134217729'}), Response(body=WASM+b'x'),
                         Response(body=b'not-wasm')):
            with self.subTest(headers=response.headers, status=response.status), self.assertRaises(ValueError):
                self.opener.open.return_value = response
                self.verify(self.local)
            self.assertTrue(response.closed)

    def test_transport_failure(self):
        self.opener.open.side_effect = TimeoutError('fixture timeout')
        with self.assertRaises(TimeoutError):
            self.verify(self.local)


if __name__ == '__main__':
    unittest.main()
