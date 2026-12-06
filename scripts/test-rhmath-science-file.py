import tempfile,pathlib,importlib.util,unittest
import numpy as np,h5py,tifffile
from scipy.io import savemat,netcdf_file
p=pathlib.Path(__file__).with_name('rhmath-science-file.py');s=importlib.util.spec_from_file_location('f',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class ScientificFileTests(unittest.TestCase):
    def test_formats(self):
        a=np.array([[1.,2.],[3.,4.]])
        with tempfile.TemporaryDirectory() as d:
            d=pathlib.Path(d); h=d/'a.h5'; mat=d/'a.mat'; nc=d/'a.nc'; tif=d/'a.tif'
            with h5py.File(h,'w') as f:
                f.create_dataset('x',data=a,compression='gzip'); f['link']=h5py.SoftLink('/x'); f['large']=np.zeros(65537); f['complex']=a+1j
            savemat(mat,{'x':a})
            with netcdf_file(nc,'w') as f:
                f.createDimension('x',2);f.createDimension('y',2);v=f.createVariable('a','d',('x','y'));v[:]=a
            tifffile.imwrite(tif,a)
            for path,sel in [(h,'x'),(mat,'x'),(nc,'a'),(tif,'0')]:
                with self.subTest(path=path):
                    r=m.convert(path,sel); self.assertEqual(r['data'],a.tolist());self.assertEqual(len(r['sourceSha256']),64)
            for path,sel in [(h,'link'),(h,'large'),(h,'complex'),(mat,'missing'),(nc,'missing'),(tif,'3')]:
                with self.subTest(path=path,selector=sel):
                    with self.assertRaises(ValueError): m.convert(path,sel)
    def test_inventory_and_slices(self):
        a=np.arange(400*300,dtype=np.float64).reshape(400,300)
        ranges=[[10,20,2],[1,10,3]];expected=a[10:20:2,1:10:3].tolist()
        with tempfile.TemporaryDirectory() as d:
            d=pathlib.Path(d);h=d/'big.h5';nc4=d/'big4.nc';nc=d/'big.nc';npy=d/'big.npy'
            for path in (h,nc4):
                with h5py.File(path,'w') as f:
                    group=f.create_group('g');group.create_dataset('x',data=a,chunks=(50,50));group['bad']=h5py.SoftLink('/g/x')
            with netcdf_file(nc,'w') as f:
                f.createDimension('x',400);f.createDimension('y',300);v=f.createVariable('x','d',('x','y'));v[:]=a
            np.save(npy,a)
            for path,sel in [(h,'/g/x'),(nc4,'/g/x'),(nc,'x'),(npy,'array')]:
                with self.subTest(path=path):
                    with self.assertRaises(ValueError):m.convert(path,sel)
                    r=m.convert(path,sel,ranges);self.assertEqual(r['data'],expected);self.assertEqual(r['sourceShape'],[400,300]);self.assertEqual(r['ranges'],ranges);self.assertEqual(r['schema'],'rhmath-scientific-window/1');self.assertEqual(r['shape'],[5,3])
                    for invalid in ([[0,400,1],[0,300,1]],[[0,10,0],[0,2,1]],[[0,401,1],[0,2,1]],[[True,10,1],[0,2,1]],[[0,10,1]]):
                        with self.assertRaises(ValueError):m.convert(path,sel,invalid)
            for path,sel in [(h,'/g'),(nc4,'/g'),(nc,'/'),(npy,'/')]:
                inv=m.describe(path,sel);self.assertEqual(inv['schema'],'rhmath-scientific-file-inventory/1');self.assertTrue(any(x['shape']==[400,300] for x in inv['items']))
            self.assertTrue(any(x['kind']=='unsupported-link' for x in m.describe(h,'/g')['items']))
            with self.assertRaises(ValueError):m.convert(h,'/g/bad',ranges)
            bad=d/'obj.npy';np.save(bad,np.array([object()],dtype=object))
            with self.assertRaises(ValueError):m.convert(bad,'array')
    def test_metadata_limit(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'many.h5'
            with h5py.File(p,'w') as f:
                for i in range(140):f.create_group(str(i))
            r=m.describe(p);self.assertEqual(len(r['items']),128);self.assertTrue(r['truncated'])
if __name__=='__main__':unittest.main()
