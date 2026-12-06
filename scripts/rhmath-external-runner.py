"""Offline, allowlisted RHMath scientific engine runner. No arbitrary code or network."""
import hashlib
import importlib.metadata as metadata
import json
import math
import sys

SCHEMA = "rhmath-external-job/1"
OPERATIONS = {
    "scipy_poisson": ("scipy", {"size", "source"}),
    "scipy_decay_fit": ("scipy", {"times", "values"}),
    "scipy_box_quadratic": ("scipy", {"matrix", "linear", "lower", "upper"}),
    "sklearn_random_forest": ("scikit-learn", {"features", "labels", "trees", "seed"}),
    "statsmodels_cox": ("statsmodels", {"times", "events", "features"}),
    "rdkit_descriptors": ("rdkit", {"smiles"}),
    "biopython_alignment": ("biopython", {"sequenceA", "sequenceB"}),
    "skimage_ssim": ("scikit-image", {"reference", "candidate", "peak"}),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def integer(value, lo, hi):
    require(type(value) is int and lo <= value <= hi, "integer outside bounds")
    return value


def numeric(value):
    require(type(value) in (int, float) and math.isfinite(value) and abs(value) <= 1e30,
            "invalid numeric value")
    return float(value)


def vector(value, lo=1, hi=4096):
    require(isinstance(value, list) and lo <= len(value) <= hi, "invalid vector size")
    return [numeric(x) for x in value]


def matrix(value, rows=2048, cols=128):
    require(isinstance(value, list) and 1 <= len(value) <= rows, "invalid matrix rows")
    require(isinstance(value[0], list) and 1 <= len(value[0]) <= cols, "invalid matrix columns")
    n = len(value[0])
    return [vector(row, n, n) for row in value]


def unpack(obj):
    require(isinstance(obj, dict), "expected JSON object")
    if obj.get("schema") == "rhmath-research-record/1":
        result = obj.get("result", {})
        manifest = result.get("manifest")
        require(obj.get("input", {}).get("op") == "external_engine_job" and
                obj["input"].get("job") == manifest, "record input/result mismatch")
        obj = manifest
    elif obj.get("kind") == "external-job-manifest":
        obj = obj.get("manifest")
    require(isinstance(obj, dict) and set(obj) == {"schema", "engine", "operation", "parameters"}
            and obj["schema"] == SCHEMA, "invalid manifest")
    operation = obj["operation"]
    require(isinstance(operation, str) and operation in OPERATIONS, "operation not registered")
    engine, fields = OPERATIONS[operation]
    require(obj["engine"] == engine and isinstance(obj["parameters"], dict)
            and set(obj["parameters"]) == fields, "engine/parameter mismatch")
    return obj


def run(obj):
    import numpy as np
    job = unpack(obj)
    p, op, engine = job["parameters"], job["operation"], job["engine"]
    if op == "scipy_poisson":
        from scipy.sparse import diags, eye, kron
        from scipy.sparse.linalg import spsolve
        n = integer(p["size"], 3, 129)
        f, h, m = numeric(p["source"]), 1 / (n - 1), n - 2
        T = diags([-np.ones(m - 1), 2 * np.ones(m), -np.ones(m - 1)], [-1, 0, 1], format="csr")
        A = (kron(eye(m), T) + kron(T, eye(m))).tocsr() / h**2
        b = np.full(m * m, f)
        u = spsolve(A, b)
        grid = np.zeros((n, n)); grid[1:-1, 1:-1] = u.reshape(m, m)
        result = {"grid": grid.tolist(), "maxResidual": float(np.max(np.abs(A @ u - b))),
                  "scope": "unit-square -Laplacian, constant source, zero Dirichlet, discrete residual only"}
    elif op == "scipy_decay_fit":
        from scipy.optimize import least_squares
        x = np.array(vector(p["times"], 3)); y = np.array(vector(p["values"], len(x), len(x)))
        require(np.all(x >= 0) and np.all(np.diff(x) > 0) and np.all(y > 0), "invalid decay data")
        fit = least_squares(lambda q: q[0] * np.exp(-q[1] * x) - y,
                            [float(y[0]), 1 / max(float(x[-1]), 1e-10)], bounds=(0, np.inf), max_nfev=2000)
        require(fit.success, "nonlinear least squares did not converge")
        result = {"amplitude": float(fit.x[0]), "rate": float(fit.x[1]), "sse": float(2 * fit.cost),
                  "evaluations": int(fit.nfev), "scope": "nonnegative exponential fit on original scale; local numerical optimum"}
    elif op == "scipy_box_quadratic":
        from scipy.optimize import minimize
        A = np.array(matrix(p["matrix"], 64, 64)); n = len(A)
        b = np.array(vector(p["linear"], n, n)); lo = np.array(vector(p["lower"], n, n)); hi = np.array(vector(p["upper"], n, n))
        require(A.shape == (n, n) and np.allclose(A, A.T, rtol=1e-12, atol=1e-12)
                and np.min(np.linalg.eigvalsh(A)) > 0 and np.all(lo < hi), "require SPD matrix and strict box")
        A = (A + A.T) / 2
        fit = minimize(lambda x: .5 * x @ A @ x + b @ x, (lo + hi) / 2,
                       jac=lambda x: A @ x + b, bounds=list(zip(lo, hi)), method="L-BFGS-B",
                       options={"maxiter": 2000, "gtol": 1e-9, "ftol": 1e-15})
        require(fit.success, "optimization did not converge")
        projected = fit.x - np.clip(fit.x - (A @ fit.x + b), lo, hi)
        result = {"solution": fit.x.tolist(), "objective": float(fit.fun), "projectedGradientMax": float(np.max(np.abs(projected))),
                  "scope": "strictly convex box quadratic, numerical KKT diagnostic, not exact certificate"}
    elif op == "sklearn_random_forest":
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import accuracy_score, confusion_matrix
        X = np.array(matrix(p["features"], 2048, 64)); y = np.array(vector(p["labels"], len(X), len(X)))
        require(set(y) == {0, 1} and min(np.sum(y == 0), np.sum(y == 1)) >= 5, "need five observations per binary class")
        seed = integer(p["seed"], 0, 2**32 - 1); trees = integer(p["trees"], 1, 200)
        tr, te = train_test_split(np.arange(len(X)), test_size=.25, random_state=seed, stratify=y)
        model = RandomForestClassifier(n_estimators=trees, max_depth=12, random_state=seed, n_jobs=1).fit(X[tr], y[tr])
        pred = model.predict(X[te]); result = {"accuracy": float(accuracy_score(y[te], pred)), "confusion": confusion_matrix(y[te], pred, labels=[0, 1]).tolist(),
                  "testIndices": te.tolist(), "featureImportance": model.feature_importances_.tolist(),
                  "scope": "binary stratified holdout, bounded CPU random forest; no external validation"}
    elif op == "statsmodels_cox":
        import warnings
        from statsmodels.duration.hazard_regression import PHReg
        X = np.array(matrix(p["features"], 2048, 12)); t = np.array(vector(p["times"], len(X), len(X))); e = np.array(vector(p["events"], len(X), len(X)))
        require(np.all(t > 0) and set(e) <= {0, 1} and np.sum(e) > X.shape[1] + 2
                and len(X) > X.shape[1] + 3 and np.linalg.matrix_rank(X - X.mean(axis=0)) == X.shape[1], "insufficient or rank-deficient survival observations")
        with warnings.catch_warnings():
            warnings.simplefilter("error")
            fit = PHReg(t, X, status=e, ties="efron").fit(disp=0)
        require(np.max(np.abs(fit.params)) < 30 and np.max(np.abs(fit.model.score(fit.params))) < 1e-4, "Cox convergence diagnostic failed")
        result = {"coefficients": fit.params.tolist(), "hazardRatios": np.exp(fit.params).tolist(), "confidence95": np.exp(fit.conf_int()).tolist(),
                  "pValues": fit.pvalues.tolist(), "scope": "Efron Cox PH, independent right censoring; PH assumption not tested, no clinical decisions"}
    elif op == "rdkit_descriptors":
        from rdkit import Chem
        from rdkit.Chem import Descriptors, rdMolDescriptors
        s = p["smiles"]; require(isinstance(s, str) and 1 <= len(s) <= 512, "SMILES length invalid")
        m = Chem.MolFromSmiles(s); require(m is not None and 1 <= m.GetNumAtoms() <= 256, "invalid or oversized molecule")
        result = {"canonicalSmiles": Chem.MolToSmiles(m), "formula": rdMolDescriptors.CalcMolFormula(m),
                  "molecularWeight": Descriptors.MolWt(m), "exactMass": Descriptors.ExactMolWt(m), "logP": Descriptors.MolLogP(m),
                  "tpsa": rdMolDescriptors.CalcTPSA(m), "scope": "2D molecular descriptors, not synthesis, dynamics or safety assessment"}
    elif op == "biopython_alignment":
        from Bio.Align import PairwiseAligner
        a, b = p["sequenceA"], p["sequenceB"]
        require(all(isinstance(s, str) and 1 <= len(s) <= 1000 and set(s) <= set("ACGT") for s in (a, b)), "DNA must contain ACGT only")
        aligner = PairwiseAligner(mode="global", match_score=2, mismatch_score=-1, open_gap_score=-2, extend_gap_score=-1)
        alignment = aligner.align(a, b)[0]
        result = {"score": float(alignment.score), "coordinates": alignment.coordinates.tolist(), "alignment": str(alignment),
                  "scope": "global pairwise DNA alignment with affine gap scoring, not functional prediction"}
    elif op == "skimage_ssim":
        from skimage.metrics import structural_similarity
        a = np.array(matrix(p["reference"], 256, 256)); b = np.array(matrix(p["candidate"], 256, 256)); peak = numeric(p["peak"])
        require(a.shape == b.shape and min(a.shape) >= 7 and peak > 0 and np.all((a >= 0) & (a <= peak))
                and np.all((b >= 0) & (b <= peak)), "require equal matrices >=7x7, values within peak")
        result = {"ssim": float(structural_similarity(a, b, data_range=peak, win_size=7)), "mse": float(np.mean((a - b)**2)),
                  "scope": "7x7-window grayscale SSIM, not medical image interpretation"}
    canonical = json.dumps(job, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    return {"schema": "rhmath-external-result/1", "status": "completed", "operation": op, "engine": engine,
            "engineVersion": metadata.version(engine), "numpyVersion": np.__version__, "pythonVersion": sys.version.split()[0],
            "canonicalJobSha256": hashlib.sha256(canonical).hexdigest(), "result": result}


def main():
    try:
        raw = sys.stdin.buffer.read(1_100_001)
        require(len(raw) <= 1_100_000, "input exceeds byte budget")
        out = run(json.loads(raw))
        encoded = json.dumps(out, ensure_ascii=False, allow_nan=False)
        require(len(encoded.encode()) <= 3_000_000, "output exceeds byte budget")
        print(encoded)
    except Exception as exc:
        print(json.dumps({"schema": "rhmath-external-result/1", "status": "failed", "error": str(exc)[:500]}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
