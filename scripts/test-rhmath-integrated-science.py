import importlib.util,pathlib,unittest,json,math
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-integrated-science.py');s=importlib.util.spec_from_file_location('science',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CASES={
 'scipy_discrete_lqr':{'A':[[1]],'B':[[1]],'Q':[[1]],'R':[[1]]},
 'scipy_michaelis_menten':{'substrate':[1,2,3,4,8],'velocity':[2,3,3.6,4,4.8]},
 'scipy_idw_interpolation':{'points':[[0,0],[2,0]],'values':[2,4],'query':[[0,0],[1,0]],'neighbors':2,'power':2},
 'scipy_savgol':{'samples':[0,1,4,9,16,25,36],'window':5,'order':2,'derivative':1,'spacing':1},
 'scipy_ks_two_sample':{'a':[0,1,2,3],'b':[0,1,2,3]},
 'numpy_gc_windows':{'sequence':'GCATNN','window':2,'stride':2},
 'numpy_hhi_concentration':{'weights':[1,1,1,1]},
 'scipy_image_morphology':{'mask':[[0,0,0],[0,1,0],[0,0,0]],'radius':1,'method':'dilation'},
 'scipy_dirichlet_marginals':{'counts':[2,3],'prior':[1,1],'confidence':.95},
 'numpy_diffusion_modes':{'length':1,'diffusivity':.1,'coefficients':[2],'positions':[0,.5,1],'times':[0,1]},
}
class Tests(unittest.TestCase):
 def test_all_defaults(self):
  self.assertEqual(set(CASES),set(m.OPS))
  for op,p in CASES.items():
   with self.subTest(op=op):
    r=m.run(op,p);json.dumps(r,allow_nan=False);self.assertIsInstance(r['scope'],str)
    with self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
 def test_references(self):
  def run(op):return m.run(op,CASES[op])
  self.assertAlmostEqual(run('scipy_discrete_lqr')['riccati'][0][0],(1+math.sqrt(5))/2)
  r=run('scipy_michaelis_menten');self.assertAlmostEqual(r['vmax'],6,places=6);self.assertAlmostEqual(r['km'],2,places=6)
  self.assertEqual(run('scipy_idw_interpolation')['values'],[2,3])
  self.assertTrue(np.allclose(run('scipy_savgol')['values'],2*np.arange(7)))
  self.assertEqual(run('scipy_ks_two_sample')['statistic'],0)
  self.assertEqual(run('numpy_gc_windows')['gcFraction'],[1,0,None])
  self.assertEqual(run('numpy_hhi_concentration')['effectiveNumber'],4)
  self.assertEqual(run('scipy_image_morphology')['foregroundPixels'],5)
  self.assertTrue(np.allclose(run('scipy_dirichlet_marginals')['means'],[3/7,4/7]))
  self.assertTrue(np.allclose(run('numpy_diffusion_modes')['values'],[[0,2,0],[0,2*math.exp(-.1*math.pi**2),0]]))
 def test_invalid(self):
  bad={'scipy_discrete_lqr':{'R':[[0]]},'scipy_michaelis_menten':{'substrate':[1,1,1,1,1]},'scipy_idw_interpolation':{'points':[[0,0],[0,0]]},'scipy_savgol':{'window':4},'scipy_ks_two_sample':{'a':[0]},'numpy_gc_windows':{'sequence':'GCATXX'},'numpy_hhi_concentration':{'weights':[0,0]},'scipy_image_morphology':{'method':'unknown'},'scipy_dirichlet_marginals':{'prior':[0,1]},'numpy_diffusion_modes':{'diffusivity':0}}
  for op,p in bad.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],**p})
if __name__=='__main__':unittest.main()
