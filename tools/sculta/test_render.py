import json
from pathlib import Path
import struct
import tempfile
import unittest
from render import inspect_glb


def glb(doc):
    body = json.dumps(doc).encode()
    body += b' ' * (-len(body) % 4)
    return struct.pack('<4sIII4s', b'glTF', 2, 20 + len(body), len(body), b'JSON') + body


class PreflightTests(unittest.TestCase):
    def test_inputs(self):
        valid = {'asset': {'version': '2.0'}, 'meshes': [{}]}
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'model.glb'
            path.write_bytes(glb(valid))
            self.assertEqual(inspect_glb(path)['meshes'], 1)
            for raw in [b'', glb(valid)[:-1], glb({'asset': {'version': '2.0'}}), glb({**valid, 'images': [{'uri': 'https://example.com/a.png'}]}), glb({**valid, 'buffers': [{'uri': '../secret.bin'}]})]:
                with self.subTest(raw=raw[:20]):
                    path.write_bytes(raw)
                    with self.assertRaises(ValueError):
                        inspect_glb(path)


if __name__ == '__main__':
    unittest.main()
