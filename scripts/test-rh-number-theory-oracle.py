"""Independent big-integer number-theory oracle (Python stdlib + Node 22).
Run from any directory. No network, model API, or third-party dependencies.
"""
import json
import math
import random
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs';
import {calculateNumberTheory as calculate} from './cloudflare-rh/src/latex-ai-number-theory.js';
const tasks=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(tasks.map(calculate)));
"""


def main():
    rng = random.Random(1204)
    tasks, expected = [], []
    negative = 0
    for i in range(96):
        m = rng.randrange(10**58, 10**60)
        a = rng.randrange(-10**59, 10**59)
        e = rng.randrange(10**58, 10**60)
        if i % 2 and math.gcd(a, m) == 1:
            e = -e
            negative += 1
        tasks.append(dict(op='modular_power', base=str(a), exponent=str(e), modulus=str(m)))
        expected.append({'residue': str(pow(a, e, m))})
    for i in range(64):
        moduli = [2 * rng.randrange(10**57, 10**58) for _ in range(1 + i % 8)]
        if i % 3 == 0 and len(moduli) > 1:
            moduli[-1] = moduli[0]
        x = rng.randrange(-10**59, 10**59)
        rows = [{'remainder': str(x % m - (m if j % 2 else 0)), 'modulus': str(m)} for j, m in enumerate(moduli)]
        period = math.lcm(*moduli)
        tasks.append(dict(op='chinese_remainder', congruences=rows))
        expected.append({'kind': 'solution', 'representative': str(x % period), 'period': str(period)})
    for _ in range(32):
        m, n = [2 * rng.randrange(10**57, 10**58) for _ in range(2)]
        g = math.gcd(m, n)
        tasks.append(dict(op='chinese_remainder', congruences=[{'remainder': '0', 'modulus': str(m)}, {'remainder': '1', 'modulus': str(n)}]))
        expected.append({'kind': 'inconsistent', 'conflictIndex': 2, 'gcd': str(g), 'difference': '1', 'remainder': '1'})
    p, q = 999979, 999983
    if not all(p % d and q % d for d in range(2, math.isqrt(q) + 1)):
        raise AssertionError('Oracle factors must be prime')
    tasks.append(dict(op='integer_factorization', n=str(p * q)))
    expected.append({'factors': [{'prime': str(p), 'exponent': 1}, {'prime': str(q), 'exponent': 1}], 'isPrime': False, 'totient': str((p-1)*(q-1)), 'mobius': 1, 'divisorCount': '4', 'method': 'exact-trial-division'})
    run = subprocess.run(['node', '--input-type=module', '-e', NODE], cwd=ROOT, input=json.dumps(tasks), capture_output=True, text=True, check=True, timeout=30)
    actual = json.loads(run.stdout)
    if len(actual) != len(expected):
        raise AssertionError('Incorrect result count')
    for i, (got, want) in enumerate(zip(actual, expected)):
        if got != want:
            raise AssertionError((i, tasks[i], got, want))
    print(f'Exact independent number-theory oracle: {len(tasks)} cases passed; 96 large modular powers ({negative} negative exponents), 64 consistent CRT, 32 inconsistent CRT, 1 near-limit semiprime.')


if __name__ == '__main__':
    main()
