"""Bounded workflow parameter references; no evaluation, network, or file paths."""
import copy
import hashlib
import importlib.metadata as meta
import platform
import sys

SCHEMA = 'rhmath-scientific-project/2'

def require(ok, message):
    if not ok:
        raise ValueError(message)

def resolve(job, previous):
    require(isinstance(job, dict) and set(job) == {'schema', 'engine', 'operation', 'parameters'} and job['schema'] == 'rhmath-external-job/1' and isinstance(job['parameters'], dict), 'invalid job')
    out = copy.deepcopy(job)
    for key, value in job['parameters'].items():
        if not isinstance(value, dict):
            continue
        require(set(value) == {'$ref'} and isinstance(value['$ref'], dict), 'only explicit parameter references are supported')
        ref = value['$ref']
        require(set(ref) == {'step', 'path'} and type(ref['step']) is int and 1 <= ref['step'] <= len(previous), 'reference must target a completed earlier step')
        path = ref['path']
        require(isinstance(path, list) and 1 <= len(path) <= 12, 'invalid reference path')
        v = previous[ref['step'] - 1]['result']
        for part in path:
            if type(part) is int:
                require(isinstance(v, list) and 0 <= part < len(v), 'invalid reference index')
            else:
                require(isinstance(part, str) and 1 <= len(part) <= 100 and part not in ('__proto__', 'constructor', 'prototype') and isinstance(v, dict) and part in v, 'invalid reference key')
            v = v[part]
        require(type(v) in (str, int, float, list), 'reference must resolve to a scalar or array')
        out['parameters'][key] = copy.deepcopy(v)
    return out

def environment(root, templates):
    versions = {}
    for engine in sorted({p['job']['engine'] for p in templates} | {'numpy','h5py','tifffile'} | ({'shapely'} if any(p['job']['operation']=='rasterio_polygon_mask' for p in templates) else set())):
        try:
            versions[engine] = meta.version(engine)
        except meta.PackageNotFoundError:
            versions[engine] = None
    files = ('rhmath-lab.py', 'rhmath-input.py', 'rhmath-project-control.py', 'rhmath-report.py', 'rhmath-release-check.py', 'rhmath-warm.py', 'rhmath-visual-models.py', 'rhmath-coupled.py', 'rhmath-comprehensive.py', 'rhmath-integrated-science.py', 'rhmath-mesh-view.js', 'rhmath-trajectory.py', 'rhmath-array-slice.py', 'rhmath-specialist.py', 'rhmath-multiphysics.py', 'rhmath-accelerated.py', 'rhmath-workflow.py', 'rhmath-workspace.py', 'rhmath-bundle.py', 'rhmath-archive-wire.js', 'rhmath-audit.py', 'rhmath-advanced-science.py', 'rhmath-research-methods.py', 'rhmath-experiments.js', 'rhmath-exchange.js', 'rhmath-data-qc.js', 'rhmath-figures.js', 'rhmath-result-explorer.js', 'rhmath-project-edit.js', 'rhmath-handoff.js', 'rhmath-research-finder.js', 'rhmath-bibliography.js', 'rhmath-literature.py', 'rhmath-hpc.py', 'rhmath-replay.py', 'rhmath-resume.py', 'rhmath-science-file.py', 'rhmath-batch.py', 'rhmath-ordered-pool.py', 'rhmath-batch-http.py', 'rhmath-batch-stream.js', 'rhmath-doctor.py', 'rhmath-file-requirements.txt', 'rhmath-frontier.py', 'rhmath-domains.py', 'rhmath_fast_kernels.py', 'rhmath-professional.py', 'rhmath-external-runner.py', 'rhmath-lab-catalog.json', 'rhmath-research-disciplines.json', 'rhmath-scientific-recipes.json', 'rhmath-external-requirements.txt')
    return {'schema': 'rhmath-execution-environment/1', 'python': sys.version.split()[0], 'platform': platform.system(), 'architecture': platform.machine(), 'packages': versions, 'sourceSha256': {f: hashlib.sha256((root / f).read_bytes()).hexdigest() for f in files}}
