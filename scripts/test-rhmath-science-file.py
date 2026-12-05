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
if __name__=='__main__':unittest.main()
