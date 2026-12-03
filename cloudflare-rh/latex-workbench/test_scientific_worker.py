import json
import math
import os
import subprocess
import sys
from pathlib import Path

worker = Path(__file__).with_name("scientific_worker.py")
def call(task):
    env = dict(os.environ, OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", MKL_NUM_THREADS="1")
    p = subprocess.run([sys.executable, "-I", "-B", str(worker)], input=json.dumps(task).encode(), capture_output=True, timeout=15, check=True, env=env)
    return json.loads(p.stdout)
def close(a, b):
    assert math.isclose(a, b, abs_tol=1e-9, rel_tol=1e-9), (a, b)

e = call({"op":"eigenvalues","matrix":[[0,-1],[1,0]]})
assert sorted(round(z[1]) for z in e["result"]["eigenvalues"]) == [-1,1]
s = call({"op":"svd","matrix":[[3,0],[0,2],[0,0]]})
assert len(s["result"]["singularValues"]) == 2; close(s["result"]["singularValues"][0],3); close(s["result"]["singularValues"][1],2)
l = call({"op":"least_squares","matrix":[[1,0],[1,1],[1,2]],"rhs":[1,3,5]})["result"]
close(l["solution"][0],1); close(l["solution"][1],2); close(l["residualNorm"],0)
d = call({"op":"least_squares","matrix":[[1,1],[2,2]],"rhs":[2,4]})["result"]
assert d["rank"] == 1
r = call({"op":"polynomial_root","coefficients":[-2,0,1],"lower":1,"upper":2})["result"]
close(r["root"],math.sqrt(2)); assert r["converged"]
i = call({"op":"sample_integral","x":[0,0.5,1],"y":[0,0.25,1]})["result"]
close(i["simpson"],1/3); close(i["trapezoid"],0.375)
for bad in [
    {"op":"eigenvalues","matrix":[[1,2]]},
    {"op":"svd","matrix":[[1],[2,3]]},
    {"op":"least_squares","matrix":[[1]],"rhs":[1,2]},
    {"op":"polynomial_root","coefficients":[1,0,1],"lower":-1,"upper":1},
    {"op":"sample_integral","x":[0,0,1],"y":[0,1,2]},
    {"op":"svd","matrix":[[True]]},
    {"op":"svd","matrix":[[1]],"code":"anything"},
]:
    assert "error" in call(bad), bad
print("13 numerical subprocess cases passed")

ode = call({"op":"linear_ode","a":-1,"b":2,"y0":0,"start":0,"end":2,"samples":5})
assert ode["status"] == "computed"
for t, v in zip(ode["result"]["times"], ode["result"]["values"]):
    close(v, 2 * (1-math.exp(-t)))
zero = call({"op":"linear_ode","a":0,"b":3,"y0":2,"start":-1,"end":1,"samples":3})["result"]
assert zero["times"] == [-1,0,1]
for got, expected in zip(zero["values"], [2,5,8]):
    close(got, expected)
q = call({"op":"quadratic_minimum","a":2,"b":-8,"c":9,"lower":0,"upper":3})["result"]
close(q["x"],2); close(q["value"],1); assert q["location"] == "interior"
q = call({"op":"quadratic_minimum","a":1,"b":-6,"c":0,"lower":0,"upper":1})["result"]
close(q["x"],1); close(q["value"],-5); assert q["location"] == "upper"
stats = call({"op":"descriptive_statistics","values":[1,2,3,4]})["result"]
assert stats["count"] == 4
close(stats["mean"],2.5); close(stats["median"],2.5); close(stats["sampleVariance"],5/3)
close(stats["minimum"],1); close(stats["maximum"],4)
for bad in [
    {"op":"linear_ode","a":100,"b":0,"y0":1,"start":0,"end":1,"samples":3},
    {"op":"linear_ode","a":0,"b":0,"y0":1,"start":0,"end":1,"samples":True},
    {"op":"quadratic_minimum","a":-1,"b":0,"c":0,"lower":-1,"upper":1},
    {"op":"descriptive_statistics","values":[1]},
    {"op":"descriptive_statistics","values":[1,True]},
]:
    assert "error" in call(bad), bad
print("10 additional ODE, optimization and statistics subprocess cases passed")
