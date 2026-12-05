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
if __name__=='__main__':unittest.main()
