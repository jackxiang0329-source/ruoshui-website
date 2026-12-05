"""Local trusted-file conversion to bounded numeric JSON. No server endpoint."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

MAX_FILE = 16_000_000
MAX_CELLS = 65536


def need(ok, message):
    if not ok:
        raise ValueError(message)


def check_shape(shape):
    need(1 <= len(shape) <= 3 and all(0 < int(x) <= MAX_CELLS for x in shape), 'rank/shape outside bounds')
    need(int(np.prod(shape, dtype=object)) <= MAX_CELLS, 'too many array elements')


def numeric(value):
    a = np.asarray(value)
    check_shape(a.shape)
    need(a.dtype.kind in 'iuf' and np.isfinite(a).all(), 'finite real numeric arrays only')
    if a.dtype.kind in 'iu':
        need(all(abs(int(v)) <= 2**53-1 for v in a.flat), 'integer not exactly representable in JSON/JavaScript')
    need(np.max(np.abs(a.astype(np.float64))) <= 1e30, 'magnitude outside bounds')
    return a.tolist()


def convert(path, selector):
    path = Path(path)
    need(path.is_file() and 0 < path.stat().st_size <= MAX_FILE, 'trusted local file required, max 16 MB')
    need(isinstance(selector,str) and 0 < len(selector) <= 300, 'explicit dataset/variable/page selector required')
    suffix = path.suffix.lower()
    before = hashlib.sha256(path.read_bytes()).hexdigest()
    if suffix in ('.h5','.hdf5'):
        import h5py
        with h5py.File(path,'r') as f:
            obj = f
            parts = selector.strip('/').split('/')
            need(all(x and x not in ('.','..') for x in parts), 'invalid HDF5 path')
            for part in parts:
                need(isinstance(obj,h5py.Group) and isinstance(obj.get(part,getlink=True),h5py.HardLink), 'external/soft links forbidden')
                obj = obj[part]
            need(isinstance(obj,h5py.Dataset) and not obj.is_virtual and not obj.external, 'only internal physical datasets')
            check_shape(obj.shape)
            need(obj.dtype.kind in 'iuf' and obj.compression in (None,'gzip','lzf') and obj.scaleoffset is None, 'unsupported data type/filter')
            data = numeric(obj[...]); shape = list(obj.shape); dtype = str(obj.dtype)
        fmt = 'HDF5'
    elif suffix == '.mat':
        from scipy.io import whosmat, loadmat
        entries = {name:(shape,kind) for name,shape,kind in whosmat(path)}
        need(selector in entries, 'MAT variable not found')
        shape,kind = entries[selector]; check_shape(shape)
        need(kind in ('double','single','int8','uint8','int16','uint16','int32','uint32','int64','uint64'), 'MAT numeric variable required')
        a = loadmat(path,variable_names=[selector],verify_compressed_data_integrity=True)[selector]
        data = numeric(a); shape = list(a.shape); dtype = str(a.dtype); fmt = 'MAT v5 numeric variable'
    elif suffix in ('.nc','.cdf'):
        from scipy.io import netcdf_file
        with netcdf_file(path,'r',mmap=True,maskandscale=False) as f:
            need(selector in f.variables, 'NetCDF variable not found')
            v = f.variables[selector]; check_shape(v.shape); a = np.array(v[:],copy=True); del v
            data = numeric(a); shape = list(a.shape); dtype = str(a.dtype)
        fmt = 'classic NetCDF (raw unscaled values)'
    elif suffix in ('.tif','.tiff'):
        import tifffile
        need(selector.isdecimal() and len(selector)<=5, 'TIFF zero-based page number required')
        i = int(selector)
        with tifffile.TiffFile(path) as f:
            need(i < len(f.pages), 'TIFF page out of range')
            page = f.pages[i]; check_shape(page.shape)
            need(page.dtype.kind in 'iuf' and len(page.shape) == 2, 'single grayscale numeric TIFF page required')
            a = page.asarray(); data = numeric(a); shape = list(a.shape); dtype = str(a.dtype)
        fmt = 'TIFF grayscale page (no georeferencing)'
    else:
        raise ValueError('unsupported file extension')
    need(hashlib.sha256(path.read_bytes()).hexdigest() == before, 'source file changed during conversion')
    return {'schema':'rhmath-scientific-array/1','format':fmt,'selector':selector,'shape':shape,'dtype':dtype,'sourceSha256':before,'data':data,'scope':'trusted local source, raw numeric values only; verify units, axes, missing values, scaling and metadata separately'}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('file'); p.add_argument('selector'); p.add_argument('--array-only',action='store_true')
    a = p.parse_args(); r = convert(a.file,a.selector)
    print(json.dumps(r['data'] if a.array_only else r,ensure_ascii=False,allow_nan=False))


if __name__ == '__main__':
    main()
