"""Local trusted-file conversion to bounded numeric JSON. No server endpoint."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

MAX_FILE = 16_000_000
MAX_CELLS = 65536
MAX_SLICED_FILE = 64_000_000
MAX_ITEMS = 128


def need(ok, message):
    if not ok:
        raise ValueError(message)


def check_shape(shape):
    need(1 <= len(shape) <= 3 and all(0 < int(x) <= MAX_CELLS for x in shape), 'rank/shape outside bounds')
    need(int(np.prod(shape, dtype=object)) <= MAX_CELLS, 'too many array elements')


def numeric(value):
    a = np.asarray(value)
    check_shape(a.shape)
    need(a.dtype.kind in 'iuf' and a.dtype.itemsize<=8 and np.isfinite(a).all(), 'finite real numeric arrays only')
    if a.dtype.kind in 'iu':
        need(int(a.min())>=-(2**53-1) and int(a.max())<=2**53-1, 'integer not exactly representable in JSON/JavaScript')
    need(np.max(np.abs(a.astype(np.float64))) <= 1e30, 'magnitude outside bounds')
    return a.tolist()


def fingerprint(path):
    h=hashlib.sha256()
    total=0
    with path.open('rb') as stream:
        while True:
            chunk=stream.read(1024*1024)
            if not chunk: break
            total+=len(chunk)
            need(total<=MAX_SLICED_FILE,'source exceeded size budget during hashing')
            h.update(chunk)
    return h.hexdigest()


def checked_file(path, limit=MAX_FILE):
    path=Path(path)
    need(path.is_file() and 0<path.stat().st_size<=limit,'trusted local file required, file size outside budget')
    return path


def selection(shape, ranges):
    """Validate positive-stride explicit half-open slices before allocating."""
    if ranges is None:
        check_shape(shape)
        return tuple(slice(None) for _ in shape)
    need(1<=len(shape)<=3 and isinstance(ranges,list) and len(ranges)==len(shape),'slice rank mismatch')
    out=[]; lengths=[]
    for n,r in zip(shape,ranges):
        need(isinstance(r,list) and len(r)==3 and all(type(v) is int for v in r),'slice must be [start,stop,step] integers')
        a,b,k=r
        need(0<=a<b<=n and 1<=k<=n,'slice bounds outside dimension')
        out.append(slice(a,b,k)); lengths.append((b-a+k-1)//k)
    check_shape(lengths)
    return tuple(out)


def hdf_object(f, selector):
    import h5py
    obj=f
    parts=selector.strip('/').split('/') if selector!='/' else []
    need(all(x and x not in ('.','..') for x in parts),'invalid HDF5 path')
    for part in parts:
        need(isinstance(obj,h5py.Group) and isinstance(obj.get(part,getlink=True),h5py.HardLink),'external/soft links forbidden')
        obj=obj[part]
    return obj


def hdf_numeric(obj):
    import h5py
    need(isinstance(obj,h5py.Dataset) and not obj.is_virtual and not obj.external,'only internal physical datasets')
    need(obj.shape is not None,'null HDF5 dataset has no numeric array')
    need(obj.dtype.kind in 'iuf' and obj.dtype.itemsize<=8 and obj.compression in (None,'gzip','lzf') and obj.scaleoffset is None,'unsupported data type/filter')
    plist=obj.id.get_create_plist();need(all(plist.get_filter(i)[0] in (1,2,3,32000) for i in range(plist.get_nfilters())),'unsupported HDF5 filter')
    if obj.chunks:
        need(int(np.prod(obj.chunks,dtype=object))*obj.dtype.itemsize<=16_000_000,'decompressed chunk exceeds budget')


def hdf_format(path):
    if path.suffix.lower() in ('.h5','.hdf5'): return True
    if path.suffix.lower() in ('.nc','.cdf'):
        import h5py
        return h5py.is_hdf5(path)
    return False


def npz_metadata(path, selector='/'):
    """Read bounded NPY headers only, without loading pickle or array payloads."""
    import zipfile
    import io
    from collections import Counter
    from numpy.lib import format as npformat
    with zipfile.ZipFile(path) as archive:
        entries=archive.infolist();need(len(entries)<=1024,'NPZ member count exceeds budget')
        counts=Counter(i.filename for i in entries)
        if selector!='/':
            need('/' not in selector and '\\' not in selector and selector not in ('.','..'),'invalid NPZ key')
            entries=[i for i in entries if i.filename==selector+'.npy'];need(len(entries)==1,'NPZ member missing or ambiguous')
        items=[]
        for i in entries[:MAX_ITEMS]:
            name=i.filename[:-4] if i.filename.endswith('.npy') else i.filename
            row={'name':name,'kind':'unsupported-member','shape':None,'dtype':None}
            if i.filename.endswith('.npy') and '/' not in name and '\\' not in name and name not in ('','.','..') and len(name)<=300 and counts[i.filename]==1 and 0<i.file_size<=128_000_000 and i.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED) and not i.flag_bits&1:
                try:
                    with archive.open(i) as stream:
                        version=npformat.read_magic(stream)
                        reader={(1,0):npformat.read_array_header_1_0,(2,0):npformat.read_array_header_2_0}.get(version)
                        need(reader is not None,'unsupported NPY header version')
                        length_bytes=2 if version==(1,0) else 4
                        prefix=stream.read(length_bytes);need(len(prefix)==length_bytes,'truncated NPY header')
                        length=int.from_bytes(prefix,'little');need(length<=10000,'NPY header exceeds budget')
                        header=stream.read(length);need(len(header)==length,'truncated NPY header')
                        shape,_,dtype=reader(io.BytesIO(prefix+header),max_header_size=10000)
                    row.update(shape=list(shape),dtype=str(dtype),kind='array' if dtype.kind in 'iuf' and dtype.itemsize<=8 else 'unsupported-member')
                except (ValueError,EOFError,zipfile.BadZipFile):pass
            items.append(row)
        return items,len(entries)>MAX_ITEMS


def window_module():
    import importlib.util
    spec=importlib.util.spec_from_file_location('rhmath_array_slice',Path(__file__).with_name('rhmath-array-slice.py'));module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module


def describe(path, selector='/'):
    """Bounded metadata inventory; no dataset payload decoding."""
    need(isinstance(selector,str) and 0<len(selector)<=300,'invalid selector')
    path=checked_file(path,MAX_SLICED_FILE); before=fingerprint(path);suffix=path.suffix.lower();items=[];truncated=False
    def add(name,kind,shape=None,dtype=None):
        items.append({'name':name,'kind':kind,'shape':list(shape) if shape is not None else None,'dtype':str(dtype) if dtype is not None else None})
    if hdf_format(path):
        import h5py
        with h5py.File(path,'r') as f:
            obj=hdf_object(f,selector)
            if isinstance(obj,h5py.Dataset):
                add(selector,'dataset',obj.shape,obj.dtype)
            else:
                need(isinstance(obj,h5py.Group),'HDF5 group required')
                from itertools import islice
                for name in islice(obj.keys(),MAX_ITEMS):
                    link=obj.get(name,getlink=True)
                    if not isinstance(link,h5py.HardLink):add(name,'unsupported-link');continue
                    child=obj[name]
                    if isinstance(child,h5py.Dataset):add(name,'dataset',child.shape,child.dtype)
                    else:add(name,'group')
                truncated=len(obj)>MAX_ITEMS
        fmt='HDF5 / NetCDF4 raw storage'
    elif suffix=='.npy':
        need(selector in ('/','array'),'NPY selector must be array')
        a=np.load(path,mmap_mode='r',allow_pickle=False)
        need(isinstance(a,np.ndarray),'NPY array required')
        add('array','array',a.shape,a.dtype);fmt='NumPy NPY'
        del a
    elif suffix=='.npz':
        items,truncated=npz_metadata(path,selector);fmt='NumPy NPZ'
    elif suffix=='.mat':
        from scipy.io import whosmat
        entries=whosmat(path);truncated=len(entries)>MAX_ITEMS
        for name,shape,kind in entries[:MAX_ITEMS]:add(name,'variable',shape,kind)
        fmt='MAT v5'
    elif suffix in ('.nc','.cdf'):
        from scipy.io import netcdf_file
        from itertools import islice
        with netcdf_file(path,'r',mmap=True,maskandscale=False) as f:
            truncated=len(f.variables)>MAX_ITEMS
            for name in islice(f.variables,MAX_ITEMS):
                v=f.variables[name];add(name,'variable',v.shape,v.data.dtype);del v
        fmt='classic NetCDF'
    elif suffix in ('.tif','.tiff'):
        import tifffile
        with tifffile.TiffFile(path) as f:
            truncated=len(f.pages)>MAX_ITEMS
            for i,page in enumerate(f.pages[:MAX_ITEMS]):add(str(i),'page',page.shape,page.dtype)
        fmt='TIFF'
    else:raise ValueError('unsupported file extension')
    need(fingerprint(path)==before,'source file changed during inspection')
    return {'schema':'rhmath-scientific-file-inventory/1','format':fmt,'selector':selector,'sourceSha256':before,'items':items,'truncated':truncated,'scope':'trusted local metadata only; listed entries may be unsupported for numeric import; no axis, units, or missing-value interpretation'}


def convert(path, selector, ranges=None):
    path=checked_file(path,MAX_SLICED_FILE if ranges is not None else MAX_FILE)
    need(isinstance(selector,str) and 0 < len(selector) <= 300, 'explicit dataset/variable/page selector required')
    if ranges is not None:
        need(isinstance(ranges,list) and 1<=len(ranges)<=3,'browser-compatible slice rank must be 1–3')
        return window_module().convert(path,selector,ranges)
    suffix = path.suffix.lower()
    before=fingerprint(path)
    if hdf_format(path):
        import h5py
        with h5py.File(path,'r') as f:
            obj=hdf_object(f,selector);hdf_numeric(obj)
            source_shape=list(obj.shape);sl=selection(obj.shape,ranges)
            a=obj[sl];data=numeric(a);shape=list(a.shape);dtype=str(a.dtype)
        fmt='HDF5' if suffix in ('.h5','.hdf5') else 'NetCDF4 HDF5 storage (raw unscaled values)'
    elif suffix=='.npy':
        need(selector=='array','NPY selector must be array')
        a=np.load(path,mmap_mode='r',allow_pickle=False);need(isinstance(a,np.ndarray) and a.dtype.kind in 'iuf','numeric NPY required')
        source_shape=list(a.shape);b=a[selection(a.shape,ranges)];data=numeric(b);shape=list(b.shape);dtype=str(b.dtype);fmt='NumPy NPY';del b,a
    elif suffix=='.npz':
        need(selector!='/','explicit NPZ array key required')
        items,_=npz_metadata(path,selector);item=items[0];need(item['kind']=='array','numeric NPZ member required');check_shape(item['shape'])
        r=window_module().convert(path,selector,[[0,n,1] for n in item['shape']]);need(r['sourceSha256']==before,'source file changed during conversion')
        data=r['data'];shape=r['shape'];dtype=r['dtype'];fmt='NumPy NPZ'
    elif suffix == '.mat':
        need(ranges is None,'MAT slicing is not supported; convert a bounded complete variable')
        from scipy.io import whosmat, loadmat
        listed=whosmat(path);entries={name:(shape,kind) for name,shape,kind in listed};need(len(entries)==len(listed),'duplicate MAT variable names')
        need(selector in entries, 'MAT variable not found')
        shape,kind = entries[selector]; check_shape(shape)
        need(kind in ('double','single','int8','uint8','int16','uint16','int32','uint32','int64','uint64'), 'MAT numeric variable required')
        a = loadmat(path,variable_names=[selector],verify_compressed_data_integrity=True)[selector]
        data = numeric(a); shape = list(a.shape); dtype = str(a.dtype); fmt = 'MAT v5 numeric variable'
    elif suffix in ('.nc','.cdf'):
        from scipy.io import netcdf_file
        with netcdf_file(path,'r',mmap=True,maskandscale=False) as f:
            need(selector in f.variables, 'NetCDF variable not found')
            v=f.variables[selector];source_shape=list(v.shape);a=np.array(v[selection(v.shape,ranges)],copy=True);del v
            data = numeric(a); shape = list(a.shape); dtype = str(a.dtype)
        fmt = 'classic NetCDF (raw unscaled values)'
    elif suffix in ('.tif','.tiff'):
        need(ranges is None,'TIFF slicing is not supported; convert a bounded complete page')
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
    need(fingerprint(path)==before,'source file changed during conversion')
    result={'schema':'rhmath-scientific-array/1','format':fmt,'selector':selector,'shape':shape,'dtype':dtype,'sourceSha256':before,'data':data,'scope':'trusted local source, raw numeric values only; verify units, axes, missing values, scaling and metadata separately'}
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('file');p.add_argument('selector',nargs='?',default='/');p.add_argument('--array-only',action='store_true');p.add_argument('--inspect',action='store_true');p.add_argument('--slice',dest='ranges',help='JSON [[start,stop,step], ...]')
    a=p.parse_args()
    if a.inspect:
        need(not a.array_only and a.ranges is None,'inspection cannot be combined with slicing or array-only');r=describe(a.file,a.selector)
    else:r=convert(a.file,a.selector,json.loads(a.ranges) if a.ranges is not None else None)
    print(json.dumps(r['data'] if a.array_only else r,ensure_ascii=False,allow_nan=False))


if __name__ == '__main__':
    main()
