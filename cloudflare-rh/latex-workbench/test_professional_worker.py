import base64
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

worker = Path(__file__).with_name('professional_worker.py')

def call(task):
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / 'result.json'
        subprocess.run([sys.executable, '-I', '-B', str(worker), str(dest)], input=json.dumps(task).encode(), timeout=50, check=True, env=dict(os.environ, OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return json.loads(dest.read_text())

def encoded(data):
    return base64.b64encode(data).decode()

p = call({'op':'pandoc','source':'markdown','target':'latex','data':encoded('# 中文\n\n$x^2$\n'.encode())})
assert p['engine'] == 'Pandoc' and b'x^2' in base64.b64decode(p['data']), p
p = call({'op':'pandoc','source':'html','target':'markdown','data':encoded(b'<h1>Title</h1><p>Body</p>')})
assert p['engine'] == 'Pandoc' and b'Title' in base64.b64decode(p['data']) and b'Body' in base64.b64decode(p['data']), p
p = call({'op':'plotly','x':[0,1,2],'y':[0,1,4],'kind':'line'})
assert p['engine'] == 'Plotly' and b'Plotly.newPlot' in base64.b64decode(p['data']) and len(base64.b64decode(p['data'])) > 1000000
for task in [
    {'op':'plotly','x':[0,1],'y':[1],'kind':'line'},
    {'op':'plotly','x':[0,1],'y':[1,2],'kind':'line','code':'bad'},
    {'op':'sage','matrix':[[True]]},
    {'op':'lean','operator':'import','a':1,'b':2,'c':3},
    {'op':'pandoc','source':'markdown','target':'exe','data':'eA=='},
    {'op':'mineru','format':'pdf','data':'eA=='},
    {'op':'paddleocr','format':'png','data':'eA=='},
]:
    assert 'error' in call(task), task
print('3 real conversion/plot cases and 7 rejection cases passed')
