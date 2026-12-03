"""Bounded approximate scientific calculations for the private operator."""
import json
import math
import resource
import sys

def calculate(task):
    import numpy as np
    import scipy
    from scipy import linalg, optimize, integrate
    fields = {
        "eigenvalues": {"matrix"}, "svd": {"matrix"},
        "least_squares": {"matrix", "rhs"},
        "polynomial_root": {"coefficients", "lower", "upper"},
        "sample_integral": {"x", "y"},
    }
    if not isinstance(task, dict) or task.get("op") not in fields:
        raise ValueError("unsupported operation")
    op = task["op"]
    if set(task) != fields[op] | {"op"}:
        raise ValueError("invalid fields")

    def scalar(v):
        if type(v) not in (int, float) or not math.isfinite(v) or abs(v) > 1e12:
            raise ValueError("invalid numeric value")
        return float(v)

    def vector(v, limit=64, minimum=1):
        if not isinstance(v, list) or not minimum <= len(v) <= limit:
            raise ValueError("invalid vector")
        return np.array([scalar(n) for n in v], dtype=float)

    def matrix(v):
        if not isinstance(v, list) or not 1 <= len(v) <= 32:
            raise ValueError("invalid matrix")
        rows = [vector(row, 32) for row in v]
        if any(len(row) != len(rows[0]) for row in rows):
            raise ValueError("ragged matrix")
        return np.array(rows)

    status = "computed"
    scope = "Floating-point numerical approximation, not an exact symbolic proof."
    if op == "eigenvalues":
        a = matrix(task["matrix"])
        if a.shape[0] != a.shape[1]:
            raise ValueError("square matrix required")
        values = linalg.eigvals(a)
        result = {"eigenvalues": [[float(v.real), float(v.imag)] for v in values]}
        scope += " Each pair is [real, imaginary]."
    elif op == "svd":
        a = matrix(task["matrix"])
        result = {"singularValues": linalg.svdvals(a).tolist()}
    elif op == "least_squares":
        a, b = matrix(task["matrix"]), vector(task["rhs"], 32)
        if a.shape[0] != len(b):
            raise ValueError("incompatible rhs")
        x, _, rank, singular = linalg.lstsq(a, b)
        result = {"solution": x.tolist(), "rank": int(rank), "residualNorm": float(linalg.norm(a @ x - b)), "singularValues": singular.tolist()}
        if rank < a.shape[1]:
            scope += " Rank deficient: a minimum-norm solution, not unique."
    elif op == "polynomial_root":
        c = vector(task["coefficients"], 17, 2)
        lo, hi = scalar(task["lower"]), scalar(task["upper"])
        if not lo < hi or not c[-1] or max(abs(lo), abs(hi)) > 1000:
            raise ValueError("invalid bracket or degree")
        f = lambda x: float(np.polynomial.polynomial.polyval(x, c))
        if not math.isfinite(f(lo)) or not math.isfinite(f(hi)):
            raise ValueError("nonfinite endpoint")
        root, info = optimize.brentq(f, lo, hi, xtol=1e-12, maxiter=100, full_output=True, disp=False)
        status = "computed" if info.converged else "unresolved"
        result = {"root": float(root), "residual": f(root), "converged": bool(info.converged)}
        scope += " One bracketed root only; not all roots. Coefficients in ascending order."
    else:
        x, y = vector(task["x"], 256, 3), vector(task["y"], 256, 3)
        if len(x) != len(y) or not np.all(np.diff(x) > 0):
            raise ValueError("sample coordinates must be strictly increasing")
        result = {"simpson": float(integrate.simpson(y, x=x)), "trapezoid": float(integrate.trapezoid(y, x=x)), "samples": len(x)}
        scope += " Integrals estimated from supplied samples; no certified error bound."
    return {"engine": "SciPy", "version": scipy.__version__, "numpyVersion": np.__version__, "status": status, "input": task, "result": result, "scope": scope}

def main():
    resource.setrlimit(resource.RLIMIT_CPU, (8, 9))
    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    try:
        raw = sys.stdin.buffer.read(8193)
        if len(raw) > 8192:
            raise ValueError("input too large")
        payload = json.dumps(calculate(json.loads(raw)), ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(payload) > 32768:
            raise ValueError("result too large")
        sys.stdout.buffer.write(payload)
    except (ValueError, TypeError, ArithmeticError, ImportError, RuntimeError, MemoryError):
        sys.stdout.write('{"error":"unsupported, undefined, or unavailable numerical computation"}')

if __name__ == "__main__":
    main()
