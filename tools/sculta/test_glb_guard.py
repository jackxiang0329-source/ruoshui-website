import json
from pathlib import Path
import struct
import tempfile
import unittest
from glb_guard import inspect_glb


def pack(doc, binary=b'\0'*4):
    body = json.dumps(doc).encode()
    body += b' ' * (-len(body) % 4)
    binary += b'\0' * (-len(binary) % 4)
    chunks = struct.pack('<I4s', len(body), b'JSON') + body + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    return struct.pack('<4sII', b'glTF', 2, 12+len(chunks)) + chunks


def tetrahedron():
    positions = struct.pack('<12f', 0,0,0, 1,0,0, 0,1,0, 0,0,1)
    indices = struct.pack('<12H', 0,2,1, 0,1,3, 0,3,2, 1,2,3)
    doc = {'asset': {'version':'2.0'}, 'scene':0, 'scenes':[{'nodes':[0]}], 'nodes':[{'mesh':0}], 'meshes':[{'primitives':[{'attributes':{'POSITION':0},'indices':1}]}], 'buffers':[{'byteLength':72}], 'bufferViews':[{'buffer':0,'byteLength':48,'target':34962},{'buffer':0,'byteOffset':48,'byteLength':24,'target':34963}], 'accessors':[{'bufferView':0,'componentType':5126,'count':4,'type':'VEC3','min':[0,0,0],'max':[1,1,1]},{'bufferView':1,'componentType':5123,'count':12,'type':'SCALAR'}]}
    return pack(doc,positions+indices)


class GuardTests(unittest.TestCase):
    def test_real_fixture_structure(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'model.glb'
            p.write_bytes(tetrahedron())
            self.assertEqual(inspect_glb(p), {'meshes':1,'bytes':p.stat().st_size})

    def test_rejections(self):
        valid = {'asset':{'version':'2.0'},'meshes':[{}],'buffers':[{'byteLength':4}],'bufferViews':[{'buffer':0,'byteLength':4}]}
        cases = [b'', tetrahedron()[:-1], pack({**valid,'asset':None}), pack({**valid,'meshes':[]}), pack({**valid,'buffers':[]}), pack({**valid,'buffers':[{'byteLength':5}]}), pack({**valid,'buffers':[{'byteLength':4,'uri':'../secret.bin'}]}), pack({**valid,'images':[{'uri':'https://example.com/a.png'}]}), pack({**valid,'images':[None]}), pack({**valid,'bufferViews':[{'buffer':0,'byteOffset':3,'byteLength':4}]}), pack({**valid,'bufferViews':[{'buffer':0,'byteLength':True}]}), pack({**valid,'bufferViews':{}})]
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'model.glb'
            for i, raw in enumerate(cases):
                with self.subTest(case=i):
                    p.write_bytes(raw)
                    with self.assertRaises(ValueError):
                        inspect_glb(p)


if __name__ == '__main__':
    unittest.main()
