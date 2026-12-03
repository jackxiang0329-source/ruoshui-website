import base64
import json
import os
import subprocess
import sys
from pathlib import Path

worker = Path(__file__).with_name('plot_worker.py')
def call(task):
    env = dict(os.environ, OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1', MKL_NUM_THREADS='1')
    p = subprocess.run([sys.executable, '-I', '-B', str(worker)], input=json.dumps(task).encode(), capture_output=True, timeout=15, check=True, env=env)
    return json.loads(p.stdout)

def curve(expression):
    return {'op':'plot_function','expression':expression,'lower':-2,'upper':2}

for task, count in [(curve('sin(x)'),801),(curve('sqrt(x)'),401),({'op':'plot_surface','expression':'sin(x)*cos(y)','lower':-2,'upper':2,'yLower':-2,'yUpper':2},1681)]:
    out = call(task)
    assert out['engine'] == 'Matplotlib' and out['input'] == task, out
    assert out['result']['validSamples'] == count, out['result']['validSamples']
    image = base64.b64decode(out['result']['pngBase64'], validate=True)
    assert image.startswith(b'\x89PNG\r\n\x1a\n') and len(image) <= 512*1024
    print(task['op'], count, len(image))
for bad in [curve('__import__("os")'), curve('x.__class__'), curve('x^1000'), curve('sqrt(-1)'), curve('y'), {**curve('x'),'lower':2}, {**curve('x'),'code':'bad'}]:
    assert 'error' in call(bad), bad
print('10 Matplotlib subprocess cases passed')
