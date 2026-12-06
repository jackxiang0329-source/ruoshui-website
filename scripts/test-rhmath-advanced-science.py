import importlib.util as iu,pathlib,math,json,unittest
import numpy as np
R=pathlib.Path(__file__).parent;s=iu.spec_from_file_location('a',R/'rhmath-advanced-science.py');a=iu.module_from_spec(s);s.loader.exec_module(a)
T={
'scipy_periodic_navier_stokes':dict(vorticity=[[math.sin(2*math.pi*i/8)*math.sin(2*math.pi*j/8) for j in range(8)] for i in range(8)],viscosity=.1,dt=.01,steps=10),
'scipy_competing_risks':dict(times=[1,2,3,4],events=[1,2,0,1]),
'scipy_meta_paule_mandel':dict(effects=[1,2,3],variances=[1,1,1]),
'sklearn_nested_logistic':dict(features=[[i] for i in range(24)],labels=[int(i>=12) for i in range(24)],folds=3,seed=7),
'biopython_neighbor_joining':dict(names=['a','b','c'],sequences=['AAAA','AAAT','TTTT']),
'rdkit_morgan_similarity':dict(smiles=['CCO','CCO','CC'],radius=2),
'networkx_louvain':dict(nodeCount=6,edges=[[0,1],[1,2],[0,2],[3,4],[4,5],[3,5]],seed=7),
'pyproj_raster_resample':dict(raster=[[1,2],[3,4]],sourceBounds=[0,0,2,2],targetBounds=[0,0,2,2],sourceEPSG=4326,targetEPSG=4326,targetShape=[2,2],nodata=-9999)}
class Tests(unittest.TestCase):
 def test_defaults(self):
  r={op:a.run(op,p) for op,p in T.items()};json.dumps(r,allow_nan=False);self.assertEqual(set(r),set(a.OPS));
  p=T['scipy_periodic_navier_stokes'];self.assertLess(np.max(abs(np.array(r['scipy_periodic_navier_stokes']['vorticity'])-np.array(p['vorticity'])*math.exp(-.02))),1e-9);self.assertLess(r['scipy_periodic_navier_stokes']['maxDivergence'],1e-12)
  c=r['scipy_competing_risks'];self.assertAlmostEqual(c['incidence1'],.75);self.assertAlmostEqual(c['incidence2'],.25);self.assertAlmostEqual(c['massError'],0)
  self.assertAlmostEqual(r['scipy_meta_paule_mandel']['effect'],2);self.assertAlmostEqual(r['scipy_meta_paule_mandel']['tauSquared'],0)
  self.assertGreater(r['sklearn_nested_logistic']['auc'],.8);self.assertIn('a:',r['biopython_neighbor_joining']['newick']);self.assertEqual(r['rdkit_morgan_similarity']['similarity'][0][1],1);self.assertEqual(r['networkx_louvain']['communities'],[[0,1,2],[3,4,5]]);self.assertEqual(r['pyproj_raster_resample']['raster'],[[1,2],[3,4]])
 def test_invalid(self):
  with self.assertRaises(ValueError):a.run('scipy_periodic_navier_stokes',dict(T['scipy_periodic_navier_stokes'],dt=10))
  with self.assertRaises(ValueError):a.run('scipy_competing_risks',dict(times=[1,2],events=[0,3]))
  with self.assertRaises(ValueError):a.run('scipy_meta_paule_mandel',dict(effects=[1,2,3],variances=[0,1,1]))
  with self.assertRaises(ValueError):a.run('pyproj_raster_resample',dict(T['pyproj_raster_resample'],targetEPSG=1))
if __name__=='__main__':unittest.main()
