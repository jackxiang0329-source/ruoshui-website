import importlib.util,pathlib,tempfile,unittest,hashlib
import numpy as np
import h5py
from scipy.io import netcdf_file
P=pathlib.Path(__file__).with_name('rhmath-array-slice.py');s=importlib.util.spec_from_file_location('window',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_hdf5_window(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'data.h5'
   with h5py.File(p,'w') as f:
    a=f.create_dataset('a',shape=(10000,10000),dtype='f4',chunks=(100,100),compression='gzip',fillvalue=3);a[4:8,5:9]=np.arange(16).reshape(4,4);f['alias']=h5py.SoftLink('/a');f['remote']=h5py.ExternalLink('other.h5','a')
   r=m.convert(p,'a',[[4,8,2],[5,9,2]]);self.assertEqual(r['sourceShape'],[10000,10000]);self.assertEqual(r['data'],[[0,2],[8,10]]);self.assertEqual(r['sourceSha256'],hashlib.sha256(p.read_bytes()).hexdigest())
   for selector,ranges in [('alias',[[0,1,1],[0,1,1]]),('remote',[[0,1,1],[0,1,1]]),('a',[[0,10000,1],[0,10000,1]]),('a',[[0,1,0],[0,1,1]]),('a',[[0,1,1]])]:
    with self.subTest(selector=selector,ranges=ranges),self.assertRaises(ValueError):m.convert(p,selector,ranges)
 def test_npy_and_hdf_netcdf(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);x=np.arange(60,dtype=np.float32).reshape(3,4,5);npy=root/'a.npy';nc=root/'a.nc'
   np.save(npy,x)
   with h5py.File(nc,'w') as f:f.create_dataset('a',data=x,chunks=(1,4,5))
   ranges=[[1,3,1],[0,4,2],[1,5,2]]
   for p,s in [(npy,'array'),(nc,'a')]:
    r=m.convert(p,s,ranges);self.assertEqual(r['data'],x[1:3,::2,1::2].tolist());self.assertEqual(r['ranges'],ranges)
   with self.assertRaises(ValueError):m.convert(npy,'bad',ranges)
   bad=root/'bad.npy';np.save(bad,np.array([object()],dtype=object))
   with self.assertRaises(ValueError):m.convert(bad,'array',[[0,1,1]])
 def test_netcdf_window(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'data.nc';x=np.arange(60,dtype=np.float32).reshape(3,4,5)
   with netcdf_file(p,'w') as f:
    for name,n in zip('xyz',x.shape):f.createDimension(name,n)
    v=f.createVariable('v','f',('x','y','z'));v[:]=x
   r=m.convert(p,'v',[[1,3,1],[0,4,2],[1,5,2]]);self.assertEqual(r['data'],x[1:3,::2,1::2].tolist());self.assertEqual(r['shape'],[2,2,2])
   with self.assertRaises(ValueError):m.convert(p,'absent',[[0,1,1]]*3)
 def test_npz_windows(self):
  import json
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'data.npz';x=np.arange(60000,dtype=np.float32).reshape(100,200,3);ranges=[[1,100,25],[2,200,40],[0,3,2]]
   for save in (np.savez,np.savez_compressed):
    save(p,signal=x,unused=np.array([object()],dtype=object))
    r=m.convert(p,'signal',ranges);self.assertEqual(r['data'],x[1:100:25,2:200:40,::2].tolist());self.assertEqual(r['sourceShape'],[100,200,3]);self.assertEqual(r['sourceSha256'],hashlib.sha256(p.read_bytes()).hexdigest());json.dumps(r,allow_nan=False)
    for key in ('absent','unused','../signal','a/b'):
     with self.subTest(key=key),self.assertRaises(ValueError):m.convert(p,key,ranges)
 def test_npz_resource_limits(self):
  import io,zipfile,warnings
  from unittest.mock import patch
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'data.npz';np.savez_compressed(p,x=np.zeros(1000))
   with patch.object(m,'MAX_NPZ_MEMBER',1024),self.assertRaisesRegex(ValueError,'size or compression'):m.convert(p,'x',[[0,1,1]])
   with patch.object(m,'MAX_FILE',32),self.assertRaisesRegex(ValueError,'during hashing'):m.fingerprint(p)
   with patch.object(m,'MAX_NPZ_ITEMS',0),self.assertRaisesRegex(ValueError,'member count'):m.convert(p,'x',[[0,1,1]])
   buffer=io.BytesIO();np.save(buffer,np.arange(3));data=buffer.getvalue()
   with warnings.catch_warnings():
    warnings.simplefilter('ignore',UserWarning)
    with zipfile.ZipFile(p,'w') as z:z.writestr('x.npy',data);z.writestr('x.npy',data)
   with self.assertRaisesRegex(ValueError,'ambiguous'):m.convert(p,'x',[[0,1,1]])
 def test_numeric_precision_boundaries(self):
  import json
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'data.npy';limit=2**53-1
   for dtype,values in [(np.int64,[-limit,limit]),(np.uint64,[0,limit])]:
    np.save(p,np.array(values,dtype=dtype));r=m.convert(p,'array',[[0,2,1]]);self.assertEqual(json.loads(json.dumps(r))['data'],values)
   for dtype,value in [(np.int64,-2**63),(np.uint64,2**64-1),(np.uint64,2**53)]:
    np.save(p,np.array([value],dtype=dtype))
    with self.assertRaisesRegex(ValueError,'not exactly representable'):m.convert(p,'array',[[0,1,1]])
   if np.dtype(np.longdouble).itemsize>8:
    np.save(p,np.array([1],dtype=np.longdouble))
    with self.assertRaisesRegex(ValueError,'64 bits'):m.convert(p,'array',[[0,1,1]])
   p=pathlib.Path(d)/'null.h5'
   with h5py.File(p,'w') as f:f.create_dataset('null',dtype='f4')
   with self.assertRaisesRegex(ValueError,'null HDF5'):m.convert(p,'null',[[0,1,1]])
if __name__=='__main__':unittest.main()
