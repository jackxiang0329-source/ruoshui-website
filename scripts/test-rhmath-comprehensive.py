import importlib.util,pathlib,unittest,json
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-comprehensive.py')
s=importlib.util.spec_from_file_location('comprehensive',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_references(self):
  r=m.run('numpy_kalman_1d',{'observations':[0,1,2,3],'initial':[0,1],'covariance':[[1,0],[0,1]],'dt':1,'processVariance':.01,'measurementVariance':.1});self.assertTrue(np.allclose(r['states'],[[0,1],[1,1],[2,1],[3,1]]))
  r=m.run('scipy_acid_titration',{'acidMolarity':.1,'acidVolumeL':.025,'baseMolarity':.1,'baseVolumesL':[0,.0125,.025,.03],'pKa':4.76});self.assertAlmostEqual(r['pH'][1],4.76,places=2);self.assertTrue(np.all(np.diff(r['pH'])>0));self.assertAlmostEqual(r['equivalenceVolumeL'],.025)
  r=m.run('numpy_compositional_clr',{'counts':[[1,2,4],[2,4,8]],'pseudocount':.5});self.assertTrue(np.allclose(np.sum(r['clr'],axis=1),0))
  r=m.run('numpy_heterozygosity_fst',{'alleleFrequencies':[[0,.5],[1,.5]],'weights':[1,1]});self.assertTrue(np.allclose(r['fst'],[1,0]));self.assertAlmostEqual(r['weightedFst'],.5)
  r=m.run('numpy_cantilever_beam',{'length':2,'young':200,'inertia':2,'loadPerLength':8,'positions':[0,2]});self.assertTrue(np.allclose(r['deflection'],[0,.04]));self.assertEqual(r['momentMagnitudeSigned'][-1],0)
  r=m.run('scipy_gumbel_return',{'maxima':[10,12,11,14,13,16,18,12,15,17],'periods':[2,10,100]});self.assertTrue(np.all(np.diff(r['returnLevels'])>0))
  r=m.run('scipy_mann_kendall',{'times':[0,1,2,3,4,5],'values':[1,3,5,7,9,11]});self.assertEqual(r['slope'],2);self.assertAlmostEqual(r['tau'],1)
  x=np.array([[1,2,1],[2,4,2],[3,3,4]]);y=3*x+np.arange(3)[:,None]+np.arange(3);r=m.run('numpy_panel_fixed_effects',{'outcomes':y.tolist(),'predictor':x.tolist()});self.assertAlmostEqual(r['coefficient'],3)
  r=m.run('scipy_sir_model',{'initial':[990,10,0],'beta':0,'gamma':.1,'times':[0,5,10]});self.assertTrue(np.allclose(np.array(r['populations'])[:,1],10*np.exp(-.1*np.array([0,5,10])),rtol=1e-6));self.assertLess(r['maxPopulationDrift'],1e-5)
  r=m.run('numpy_wiener_deconvolution',{'observations':[1,2,3,4],'kernel':[1],'regularization':1});self.assertTrue(np.allclose(r['reconstructed'],[.5,1,1.5,2]))
  t=np.array([300.,350.,400.,450.]);r=m.run('numpy_arrhenius_fit',{'temperatureK':t.tolist(),'rates':np.exp(10-5000/t).tolist()});self.assertAlmostEqual(r['activationEnergyJPerMol'],5000*8.31446261815324,places=5)
  r=m.run('scipy_auc_bootstrap',{'labels':[0,0,1,1],'scores':[0,1,2,3],'replicates':100,'seed':1,'confidence':.95});self.assertEqual(r['auc'],1);self.assertEqual(r['interval'],[1,1])
 def test_catalog_defaults(self):
  catalog=json.loads(P.with_name('rhmath-lab-catalog.json').read_text(encoding='utf-8'));seen=set()
  for item in catalog:
   j=item['job'];op=j['operation']
   if op not in m.OPS:continue
   with self.subTest(op=op):
    seen.add(op);r=m.run(op,j['parameters']);json.dumps(r,allow_nan=False);self.assertIsInstance(r['scope'],str)
    with self.assertRaises(ValueError):m.run(op,{**j['parameters'],'extra':0})
  self.assertEqual(seen,set(m.OPS))
 def test_invalid(self):
  cases=[('numpy_kalman_1d',{'observations':[1],'initial':[0,1],'covariance':[[1,0],[0,-1]],'dt':1,'processVariance':1,'measurementVariance':1}),('numpy_panel_fixed_effects',{'outcomes':[[1,2],[3,4]],'predictor':[[1,2],[2,3]]}),('scipy_mann_kendall',{'times':[0,0,1],'values':[1,2,3]}),('numpy_compositional_clr',{'counts':[[0,0]],'pseudocount':1}),('scipy_auc_bootstrap',{'labels':[0,0,0,1],'scores':[1,2,3,4],'replicates':100,'seed':1,'confidence':.95})]
  for op,p in cases:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,p)
if __name__=='__main__':unittest.main()
