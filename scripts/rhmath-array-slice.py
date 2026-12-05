"""Read an explicit bounded numeric window from trusted local HDF5, NetCDF or NPY."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

MAX_FILE=2_000_000_000
MAX_CELLS=65536
MAX_CHUNK=16_000_000

def need(ok,msg):
    if not ok:raise ValueError(msg)

def fingerprint(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def window(shape,ranges):
    need(1<=len(shape)<=5 and isinstance(ranges,list) and len(ranges)==len(shape),'one range per axis required (rank 1–5)')
    size=1; slices=[]; dims=[]
    for n,r in zip(shape,ranges):
        need(isinstance(r,list) and len(r)==3 and all(type(x) is int for x in r),'range must be [start,stop,stride]')
        a,b,c=r;need(0<=a<b<=n and 1<=c<=n,'range outside axis');k=(b-a+c-1)//c;size*=k;need(size<=MAX_CELLS,'window exceeds element budget');dims.append(k);slices.append(slice(a,b,c))
    return tuple(slices),dims

def hdf_format(path):
    if path.suffix.lower() in ('.h5','.hdf5'):return True
    if path.suffix.lower() in ('.nc','.cdf'):
        import h5py
        return h5py.is_hdf5(path)
    return False

def convert(path,selector,ranges):
    path=Path(path);need(path.is_file() and 0<path.stat().st_size<=MAX_FILE,'trusted local file required, max 2 GB');need(isinstance(selector,str) and 1<=len(selector)<=300,'explicit selector required')
    before=fingerprint(path);suffix=path.suffix.lower()
    if hdf_format(path):
        import h5py
        with h5py.File(path,'r') as f:
            obj=f;parts=selector.strip('/').split('/');need(all(x and x not in ('.','..') for x in parts),'invalid HDF5 path')
            for part in parts:
                need(isinstance(obj,h5py.Group) and isinstance(obj.get(part,getlink=True),h5py.HardLink),'only internal hard links allowed');obj=obj[part]
            need(isinstance(obj,h5py.Dataset) and not obj.is_virtual and not obj.external,'only internal physical datasets allowed')
            shape=list(obj.shape);sl,dims=window(shape,ranges);dtype=obj.dtype;need(dtype.kind in 'iuf' and obj.compression in (None,'gzip','lzf') and obj.scaleoffset is None,'unsupported dataset dtype or filter')
            # Reject plugins/custom filter pipelines and excessive decoded chunk work.
            plist=obj.id.get_create_plist();need(all(plist.get_filter(i)[0] in (1,2,3,32000) for i in range(plist.get_nfilters())),'unsupported HDF5 filter')
            if obj.chunks:
                chunk=int(np.prod(obj.chunks,dtype=object))*dtype.itemsize;need(chunk<=MAX_CHUNK,'decoded chunk exceeds budget')
                touched=1
                for n,s,c,k in zip(shape,sl,obj.chunks,dims):touched*=min(k,(s.stop-1)//c-s.start//c+1)
                need(touched*chunk<=128_000_000,'decoded chunk work exceeds budget')
            data=np.array(obj[sl]);fmt='HDF5' if suffix in ('.h5','.hdf5') else 'NetCDF4 HDF5 storage (raw unscaled values)'
    elif suffix in ('.nc','.cdf'):
        from scipy.io import netcdf_file
        with netcdf_file(path,'r',mmap=True,maskandscale=False) as f:
            need(selector in f.variables,'variable not found');v=f.variables[selector];shape=list(v.shape);sl,dims=window(shape,ranges);data=np.array(v[sl],copy=True);del v;dtype=data.dtype
        fmt='classic NetCDF (raw unscaled values)'
    elif suffix=='.npy':
        need(selector=='array','NPY selector must be array');a=np.load(path,mmap_mode='r',allow_pickle=False);need(isinstance(a,np.ndarray) and a.dtype.kind in 'iuf','numeric NPY required')
        shape=list(a.shape);sl,dims=window(shape,ranges);data=np.array(a[sl],copy=True);dtype=data.dtype;del a
        fmt='NumPy NPY'
    else:raise ValueError('only HDF5, NetCDF and NPY windows supported')
    need(list(data.shape)==dims and data.dtype.kind in 'iuf' and np.isfinite(data).all(),'finite real numeric window required')
    if data.dtype.kind in 'iu':need(all(abs(int(v))<=2**53-1 for v in data.flat),'integer not exactly representable in JSON')
    need(np.max(np.abs(data.astype(np.float64)))<=1e30,'magnitude outside bounds')
    need(fingerprint(path)==before,'source changed during conversion')
    return {'schema':'rhmath-scientific-window/1','format':fmt,'selector':selector,'sourceShape':shape,'shape':dims,'ranges':ranges,'dtype':str(dtype),'sourceSha256':before,'data':data.tolist(),'scope':'trusted local raw numeric slice; no automatic scaling, units, missing values, dimension labels or geographic interpretation; full-file hashing is streaming but may take time'}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('file');p.add_argument('selector');p.add_argument('ranges',help='JSON array of [start,stop,stride] per axis');p.add_argument('--array-only',action='store_true');a=p.parse_args();r=convert(a.file,a.selector,json.loads(a.ranges));print(json.dumps(r['data'] if a.array_only else r,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':main()
