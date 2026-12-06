"""Read an explicit bounded numeric window from trusted local HDF5, NetCDF, NPY or NPZ."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

MAX_FILE=2_000_000_000
MAX_CELLS=65536
MAX_CHUNK=16_000_000
MAX_NPZ_MEMBER=128_000_000
MAX_NPZ_ITEMS=1024

def need(ok,msg):
    if not ok:raise ValueError(msg)

def fingerprint(path):
    h=hashlib.sha256();total=0
    with path.open('rb') as f:
        while chunk:=f.read(1024*1024):
            total+=len(chunk);need(total<=MAX_FILE,'source exceeded size budget during hashing');h.update(chunk)
    return h.hexdigest()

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

def npy_window(path,ranges):
    with path.open('rb') as f:need(f.read(6)==b'\x93NUMPY','numeric NPY member required')
    a=np.load(path,mmap_mode='r',allow_pickle=False)
    need(a.dtype.kind in 'iuf' and a.dtype.itemsize<=8,'numeric NPY dtype must fit 64 bits')
    shape=list(a.shape);sl,dims=window(shape,ranges);data=np.array(a[sl],copy=True);del a
    return shape,dims,data

def npz_window(path,selector,ranges):
    import tempfile
    import zipfile
    need('/' not in selector and '\\' not in selector and selector not in ('.','..'),'explicit NPZ array key required')
    name=selector+'.npy'
    with zipfile.ZipFile(path) as archive:
        entries=archive.infolist();need(len(entries)<=MAX_NPZ_ITEMS,'NPZ member count exceeds budget')
        matches=[i for i in entries if i.filename==name];need(len(matches)==1,'NPZ member missing or ambiguous')
        info=matches[0]
        need(0<info.file_size<=MAX_NPZ_MEMBER and info.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED) and not info.flag_bits&1,'NPZ member size or compression outside budget')
        # Never extract archive paths. Stage only the selected member in a private directory.
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/'selected.npy';total=0
            with archive.open(info) as src,target.open('wb') as dst:
                while chunk:=src.read(1024*1024):
                    total+=len(chunk);need(total<=info.file_size and total<=MAX_NPZ_MEMBER,'decoded NPZ member exceeds budget');dst.write(chunk)
            need(total==info.file_size,'NPZ member size mismatch')
            return npy_window(target,ranges)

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
            need(obj.shape is not None,'null HDF5 dataset has no numeric window');shape=list(obj.shape);sl,dims=window(shape,ranges);dtype=obj.dtype;need(dtype.kind in 'iuf' and dtype.itemsize<=8 and obj.compression in (None,'gzip','lzf') and obj.scaleoffset is None,'unsupported dataset dtype or filter')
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
        need(selector=='array','NPY selector must be array');shape,dims,data=npy_window(path,ranges);dtype=data.dtype;fmt='NumPy NPY'
    elif suffix=='.npz':
        shape,dims,data=npz_window(path,selector,ranges);dtype=data.dtype;fmt='NumPy NPZ (selected member staged on disk)'
    else:raise ValueError('only HDF5, NetCDF, NPY and NPZ windows supported')
    need(list(data.shape)==dims and data.dtype.kind in 'iuf' and np.isfinite(data).all(),'finite real numeric window required')
    if data.dtype.kind in 'iu':need(int(data.min())>=-(2**53-1) and int(data.max())<=2**53-1,'integer not exactly representable in JSON')
    need(np.max(np.abs(data.astype(np.float64)))<=1e30,'magnitude outside bounds')
    need(fingerprint(path)==before,'source changed during conversion')
    return {'schema':'rhmath-scientific-window/1','format':fmt,'selector':selector,'sourceShape':shape,'shape':dims,'ranges':ranges,'dtype':str(dtype),'sourceSha256':before,'data':data.tolist(),'scope':'trusted local raw numeric slice; no automatic scaling, units, missing values, dimension labels or geographic interpretation; full-file hashing is streaming but may take time'}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('file');p.add_argument('selector');p.add_argument('ranges',help='JSON array of [start,stop,stride] per axis');p.add_argument('--array-only',action='store_true');a=p.parse_args();r=convert(a.file,a.selector,json.loads(a.ranges));print(json.dumps(r['data'] if a.array_only else r,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':main()
