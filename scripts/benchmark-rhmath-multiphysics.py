"""Reproducible inner-kernel timing; no browser, subprocess startup or network timing."""
import importlib.util
import json
import pathlib
import platform
import statistics
import time
import numpy as np
import scipy

P=pathlib.Path(__file__).with_name('rhmath-multiphysics.py')
s=importlib.util.spec_from_file_location('multi',P); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)

def workloads():
    rng=np.random.default_rng(2026)
    u=np.ones((64,64)); v=np.zeros_like(u); u[28:36,28:36]=.5; v[28:36,28:36]=.25
    x=rng.uniform(size=(128,2)); q=rng.uniform(size=(128,2)); y=np.sin(x[:,0])+np.cos(x[:,1])
    basis=rng.uniform(.1,1,(256,16)); spectra=basis@rng.uniform(size=(16,32))
    return [
        ('scipy_poisson_3d','32x32x32 interior grid',{'source':np.ones((32,32,32)).tolist(),'spacing':[1,1,1]}),
        ('numpy_gray_scott','64x64 grid, 500 steps',{'u':u.tolist(),'v':v.tolist(),'diffusionU':.16,'diffusionV':.08,'feed':.035,'kill':.06,'dt':.1,'steps':500}),
        ('scipy_ordinary_kriging','128 observations, 128 predictions',{'coordinates':x.tolist(),'values':y.tolist(),'prediction':q.tolist(),'range':.2,'sill':1,'nugget':.01}),
        ('scipy_spectral_unmix','256 bands, 16 components, 32 spectra',{'basis':basis.tolist(),'spectra':spectra.tolist()}),
    ]

def main():
    rows=[]
    for op,size,p in workloads():
        m.run(op,p)  # warm up imports and numerical libraries
        times=[]
        for _ in range(5):
            start=time.perf_counter(); result=m.run(op,p); times.append(time.perf_counter()-start)
            json.dumps(result,allow_nan=False)
        rows.append({'operation':op,'workload':size,'repeats':len(times),'medianMs':round(1000*statistics.median(times),3),'maxMs':round(1000*max(times),3)})
    print(json.dumps({'schema':'rhmath-kernel-benchmark/1','python':platform.python_version(),'numpy':np.__version__,'scipy':scipy.__version__,'platform':platform.platform(),'rows':rows,'scope':'warm inner-kernel timing only, including input conversion and result construction; excludes subprocess startup, JSON serialization, UI, GPU and network; not a latency guarantee'},ensure_ascii=False,allow_nan=False,indent=2))
if __name__=='__main__':main()
