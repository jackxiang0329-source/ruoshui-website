"""Real Blender smoke test. Requires Blender and Pillow; never mocks bpy."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from PIL import Image
from test_glb_guard import tetrahedron

p = argparse.ArgumentParser()
p.add_argument('--output-dir', required=True, type=Path)
p.add_argument('--blender', default='blender')
args = p.parse_args()
root = args.output_dir.resolve()
root.mkdir(parents=True, exist_ok=True)
source = root/'tetrahedron.glb'
image = root/'studio.png'
source.write_bytes(tetrahedron())
version = subprocess.run([args.blender,'--version'],check=True,capture_output=True,text=True).stdout.splitlines()[0]
subprocess.run([sys.executable,str(Path(__file__).with_name('render.py')),str(source),str(image),'--blender',args.blender,'--size','256','--samples','8'],check=True,timeout=660)
with Image.open(image) as im:
    im.load()
    assert im.size == (256,256) and im.format == 'PNG', 'Invalid render dimensions or format'
    extrema = im.convert('RGB').getextrema()
    assert max(hi-lo for lo,hi in extrema) >= 15, 'Render is nearly uniform'
report = {'blender':version,'fixture':'tetrahedron','size':[256,256],'samples':8,'channel_extrema':extrema}
(root/'report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
