"""独立科研统计对照：使用 Python Fraction 的精确有理数运算验证 JS 数值结果。
仅需要 Python 标准库与 Node.js 22，不请求网络或写入用户文件。
"""
import json
import math
import random
import subprocess
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs';
import {researchRows} from './cloudflare-rh/src/latex-ai-office-statistics.js';
const fixtures=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(fixtures.map(f=>researchRows(f.rows,f.task))));
"""


def main():
    rng = random.Random(1204)
    jobs, expected = [], []
    a, u = 2**39, 2**-13
    for t in range(128):
        n = rng.randint(4, 24)
        x = [(a if t % 2 == 0 else -a) + i * u for i in (rng.randint(-80, 80) for _ in range(n))]
        y = [(a if t % 3 == 0 else 0) + i * u for i in (rng.randint(-80, 80) for _ in range(n))]
        # Fraction(float) 保留输入二进制浮点数的精确值，而非理想化十进制值。
        X, Y = list(map(Fraction, x)), list(map(Fraction, y))
        mx, my = sum(X) / n, sum(Y) / n
        dx, dy = [v - mx for v in X], [v - my for v in Y]
        xx, yy = sum(v * v for v in dx), sum(v * v for v in dy)
        xy = sum(v * w for v, w in zip(dx, dy))
        slope = xy / xx
        residual = sum((w - slope * v) ** 2 for v, w in zip(dx, dy))
        jobs.append({'rows': [['x', 'y']] + list(map(list, zip(x, y))), 'task': {'kind': 'regression', 'x': 1, 'y': 2}})
        expected.append({'OLS 斜率': float(slope), 'Pearson r': float(xy) / math.sqrt(float(xx * yy)), '样本协方差': float(xy / (n - 1)), '残差平方和': float(residual), '决定系数 R²': float(1 - residual / yy)})
        jobs.append({'rows': [['x']] + [[v] for v in x], 'task': {'kind': 'summary', 'columns': [1]}})
        expected.append(float(xx / (n - 1)))
        split = n // 2
        groups = [X[:split], X[split:]]
        within = sum(sum((v - sum(g) / len(g)) ** 2 for v in g) for g in groups)
        between = xx - within
        jobs.append({'rows': [['g', 'x']] + [['A' if i < split else 'B', v] for i, v in enumerate(x)], 'task': {'kind': 'anova-one-way', 'group': 1, 'value': 2}})
        expected.append({'组内平方和': float(within), '组间平方和': float(between), '总平方和': float(xx), 'F 统计量': float(between / (within / (n - 2)))})
    result = subprocess.run(['node', '--input-type=module', '-e', NODE], cwd=ROOT, input=json.dumps(jobs), capture_output=True, text=True, check=True, timeout=30)
    rows = json.loads(result.stdout)
    if len(rows) != len(expected):
        raise RuntimeError('统计任务数与独立基准不一致')
    checks, worst = 0, 0.0
    for i, (output, ref) in enumerate(zip(rows, expected)):
        if isinstance(ref, float):
            pairs = [('样本方差', output[1][3], ref)]
        else:
            values = dict(output[1:])
            pairs = [(name, values[name], value) for name, value in ref.items()]
        for name, got, want in pairs:
            worst = max(worst, abs(got - want) / max(abs(want), 1e-18))
            if not math.isclose(got, want, rel_tol=1e-11, abs_tol=1e-18):
                raise AssertionError((i, name, got, want))
            checks += 1
    print(f'精确有理数对照通过：{len(jobs)} 个统计任务，{checks} 个指标；最大尺度化相对误差 {worst:.3g}')


if __name__ == '__main__':
    main()
