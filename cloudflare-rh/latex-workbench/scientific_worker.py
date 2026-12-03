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
        "linear_ode": {"a", "b", "y0", "start", "end", "samples"},
        "quadratic_minimum": {"a", "b", "c", "lower", "upper"},
        "descriptive_statistics": {"values"},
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
    elif op == "linear_ode":
        a, b, y0 = (scalar(task[k]) for k in ("a", "b", "y0"))
        start, end = scalar(task["start"]), scalar(task["end"])
        n = task["samples"]
        duration = end - start
        if type(n) is not int or not 2 <= n <= 41 or not 0 < duration <= 100 or max(abs(start), abs(end)) > 1000 or abs(a) * duration > 10 or max(abs(b), abs(y0)) > 1e6:
            raise ValueError("ODE domain exceeds bounds")
        ts = np.linspace(0, duration, n)
        solution = integrate.solve_ivp(lambda t, y: a * y + b, (0, duration), [y0], t_eval=ts, rtol=1e-10, atol=1e-10)
        if not solution.success or len(solution.t) != n:
            raise ValueError("ODE integration incomplete")
        result = {"times": (ts + start).tolist(), "values": solution.y[0].tolist(), "samples": n}
        scope += " Scalar constant-coefficient initial value problem y'=a*y+b, y(start)=y0; sampled numerical solution."
    elif op == "quadratic_minimum":
        a, b, c = (scalar(task[k]) for k in ("a", "b", "c"))
        lo, hi = scalar(task["lower"]), scalar(task["upper"])
        if not 0 < a <= 1e6 or abs(b) > 1e6 or abs(c) > 1e6 or not lo < hi or max(abs(lo), abs(hi)) > 1000 or hi - lo < 1e-6:
            raise ValueError("invalid convex quadratic bounds")
        # Minimize the derivative-root equation on the interval; endpoints are exact candidates.
        x = min(hi, max(lo, -b / (2 * a)))
        result = {"x": x, "value": (a*x+b)*x+c, "location": "lower" if x == lo else "upper" if x == hi else "interior"}
        scope += " Closed interval strictly convex quadratic; analytic stationary point clipped to the interval."
    elif op == "descriptive_statistics":
        values = vector(task["values"], 256, 2)
        result = {"count": len(values), "mean": float(np.mean(values)), "median": float(np.median(values)), "sampleVariance": float(np.var(values, ddof=1)), "minimum": float(np.min(values)), "maximum": float(np.max(values))}
        scope += " Descriptive sample statistics; sample variance uses n-1, no inferential claim."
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
