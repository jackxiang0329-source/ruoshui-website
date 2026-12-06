"""Real local file integration tests, including numeric precision and archive bounds."""
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile
import numpy as np
import h5py
from scipy.io import savemat, netcdf_file
import tifffile

P=pathlib.Path(__file__).with_name('rhmath-science-file.py')
s=importlib.util.spec_from_file_location('science_file',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)

class Tests(unittest.TestCase):
    def test_npz_inventory_and_import(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'experiment.npz';x=np.arange(60,dtype=np.float32).reshape(3,4,5)
            for save in (np.savez,np.savez_compressed):
                save(p,signal=x,unused=np.array([object()],dtype=object))
                inventory=m.describe(p);entries={i['name']:i for i in inventory['items']}
                self.assertEqual(entries['signal']['shape'],[3,4,5]);self.assertEqual(entries['unused']['kind'],'unsupported-member')
                self.assertEqual(m.describe(p,'signal')['items'],[entries['signal']])
                self.assertEqual(m.convert(p,'signal')['data'],x.tolist())
                self.assertEqual(m.convert(p,'signal',[[0,3,2],[1,4,2],[0,5,2]])['data'],x[::2,1::2,::2].tolist())
                for key in ('/','unused','missing','../signal'):
                    with self.assertRaises(ValueError):m.convert(p,key)
            out=subprocess.check_output([sys.executable,str(P),str(p),'signal','--array-only'],text=True)
            self.assertEqual(json.loads(out),x.tolist())
    def test_archive_limits(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'data.npz';np.savez_compressed(p,big=np.zeros(65537),**{f'x{i}':np.ones(1) for i in range(130)})
            r=m.describe(p);self.assertTrue(r['truncated']);self.assertEqual(len(r['items']),128)
            with self.assertRaises(ValueError):m.convert(p,'big')
            self.assertEqual(m.convert(p,'big',[[0,4,1]])['data'],[0]*4)
            with warnings.catch_warnings():
                warnings.simplefilter('ignore',UserWarning)
                with zipfile.ZipFile(p,'w') as z:z.writestr('x.npy',b'bad');z.writestr('x.npy',b'bad')
            self.assertEqual(m.describe(p)['items'][0]['kind'],'unsupported-member')
            with self.assertRaises(ValueError):m.convert(p,'x')
    def test_header_budget(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'header.npz'
            with zipfile.ZipFile(p,'w',compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr('oversize.npy',b'\x93NUMPY\x02\x00'+(2000000).to_bytes(4,'little')+b' '*2000000)
            r=m.describe(p);self.assertEqual(r['items'][0]['kind'],'unsupported-member')
            with self.assertRaises(ValueError):m.convert(p,'oversize')
    def test_numeric_precision(self):
        limit=2**53-1
        self.assertEqual(m.numeric(np.array([-limit,limit],dtype=np.int64)),[-limit,limit])
        self.assertEqual(m.numeric(np.array([limit],dtype=np.uint64)),[limit])
        for a in (np.array([-2**63],dtype=np.int64),np.array([2**64-1],dtype=np.uint64),np.array([np.nan]),np.array([np.inf])):
            with self.assertRaises(ValueError):m.numeric(a)
        if np.dtype(np.longdouble).itemsize>8:
            with self.assertRaises(ValueError):m.numeric(np.ones(1,dtype=np.longdouble))
    def test_other_formats(self):
        with tempfile.TemporaryDirectory() as d:
            d=pathlib.Path(d);x=np.arange(12,dtype=np.float64).reshape(3,4)
            h=d/'x.h5';n=d/'x.nc';a=d/'x.npy';mat=d/'x.mat';t=d/'x.tif'
            with h5py.File(h,'w') as f:f.create_dataset('x',data=x);f.create_dataset('null',dtype='f4')
            with netcdf_file(n,'w') as f:
                f.createDimension('r',3);f.createDimension('c',4);f.createVariable('x','d',('r','c'))[:]=x
            np.save(a,x);savemat(mat,{'x':x});tifffile.imwrite(t,x)
            for p,key in ((h,'x'),(n,'x'),(a,'array'),(mat,'x'),(t,'0')):
                self.assertEqual(m.convert(p,key)['data'],x.tolist())
            with self.assertRaisesRegex(ValueError,'null HDF5'):m.convert(h,'null')

if __name__=='__main__':unittest.main()
