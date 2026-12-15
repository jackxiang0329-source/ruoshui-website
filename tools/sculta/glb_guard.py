"""Bounded structural preflight for trusted, self-contained GLB 2.0 meshes."""
import json
from pathlib import Path
import struct

LIMIT = 32 * 1024 * 1024


def inspect_glb(path):
    path = Path(path)
    if path.suffix.lower() != '.glb' or not 20 <= path.stat().st_size <= LIMIT:
        raise ValueError('Expected GLB of at most 32 MiB')
    raw = path.read_bytes()
    if len(raw) > LIMIT:
        raise ValueError('GLB exceeds limit')
    magic, version, total = struct.unpack_from('<4sII', raw)
    if (magic, version, total) != (b'glTF', 2, len(raw)):
        raise ValueError('Invalid GLB 2.0 header')
    offset, chunks = 12, []
    while offset < len(raw):
        if offset + 8 > len(raw) or len(chunks) >= 2:
            raise ValueError('Invalid chunk count or header')
        length, kind = struct.unpack_from('<I4s', raw, offset)
        offset += 8
        if length % 4 or offset + length > len(raw):
            raise ValueError('Invalid chunk length')
        chunks.append((kind, raw[offset:offset + length]))
        offset += length
    if not chunks or chunks[0][0] != b'JSON' or (len(chunks) == 2 and chunks[1][0] != b'BIN\x00'):
        raise ValueError('Expected JSON and optional BIN chunk')
    def reject_constant(value):
        raise ValueError('Invalid JSON constant: ' + value)
    doc = json.loads(chunks[0][1], parse_constant=reject_constant)
    if not isinstance(doc, dict) or not isinstance(doc.get('asset'), dict) or doc['asset'].get('version') != '2.0':
        raise ValueError('Expected glTF 2.0 asset')
    def rows(key):
        entries = doc.get(key, [])
        if not isinstance(entries, list) or any(not isinstance(e, dict) for e in entries):
            raise ValueError('Invalid ' + key)
        return entries
    meshes, buffers, views = rows('meshes'), rows('buffers'), rows('bufferViews')
    if not meshes or len(meshes) > 1024 or len(buffers) != 1 or len(chunks) != 2:
        raise ValueError('Expected bounded mesh collection and one embedded buffer')
    for entry in buffers + rows('images'):
        if 'uri' in entry:
            raise ValueError('URI-based resources are not accepted')
    def integer(value):
        return type(value) is int and value >= 0
    n = buffers[0].get('byteLength')
    if not integer(n) or n == 0 or not n <= len(chunks[1][1]) <= n + 3:
        raise ValueError('Invalid embedded buffer length')
    for view in views:
        start, length = view.get('byteOffset', 0), view.get('byteLength')
        if view.get('buffer') != 0 or not integer(start) or not integer(length) or length == 0 or start + length > n:
            raise ValueError('Buffer view outside embedded data')
    return {'meshes': len(meshes), 'bytes': len(raw)}
