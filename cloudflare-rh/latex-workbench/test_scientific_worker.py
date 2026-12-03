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
