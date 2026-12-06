"""Reproducible bounded scientific kernel latency audit; not an end-to-end UI benchmark."""
import importlib.util
import json
import math
import pathlib
import statistics
import sys
import time

import numpy as np
import scipy

def main():
    path = pathlib.Path(__file__).with_name('rhmath-integrated-science.py')
    spec = importlib.util.spec_from_file_location('rhmath_integrated_science', path)
    methods = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(methods)
    rng = np.random.default_rng(20261205)
    n = 8192
    x = rng.normal(size=n)
    y = np.roll(x, 5)
    p = rng.random(n).tolist()
    w = rng.lognormal(size=n).tolist()
    labels = rng.integers(0, 64, n).tolist()
    pred = rng.integers(0, 64, n).tolist()
    work = [
        ('numpy_fdr_bh', {'pValues': p, 'alpha': .05}),
        ('numpy_gini', {'values': w}),
        ('numpy_multiclass_metrics', {'actual': labels, 'predicted': pred, 'classes': 64}),
        ('scipy_signal_cross_correlation', {'a': x.tolist(), 'b': y.tolist(), 'maxLag': 4096}),
        ('numpy_thin_film_reflectance', {'incidentIndex': 1, 'filmIndex': 1.38, 'substrateIndex': 1.5, 'thickness': 100, 'wavelengths': np.linspace(380, 780, 4096).tolist()}),
    ]
    rows = []
    for op, params in work:
        reference = methods.run(op, params)
        canonical = json.dumps(reference, sort_keys=True, allow_nan=False)
        times = []
        for _ in range(7):
            start = time.perf_counter()
            result = methods.run(op, params)
            times.append((time.perf_counter() - start) * 1000)
            if json.dumps(result, sort_keys=True, allow_nan=False) != canonical:
                raise RuntimeError('non-repeatable kernel result: ' + op)
        rows.append({'operation': op, 'p50Ms': statistics.median(times), 'maxMs': max(times),
                     'budgetMs': 500, 'passed': all(math.isfinite(t) and t <= 500 for t in times)})
    passed = all(r['passed'] for r in rows)
    print(json.dumps({'schema': 'rhmath-integrated-kernel-benchmark/1', 'status': 'passed' if passed else 'failed',
                      'python': sys.version.split()[0], 'numpy': np.__version__, 'scipy': scipy.__version__,
                      'scope': 'one warm-up, seven repeated bounded in-process CPU computations; excludes process startup, transport, serialization timing, full workflows, GPU and UI',
                      'rows': rows}, allow_nan=False))
    return 0 if passed else 1

if __name__ == '__main__':
    sys.exit(main())
