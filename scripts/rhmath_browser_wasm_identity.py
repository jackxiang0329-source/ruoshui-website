"""CI-only passive Chromium response evidence; not WASM instance attestation."""
import hashlib
import unittest
from unittest.mock import Mock

TARGET = 'https://packages.siglum.org/releases/tl2026-0cc2592f50103429/wasm/busytex.wasm'
LIMIT = 128 * 1024 * 1024
MAGIC = b'\x00asm\x01\x00\x00\x00'


def verify_browser_wasm(responses, expected, overflow=False):
    if overflow or not 1 <= len(responses) <= 4:
        raise ValueError('Missing or excessive browser WASM responses')
    if not isinstance(expected, str) or len(expected) != 64 or any(c not in '0123456789abcdef' for c in expected):
        raise ValueError('Invalid pinned WASM digest')
    records = []
    for response in responses:
        if response.url != TARGET or response.status != 200 or response.request.redirected_from is not None:
            raise ValueError('Unexpected browser WASM response identity')
        headers = response.headers
        if 'content-range' in headers:
            raise ValueError('Partial browser WASM response')
        encoding = headers.get('content-encoding', 'identity').strip().lower()
        if encoding not in ('identity', 'gzip', 'br', 'deflate', 'zstd'):
            raise ValueError('Unexpected browser WASM encoding')
        length = headers.get('content-length')
        if length is not None and (not length.isascii() or not length.isdecimal() or len(length) > 9 or not 1 <= int(length) <= LIMIT):
            raise ValueError('Invalid browser WASM content length')
        # Playwright returns decoded body bytes; its body API is not streaming.
        body = response.body()
        if not isinstance(body, bytes) or not 8 <= len(body) <= LIMIT or body[:8] != MAGIC:
            raise ValueError('Invalid browser WASM body')
        if encoding == 'identity' and length is not None and len(body) != int(length):
            raise ValueError('Browser WASM content length mismatch')
        actual = hashlib.sha256(body).hexdigest()
        if actual != expected:
            raise ValueError('Browser WASM digest mismatch')
        records.append({'bytes': len(body), 'sha256': actual, 'encoding': encoding})
    return {'status': 'verified', 'responses': records, 'scope': 'observed Chromium HTTP response bodies; not compiled instance attestation'}


class Regression(unittest.TestCase):
    def setUp(self):
        self.expected = hashlib.sha256(MAGIC).hexdigest()

    def response(self, **changes):
        response = Mock(url=TARGET, status=200, headers={'content-length': '8'})
        response.request.redirected_from = None
        response.body.return_value = MAGIC
        for name, value in changes.items():
            setattr(response, name, value)
        return response

    def test_verified(self):
        for headers in ({}, {'content-length': '8'}, {'content-length': '20', 'content-encoding': 'gzip'}):
            with self.subTest(headers=headers):
                result = verify_browser_wasm([self.response(headers=headers)], self.expected)
                self.assertEqual(result['responses'][0]['sha256'], self.expected)

    def test_missing_or_excessive(self):
        for responses, overflow in (([], False), ([self.response()], True), ([self.response()] * 5, False)):
            with self.subTest(overflow=overflow, count=len(responses)), self.assertRaises(ValueError):
                verify_browser_wasm(responses, self.expected, overflow)

    def test_invalid_identity(self):
        for changes in ({'url': TARGET + '/other'}, {'status': 206}, {'status': 403}, {'headers': {'content-range': 'bytes 0-7/8'}}, {'headers': {'content-encoding': 'unknown'}}, {'headers': {'content-length': '9'}}, {'headers': {'content-length': '0'}}, {'headers': {'content-length': '８'}}, {'headers': {'content-length': '134217729'}}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                verify_browser_wasm([self.response(**changes)], self.expected)
        response = self.response()
        response.request.redirected_from = object()
        with self.assertRaises(ValueError):
            verify_browser_wasm([response], self.expected)

    def test_bad_body_or_digest(self):
        for body, expected in ((b'not-wasm', self.expected), (MAGIC+b'x', self.expected), (MAGIC, None), (MAGIC, '0'*64)):
            response = self.response(headers={})
            response.body.return_value = body
            with self.subTest(body=body, expected=expected), self.assertRaises(ValueError):
                verify_browser_wasm([response], expected)

    def test_all_responses_must_match(self):
        bad = self.response(headers={})
        bad.body.return_value = MAGIC+b'x'
        with self.assertRaises(ValueError):
            verify_browser_wasm([self.response(), bad], self.expected)

    def test_unavailable_body(self):
        response = self.response()
        response.body.side_effect = RuntimeError('body unavailable')
        with self.assertRaises(RuntimeError):
            verify_browser_wasm([response], self.expected)


if __name__ == '__main__':
    unittest.main()
