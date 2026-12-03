import json
import subprocess
import sys
from pathlib import Path

WORKER = Path(__file__).with_name('symbolic_worker.py')

def call(task):
    response = subprocess.run([sys.executable, '-I', '-B', str(WORKER)], input=json.dumps(task).encode(), capture_output=True, timeout=15, check=True)
    return json.loads(response.stdout)

cases = [
    ({'op':'differentiate','expression':'sin(x)*exp(x)'}, 'exp(x)*sin(x) + exp(x)*cos(x)'),
    ({'op':'integrate','expression':'cos(x)'}, 'sin(x)'),
    ({'op':'definite_integral','expression':'exp(-x^2)','lower':'-oo','upper':'oo'}, 'sqrt(pi)'),
    ({'op':'limit','expression':'sin(x)/x','point':'0'}, '1'),
    ({'op':'series','expression':'exp(x)','order':5}, '1 + x + x**2/2 + x**3/6 + x**4/24 + O(x**5)'),
    ({'op':'solve','expression':'x^2-2'}, '{-sqrt(2), sqrt(2)}'),
    ({'op':'solve','expression':'(x^2-1)/(x-1)'}, '{-1}'),
    ({'op':'factor','expression':'x^2-1'}, '(x - 1)*(x + 1)'),
    ({'op':'simplify','expression':'sin(x)^2+cos(x)^2'}, '1'),
]
for task, expected in cases:
    result = call(task)
    assert result.get('result') == expected, (task, result, expected)
    assert result['engine'] == 'SymPy' and result['status'] == 'computed'
    print(task['op'], result['result'])
for expression in ['__import__("os")', 'x.__class__', 'x^1000', '[x for x in (1,2)]', 'open("a")', 'sin(x,1)']:
    assert 'error' in call({'op':'simplify','expression':expression}), expression
print('15 symbolic subprocess cases passed')
