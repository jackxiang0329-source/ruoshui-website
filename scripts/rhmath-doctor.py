"""Local engine inventory and opt-in import/device probes; no installation or network."""
import importlib.metadata as metadata
import json
import os
import platform
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

MODULES={'numpy':'numpy','scipy':'scipy','scikit-learn':'sklearn','statsmodels':'statsmodels','rdkit':'rdkit','biopython':'Bio','scikit-image':'skimage','sympy':'sympy','pandas':'pandas','pyproj':'pyproj','networkx':'networkx','torch':'torch','h5py':'h5py','tifffile':'tifffile','gemmi':'gemmi','xarray':'xarray','shapely':'shapely','rasterio':'rasterio','mne':'mne','mdtraj':'mdtraj','librosa':'librosa','vtk':'vtk','jax':'jax'}

def probe(module,gpu=False):
    code='import importlib,sys,json; m=importlib.import_module(sys.argv[1]); print(json.dumps({"imported":True}))'
    if gpu:code='import torch,json; print(json.dumps({"imported":True,"cudaAvailable":torch.cuda.is_available(),"cudaDevices":torch.cuda.device_count()}))'
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1')
    try:
        p=subprocess.run([sys.executable,'-c',code,module],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=15,check=False)
        if p.returncode!=0:return {'imported':False,'error':p.stderr.decode('utf-8','replace')[-300:]}
        out=json.loads(p.stdout.decode('utf-8').splitlines()[-1]);return out
    except subprocess.TimeoutExpired:return {'imported':False,'error':'import probe timed out'}
    except Exception as e:return {'imported':False,'error':str(e)[:300]}

def inspect(root,templates,check_imports=False,gpu=False,disciplines=None):
    if type(check_imports) is not bool or type(gpu) is not bool:raise ValueError('invalid probe options')
    pins={}
    for line in (root/'rhmath-external-requirements.txt').read_text(encoding='utf-8').splitlines():
        if '==' in line:
            name,v=line.strip().split('==',1);pins[name]=v
    pins['torch']='2.10.0'
    counts={}
    for item in templates:
        j=item['job']; counts[j['engine']]=counts.get(j['engine'],0)+1
    rows=[]
    secondary={'shapely'} if any(item['job'].get('operation')=='rasterio_polygon_mask' for item in templates) else set()
    for name in sorted(set(counts)|{'numpy','h5py','tifffile'}|secondary):
        try:v=metadata.version(name)
        except metadata.PackageNotFoundError:v=None
        expected=pins.get(name)
        state='missing' if v is None else 'version-differs' if expected and v.split('+',1)[0]!=expected else 'installed'
        rows.append({'engine':name,'version':v,'expected':expected,'operations':counts.get(name,0),'state':state})
    if check_imports or gpu:
        targets=[r for r in rows if r['version'] is not None and r['engine'] in MODULES and (check_imports or r['engine']=='torch')]
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures=[pool.submit(probe,MODULES[r['engine']],gpu and r['engine']=='torch') for r in targets]
            for r,f in zip(targets,futures):r['probe']=f.result()
    missing={r['engine'] for r in rows if r['state']=='missing' or r.get('probe',{}).get('imported') is False}
    unavailable=0;by_discipline={};blocked=[]
    for item in templates:
        job=item['job'];op=job.get('operation');deps={job['engine'],'numpy'}
        if op=='rasterio_polygon_mask':deps.add('shapely')
        absent=sorted(deps&missing)
        if absent:
            unavailable+=1;blocked.append({'operation':op,'engine':job['engine'],'unavailableDependencies':absent})
        if disciplines is not None:
            name=disciplines.get(op)
            if not isinstance(name,str) or not name:raise ValueError('missing discipline for registered operation')
            group=by_discipline.setdefault(name,{'operations':0,'unavailableOperations':0})
            group['operations']+=1;group['unavailableOperations']+=bool(absent)
    return {'schema':'rhmath-engine-health/1','python':platform.python_version(),'platform':platform.system(),'architecture':platform.machine(),'logicalCpus':os.cpu_count(),'operations':len(templates),'unavailableOperations':unavailable,'blockedOperations':blocked,'byDiscipline':by_discipline,'engines':rows,'scope':'installed distribution metadata and optional isolated import probes; not scientific execution, binary compatibility for every routine or GPU performance assurance'}
