import importlib.util, pathlib, unittest, json
import numpy as np
import torch
P=pathlib.Path(__file__).with_name('rhmath-accelerated.py'); s=importlib.util.spec_from_file_location('accelerated',P); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
CASES={
 'torch_device_pca':{'features':[[1,0],[2,0],[3,0]],'components':1,'device':'cpu'},
 'torch_device_ridge':{'features':[[0],[1],[2]],'targets':[1,3,5],'penalties':[1,2],'device':'cpu'},
 'torch_device_gp':{'features':[[0],[1]],'targets':[1,2],'prediction':[[0],[.5]],'lengthScale':1,'signalSD':1,'noiseSD':.1,'device':'cpu'},
 'torch_device_svd':{'matrix':[[3,0],[0,1]],'rank':1,'device':'cpu'},
}
class AcceleratedTests(unittest.TestCase):
 def test_reference(self):
  r={k:m.run(k,v) for k,v in CASES.items()}; json.dumps(r,allow_nan=False)
  self.assertAlmostEqual(r['torch_device_pca']['explainedVariance'][0],1)
  self.assertTrue(np.allclose(r['torch_device_ridge']['coefficients'],[[4/3],[1]]))
  self.assertTrue(np.allclose(r['torch_device_svd']['approximation'],[[3,0],[0,0]]))
  self.assertAlmostEqual(r['torch_device_svd']['relativeError'],1/np.sqrt(10))
  x=np.array([0,1]); z=np.array([0,.5]); K=np.exp(-.5*(x[:,None]-x)**2)+.01*np.eye(2); C=np.exp(-.5*(x[:,None]-z)**2)
  self.assertTrue(np.allclose(r['torch_device_gp']['mean'],C.T@np.linalg.solve(K,[1,2])))
  self.assertTrue(np.allclose(r['torch_device_gp']['latentVariance'],1-np.sum(C*np.linalg.solve(K,C),axis=0)))
 def test_invalid(self):
  for op,p in CASES.items():
   with self.subTest(op=op):
    with self.assertRaises(ValueError):m.run(op,{**p,'device':'auto'})
    with self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
    if not torch.cuda.is_available():
     with self.assertRaisesRegex(ValueError,'CUDA unavailable'):m.run(op,{**p,'device':'cuda'})
 @unittest.skipUnless(torch.cuda.is_available(),'CUDA device not available')
 def test_cuda_matches_cpu(self):
  for op,p in CASES.items():
   with self.subTest(op=op):
    a=m.run(op,p); b=m.run(op,{**p,'device':'cuda'}); self.assertEqual(b['device'],'cuda')
    keys={'torch_device_pca':['explainedVariance'],'torch_device_ridge':['coefficients','intercepts'],'torch_device_gp':['mean','latentVariance'],'torch_device_svd':['singularValues','approximation']}[op]
    for k in keys:self.assertTrue(np.allclose(a[k],b[k],atol=1e-8,rtol=1e-7),k)
if __name__=='__main__':unittest.main()
