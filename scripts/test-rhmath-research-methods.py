import importlib.util as iu, pathlib, math, json, unittest
import numpy as np
R=pathlib.Path(__file__).parent
s=iu.spec_from_file_location('methods',R/'rhmath-research-methods.py'); m=iu.module_from_spec(s);s.loader.exec_module(m)
D={p['job']['operation']:p['job']['parameters'] for p in json.loads((R/'rhmath-lab-catalog.json').read_text(encoding='utf-8')) if p['job']['operation'] in m.OPS}
class MethodTests(unittest.TestCase):
 def test_numerical(self):
  r={op:m.run(op,p) for op,p in D.items()}; self.assertEqual(set(r),set(m.OPS));json.dumps(r,allow_nan=False)
  self.assertTrue(np.allclose(r['scipy_plane_stress_fem']['stress'][0],[10,0,0]))
  self.assertTrue(np.allclose(r['scipy_periodic_heat_2d']['values'],np.array(D['scipy_periodic_heat_2d']['initial'])*math.exp(-.2)))
  self.assertAlmostEqual(r['scipy_sobol_uncertainty']['analyticMean'],1.5)
  self.assertAlmostEqual(r['scipy_sobol_uncertainty']['analyticVariance'],5/12)
  self.assertLess(abs(r['scipy_sobol_uncertainty']['mean']-1.5),.005)
  self.assertEqual(set(r['scipy_d_optimal_design']['indices']),{0,1,2,3})
  self.assertAlmostEqual(r['statsmodels_panel_did']['estimate'],2)
  self.assertEqual(r['scipy_lomb_scargle']['peakFrequency'],.2)
  self.assertEqual(r['sklearn_singlecell_clusters']['clusterSizes'],[3,3])
  self.assertTrue(np.allclose(r['skimage_deconvolution']['image'],D['skimage_deconvolution']['image']))
  self.assertEqual(r['numpy_hydrology_metrics']['nashSutcliffe'],1)
  self.assertAlmostEqual(r['numpy_hydrology_metrics']['klingGupta'],1)
  self.assertEqual(np.count_nonzero(np.array(r['scipy_fraunhofer_diffraction']['intensity'])>1e-12),1)
 def test_invalid(self):
  for op,p in D.items():
   with self.subTest(op=op):
    with self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
  with self.assertRaises(ValueError):m.run('scipy_plane_stress_fem',dict(D['scipy_plane_stress_fem'],fixedDofs=[0]))
  with self.assertRaises(ValueError):m.run('scipy_fraunhofer_diffraction',dict(D['scipy_fraunhofer_diffraction'],distance=.0001))
if __name__=='__main__':unittest.main()
