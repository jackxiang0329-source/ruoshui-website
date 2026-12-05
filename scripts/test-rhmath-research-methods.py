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
 def test_new_cross_domain(self):
  r={op:m.run(op,D[op]) for op in ['numpy_orbit_state','scipy_monoprotic_acid','scipy_transfer_response','scipy_rarefaction','scipy_diagnostic_accuracy','numpy_williamson_hall']}
  self.assertAlmostEqual(r['numpy_orbit_state']['semiMajorAxis'],1)
  self.assertAlmostEqual(r['numpy_orbit_state']['eccentricity'],0)
  a=r['scipy_monoprotic_acid']; self.assertLess(abs(a['chargeResidual']),1e-12)
  self.assertAlmostEqual(a['hydrogen']*a['hydroxide'],1e-14)
  self.assertAlmostEqual(a['hydrogen']*a['anion']/a['undissociated'],1e-5)
  self.assertAlmostEqual(r['scipy_transfer_response']['magnitudeDb'][1],-10*math.log10(2))
  self.assertAlmostEqual(r['scipy_transfer_response']['phaseDegrees'][1],-45)
  self.assertTrue(r['scipy_transfer_response']['denominatorHurwitz'])
  self.assertTrue(np.allclose(r['scipy_rarefaction']['expectedRichness'],[1,26/15,3]))
  self.assertAlmostEqual(r['scipy_diagnostic_accuracy']['sensitivity']['estimate'],.8)
  lo,hi=r['scipy_diagnostic_accuracy']['sensitivity']['confidence95']; self.assertLess(lo,.8); self.assertGreater(hi,.8)
  self.assertAlmostEqual(r['numpy_williamson_hall']['microstrain'],.001)
  self.assertAlmostEqual(r['numpy_williamson_hall']['crystalliteSize'],.9*.15406/.002)
  for op,key,value in [('numpy_orbit_state','mu',0),('scipy_monoprotic_acid','ka',0),('scipy_transfer_response','omega',[1,1]),('scipy_rarefaction','sizes',[7]),('scipy_diagnostic_accuracy','tp',-1),('numpy_williamson_hall','fwhm',[0,1,1,1])]:
   with self.subTest(op=op):
    with self.assertRaises(ValueError):m.run(op,dict(D[op],**{key:value}))
 def test_integrated_domains(self):
  names=['scipy_modal_analysis','scipy_empirical_variogram','numpy_genome_coverage','numpy_bayesian_linear','scipy_reaction_equilibrium','numpy_rmst','numpy_permutation_mean','scipy_signal_coherence']
  r={name:m.run(name,D[name]) for name in names};json.dumps(r,allow_nan=False)
  a=r['scipy_modal_analysis']; self.assertTrue(np.allclose(a['eigenvalues'],[4,9]));self.assertLess(a['relativeResidual'],1e-12)
  a=r['scipy_empirical_variogram']; self.assertEqual([v['pairs'] for v in a['bins']],[3,2,1]);self.assertTrue(np.allclose([v['semivariance'] for v in a['bins']],[.5,2,4.5]))
  a=r['numpy_genome_coverage']; self.assertEqual(a['coveredBases'],9);self.assertAlmostEqual(a['meanDepth'],1.1);self.assertEqual(a['maxDepth'],2)
  a=r['numpy_bayesian_linear']; X=np.array(D['numpy_bayesian_linear']['features']); y=np.array([1,3,5]); V=np.linalg.inv(X.T@X+.01*np.eye(2));self.assertTrue(np.allclose(a['posteriorMean'],V@X.T@y));self.assertTrue(np.allclose(a['posteriorCovariance'],V))
  a=r['scipy_reaction_equilibrium'];self.assertAlmostEqual(a['extent'],.5);self.assertTrue(np.allclose(a['equilibriumMoles'],[.5,.5,.5]));self.assertLess(abs(a['logMassActionResidual']),1e-9)
  a=r['numpy_rmst'];self.assertAlmostEqual(a['restrictedMeanSurvival'],2.25);self.assertAlmostEqual(a['survivalAtTau'],.5)
  a=r['numpy_permutation_mean'];self.assertAlmostEqual(a['difference'],-3);self.assertTrue(.05<a['pValue']<.15);self.assertEqual(a,m.run('numpy_permutation_mean',D['numpy_permutation_mean']))
  a=r['scipy_signal_coherence'];self.assertTrue(np.allclose(a['coherence'],1));self.assertEqual(a['frequencies'][-1],32)
  for op,key,value in [('scipy_modal_analysis','mass',[[1,0],[0,-1]]),('scipy_empirical_variogram','coordinates',[[0,0],[0,0],[2,0],[3,0]]),('numpy_genome_coverage','intervals',[[0,11]]),('numpy_bayesian_linear','noiseSD',0),('scipy_reaction_equilibrium','stoichiometry',[1,1,1]),('numpy_rmst','tau',5),('numpy_permutation_mean','resamples',0),('scipy_signal_coherence','sampleRate',0)]:
   with self.subTest(op=op):
    with self.assertRaises(ValueError):m.run(op,dict(D[op],**{key:value}))
 def test_invalid(self):
  for op,p in D.items():
   with self.subTest(op=op):
    with self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
  with self.assertRaises(ValueError):m.run('scipy_plane_stress_fem',dict(D['scipy_plane_stress_fem'],fixedDofs=[0]))
  with self.assertRaises(ValueError):m.run('scipy_fraunhofer_diffraction',dict(D['scipy_fraunhofer_diffraction'],distance=.0001))
if __name__=='__main__':unittest.main()
