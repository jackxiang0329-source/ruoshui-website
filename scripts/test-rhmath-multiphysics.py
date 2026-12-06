import importlib.util, pathlib, unittest, json
import numpy as np
from scipy.stats import hypergeom, t
P=pathlib.Path(__file__).with_name('rhmath-multiphysics.py'); s=importlib.util.spec_from_file_location('multi',P); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
CASES={
 'scipy_poisson_3d':{'source':[[[1,1],[1,1]],[[1,1],[1,1]]],'spacing':[1,1,1]},
 'numpy_gray_scott':{'u':[[1]*3 for _ in range(3)],'v':[[0]*3 for _ in range(3)],'diffusionU':.16,'diffusionV':.08,'feed':.035,'kill':.06,'dt':.1,'steps':10},
 'scipy_ordinary_kriging':{'coordinates':[[0,0],[1,0],[0,1]],'values':[2,3,4],'prediction':[[0,0],[.5,.5]],'range':1,'sill':1,'nugget':0},
 'scipy_spectral_unmix':{'basis':[[1,0],[0,1],[1,1]],'spectra':[[2,1],[3,4],[5,5]]},
 'scipy_gene_set_enrichment':{'universe':['a','b','c','d','e','f'],'selected':['a','b'],'geneSets':[['a','b'],['c','d'],['a','c']]},
 'scipy_variant_association':{'dosage':[[0,1],[1,0],[2,1],[0,2],[1,1],[2,0],[0,0],[1,2]],'phenotype':[1,3,4,3,4,7,1,6],'covariates':[[0],[0],[0],[1],[1],[1],[0],[1]]},
 'numpy_periodic_neighbors':{'fractional':[[.05,.5,.5],[.95,.5,.5],[.5,.5,.5]],'box':[10,10,10],'cutoff':1.5},
 'scipy_thermal_quantum':{'hamiltonian':[[0,0],[0,1]],'thermalEnergy':1},
}
class MultiphysicsTests(unittest.TestCase):
 def test_reference(self):
  r={op:m.run(op,p) for op,p in CASES.items()}; json.dumps(r,allow_nan=False)
  self.assertTrue(np.allclose(r['scipy_poisson_3d']['values'],1/3)); self.assertLess(r['scipy_poisson_3d']['relativeResidual'],1e-12)
  self.assertTrue(np.allclose(r['numpy_gray_scott']['u'],1)); self.assertTrue(np.allclose(r['numpy_gray_scott']['v'],0))
  self.assertAlmostEqual(r['scipy_ordinary_kriging']['predictions'][0],2); self.assertAlmostEqual(r['scipy_ordinary_kriging']['latentVariance'][0],0); self.assertLess(r['scipy_ordinary_kriging']['weightSumError'],1e-12)
  self.assertTrue(np.allclose(r['scipy_spectral_unmix']['weights'],[[2,3],[1,4]])); self.assertTrue(np.allclose(r['scipy_spectral_unmix']['residualNorm'],0))
  self.assertAlmostEqual(r['scipy_gene_set_enrichment']['sets'][0]['pValue'],1/15); self.assertAlmostEqual(r['scipy_gene_set_enrichment']['sets'][0]['adjustedP'],.2)
  c=CASES['scipy_variant_association']; y=np.array(c['phenotype']); z=np.array(c['covariates']); g=np.array(c['dosage']);
  for i,row in enumerate(r['scipy_variant_association']['variants']):
   X=np.column_stack((np.ones(len(y)),z,g[:,i])); beta=np.linalg.lstsq(X,y,rcond=None)[0]; v=np.sum((y-X@beta)**2)/(len(y)-X.shape[1]); se=np.sqrt(v*np.linalg.inv(X.T@X)[-1,-1]); self.assertAlmostEqual(row['beta'],beta[-1]); self.assertAlmostEqual(row['se'],se); self.assertAlmostEqual(row['pValue'],2*t.sf(abs(beta[-1]/se),len(y)-X.shape[1]))
  self.assertEqual(r['numpy_periodic_neighbors']['coordinationNumbers'],[1,1,0]); self.assertAlmostEqual(r['numpy_periodic_neighbors']['pairs'][0][2],1)
  w=np.exp(-np.array([0,1])); w/=w.sum(); self.assertTrue(np.allclose(r['scipy_thermal_quantum']['densityMatrix'],np.diag(w))); self.assertAlmostEqual(r['scipy_thermal_quantum']['trace'],1)
 def test_invalid(self):
  cases=[('scipy_poisson_3d','spacing',[0,1,1]),('numpy_gray_scott','dt',5),('scipy_ordinary_kriging','coordinates',[[0,0],[0,0],[0,1]]),('scipy_spectral_unmix','basis',[[1,1],[1,1],[1,1]]),('scipy_gene_set_enrichment','selected',['z']),('scipy_variant_association','dosage',[[3,1]]*8),('numpy_periodic_neighbors','cutoff',6),('scipy_thermal_quantum','hamiltonian',[[0,1],[0,1]])]
  for op,key,value in cases:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],key:value})
  for op,p in CASES.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
 def test_gray_scott_periodic_reference(self):
  rng=np.random.default_rng(47)
  for shape in ((3,4),(32,40),(64,64)):
   u=rng.uniform(.7,1,shape);v=rng.uniform(0,.2,shape);p={**CASES['numpy_gray_scott'],'u':u.tolist(),'v':v.tolist(),'steps':200}
   def lap(a):return sum(np.roll(a,s,axis=i) for s in (-1,1) for i in (0,1))-4*a
   for _ in range(p['steps']):
    uvv=u*v*v;u,v=u+p['dt']*(p['diffusionU']*lap(u)-uvv+p['feed']*(1-u)),v+p['dt']*(p['diffusionV']*lap(v)+uvv-(p['feed']+p['kill'])*v)
   r=m.run('numpy_gray_scott',p);np.testing.assert_allclose(r['u'],u,rtol=1e-12,atol=1e-12);np.testing.assert_allclose(r['v'],v,rtol=1e-12,atol=1e-12)
 def test_enrichment_vector_reference(self):
  rng=np.random.default_rng(17);universe=[str(i) for i in range(1000)];selected=universe[:100];sets=[rng.choice(universe,size=i+1,replace=False).tolist() for i in range(128)]
  r=m.run('scipy_gene_set_enrichment',{'universe':universe,'selected':selected,'geneSets':sets})['sets']
  expected=np.array([hypergeom.sf(len(set(g)&set(selected))-1,1000,len(g),100) for g in sets]);order=np.argsort(expected);adjusted=np.empty_like(expected);adjusted[order]=np.minimum(1,np.minimum.accumulate((expected[order]*len(sets)/np.arange(1,len(sets)+1))[::-1])[::-1])
  np.testing.assert_allclose([row['pValue'] for row in r],expected,rtol=1e-13,atol=0);np.testing.assert_allclose([row['adjustedP'] for row in r],adjusted,rtol=1e-13,atol=0)
 def test_quantum_low_temperature_and_numeric_bound(self):
  import warnings
  with warnings.catch_warnings():
   warnings.simplefilter('error',RuntimeWarning)
   r=m.run('scipy_thermal_quantum',{'hamiltonian':[[0,0],[0,1e10]],'thermalEnergy':1e-320})
  self.assertEqual(r['probabilities'],[1.,0.]);self.assertAlmostEqual(r['trace'],1);self.assertEqual(r['entropyOverKB'],0)
  with self.assertRaises(ValueError):m.run('scipy_thermal_quantum',{'hamiltonian':[[10**400]],'thermalEnergy':1})
if __name__=='__main__':unittest.main()
