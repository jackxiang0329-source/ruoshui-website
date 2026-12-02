import hashlib
import io
import unittest
import zipfile
from native_upload import Upload, UploadConflict, CHUNK


def sha(data):
    return hashlib.sha256(data).hexdigest()


class UploadTests(unittest.TestCase):
    def test_real_zip_reassembly(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_STORED) as z:
            z.writestr('main.tex', r'\documentclass{article}\begin{document}Test\end{document}')
            z.writestr('assets/raw.bin', bytes(range(256)) * 8192)
        body = buf.getvalue()
        up = Upload('a'*32, 'xelatex', 'main.tex', len(body), sha(body), 22*CHUNK, now=0)
        self.assertEqual(up.status()['offset'], 0)
        with self.assertRaises(UploadConflict):
            up.finish()
        for offset in range(0, len(body), CHUNK):
            part = body[offset:offset+CHUNK]
            state = up.append(offset, part, sha(part), now=1)
            self.assertEqual(state['offset'], offset+len(part))
            self.assertEqual(up.append(offset, part, sha(part), now=2), state)
        self.assertEqual(up.finish(), body)
        with zipfile.ZipFile(io.BytesIO(up.finish())) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(z.read('assets/raw.bin'), bytes(range(256))*8192)

    def test_invalid_chunks_and_replay(self):
        body = b'PK\x03\x04' + b'x'*40
        up = Upload('a'*32, 'xelatex', 'main.tex', len(body), sha(body), 22*CHUNK, now=0)
        part = body[:20]
        for offset, data, digest in [(0, b'', sha(b'')), (-1, part, sha(part)), (0, part, '0'*64), (0, body+b'x', sha(body+b'x')), (0, b'x'*(CHUNK+1), sha(b'x'*(CHUNK+1)))]:
            with self.assertRaises(ValueError):
                up.append(offset, data, digest)
            self.assertEqual(up.status()['offset'], 0)
        with self.assertRaises(UploadConflict):
            up.append(1, part, sha(part))
        up.append(0, part, sha(part), now=1)
        with self.assertRaises(UploadConflict):
            up.append(0, b'y'*20, sha(b'y'*20))
        with self.assertRaises(UploadConflict):
            up.append(10, body[10:30], sha(body[10:30]))
        self.assertEqual(up.status()['offset'], 20)
        up.append(20, body[20:], sha(body[20:]))
        self.assertEqual(up.finish(), body)

    def test_integrity_and_identity(self):
        body = b'PK\x03\x04' + b'x'*40
        up = Upload('a'*32, 'xelatex', 'main.tex', len(body), '0'*64, 22*CHUNK)
        up.append(0, body, sha(body))
        with self.assertRaises(ValueError):
            up.finish()
        bad = b'x'*44
        up = Upload('a'*32, 'xelatex', 'main.tex', len(bad), sha(bad), 22*CHUNK)
        up.append(0, bad, sha(bad))
        with self.assertRaises(ValueError):
            up.finish()
        self.assertTrue(up.matches('xelatex', 'main.tex', len(bad), sha(bad)))
        self.assertFalse(up.matches('pdflatex', 'main.tex', len(bad), sha(bad)))
        self.assertFalse(up.matches('xelatex', 'other.tex', len(bad), sha(bad)))
        for size, digest in [(21, sha(body)), (22*CHUNK+1, sha(body)), (44, 'bad'), (44.0, sha(body))]:
            with self.assertRaises(ValueError):
                Upload('a'*32, 'xelatex', 'main.tex', size, digest, 22*CHUNK)

    def test_expiry(self):
        body = b'PK\x03\x04' + b'x'*40
        up = Upload('a'*32, 'xelatex', 'main.tex', len(body), sha(body), 22*CHUNK, now=0)
        self.assertFalse(up.expired(599))
        self.assertTrue(up.expired(600))
        up.append(0, body[:22], sha(body[:22]), now=500)
        self.assertFalse(up.expired(899))
        up.append(0, body[:22], sha(body[:22]), now=899)
        self.assertEqual(up.touched, 500)
        self.assertTrue(up.expired(900))


if __name__ == '__main__':
    unittest.main()
