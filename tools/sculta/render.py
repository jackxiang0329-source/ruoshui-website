"""Offline Sculta GLB to Blender PNG handoff; no network service."""
import argparse
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

LIMIT = 32 * 1024 * 1024
PNG = b'\x89PNG\r\n\x1a\n'


def inspect_glb(path):
    path = Path(path)
    if path.suffix.lower() != '.glb' or not 20 <= path.stat().st_size <= LIMIT:
        raise ValueError('Expected GLB of at most 32 MiB')
    raw = path.read_bytes()
    magic, version, total = struct.unpack_from('<4sII', raw)
    if (magic, version, total) != (b'glTF', 2, len(raw)):
        raise ValueError('Invalid GLB 2.0 header')
    offset, chunks = 12, []
    while offset < len(raw):
        if offset + 8 > len(raw):
            raise ValueError('Truncated chunk header')
        length, kind = struct.unpack_from('<I4s', raw, offset)
        offset += 8
        if length % 4 or offset + length > len(raw):
            raise ValueError('Invalid chunk length')
        chunks.append((kind, raw[offset:offset + length]))
        offset += length
    if not chunks or chunks[0][0] != b'JSON' or len(chunks) > 2 or (len(chunks) == 2 and chunks[1][0] != b'BIN\x00'):
        raise ValueError('Expected JSON and optional BIN chunk')
    doc = json.loads(chunks[0][1])
    if not isinstance(doc, dict) or doc.get('asset', {}).get('version') != '2.0' or not doc.get('meshes'):
        raise ValueError('Expected a glTF 2.0 mesh')
    for key in ('buffers', 'images'):
        for entry in doc.get(key, []):
            if 'uri' in entry:
                raise ValueError('External or URI-based resources are not accepted')
    return {'meshes': len(doc['meshes']), 'bytes': len(raw)}


def render(source, output, size, samples):
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type == 'MESH']
    points = [o.matrix_world @ Vector(p) for o in objects for p in o.bound_box]
    if not points or any(not math.isfinite(x) for p in points for x in p):
        raise ValueError('No finite mesh bounds')
    lo = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    hi = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    center, span = (lo + hi) / 2, (hi - lo).length
    if not 1e-8 <= span <= 1e6:
        raise ValueError('Unsupported model scale')
    def aim(obj, direction):
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    camera = bpy.data.objects.new('Studio camera', bpy.data.cameras.new('Studio camera'))
    scene.collection.objects.link(camera)
    camera.location = center + Vector((2, -3, 2)) * span
    aim(camera, center - camera.location)
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = span * 1.25
    camera.data.clip_start = span * 0.001
    camera.data.clip_end = span * 20
    scene.camera = camera
    for name, offset, power in [('Key', (2, -3, 4), 900), ('Fill', (-3, -1, 2), 450), ('Rim', (1, 3, 3), 700)]:
        lamp = bpy.data.objects.new(name, bpy.data.lights.new(name, 'AREA'))
        scene.collection.objects.link(lamp)
        lamp.location = center + Vector(offset) * span
        aim(lamp, center - lamp.location)
        lamp.data.energy = power * span ** 2
        lamp.data.shape = 'DISK'
        lamp.data.size = span * 2
    scene.world = bpy.data.worlds.new('Studio world')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.18, 0.18, 0.18, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    inside = '--' in args
    if inside:
        args = args[args.index('--') + 1:]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path, nargs='?')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--blender', default='blender')
    parser.add_argument('--size', type=int, choices=range(256, 2049), metavar='256..2048', default=1024)
    parser.add_argument('--samples', type=int, choices=range(8, 129), metavar='8..128', default=32)
    a = parser.parse_args(args)
    source = a.source.resolve(strict=True)
    info = inspect_glb(source)
    if a.check:
        print(json.dumps(info)); return
    if a.output is None or a.output.suffix.lower() != '.png':
        parser.error('Specify a new .png output')
    output = a.output.resolve()
    if inside:
        render(source, output, a.size, a.samples); return
    if output.exists() or not output.parent.is_dir():
        parser.error('Output must be new and its directory must exist')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        target = Path(tmp) / 'render.png'
        subprocess.run([a.blender, '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', str(Path(__file__).resolve()), '--', str(source), str(target), '--size', str(a.size), '--samples', str(a.samples)], check=True, timeout=600)
        with target.open('rb') as stream:
            if stream.read(8) != PNG:
                raise ValueError('Blender did not produce a PNG')
        with target.open('rb') as src, output.open('xb') as dst:
            import shutil
            shutil.copyfileobj(src, dst)
    print(str(output))


if __name__ == '__main__':
    main()
