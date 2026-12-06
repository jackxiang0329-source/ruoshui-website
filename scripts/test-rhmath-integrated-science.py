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
 'numpy_bland_altman':{"a":[2,4,6],"b":[1,3,5]},
 'scipy_fisher_exact_2x2':{"table":[[1,9],[11,3]]},
 'numpy_deming_regression':{"x":[0,1,2,3],"y":[1,3,5,7],"varianceRatio":1},
 'numpy_fdr_bh':{"pValues":[0.01,0.04,0.03,0.2],"alpha":0.05},
 'numpy_shannon_diversity':{"abundance":[2,2,0,2,2]},
 'numpy_gini':{"values":[0,0,1,1]},
 'numpy_multiclass_metrics':{"actual":[0,1,2,2],"predicted":[0,2,2,2],"classes":3},
 'numpy_plane_stress':{"sigmaX":3,"sigmaY":-3,"tauXY":4},
 'numpy_thin_film_reflectance':{"incidentIndex":1,"filmIndex":1.5,"substrateIndex":1.5,"thickness":100,"wavelengths":[400,500,600]},
 'scipy_signal_cross_correlation':{"a":[0,0,1,0,0,0],"b":[0,1,0,0,0,0],"maxLag":3},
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
 def test_additional_references_and_invalid(self):
  for op,key,expected,bad in [["numpy_bland_altman","bias",1,{"a":[1]}],["scipy_fisher_exact_2x2","pValue",0.0027594561852200836,{"table":[[0,0],[1,2]]}],["numpy_deming_regression","slope",2,{"x":[1,1,1,1]}],["numpy_fdr_bh","rejectionCount",1,{"alpha":1}],["numpy_shannon_diversity","effectiveSpecies",4,{"abundance":[0]}],["numpy_gini","gini",0.5,{"values":[-1,2]}],["numpy_multiclass_metrics","accuracy",0.75,{"classes":2}],["numpy_plane_stress","maxInPlaneShear",5,{"sigmaX":True}],["numpy_thin_film_reflectance","reflectance",[0.04,0.04,0.04],{"wavelengths":[0]}],["scipy_signal_cross_correlation","peakLag",1,{"a":[0,0,0,0,0,0]}]]:
   with self.subTest(op=op):
    r=m.run(op,CASES[op]);json.dumps(r,allow_nan=False)
    if isinstance(expected,list):
     self.assertEqual(len(r[key]),len(expected))
     for a,b in zip(r[key],expected):self.assertAlmostEqual(a,b)
    else:self.assertAlmostEqual(r[key],expected)
    with self.assertRaises(ValueError):m.run(op,{**CASES[op],**bad})
 def test_additional_edges(self):
  self.assertTrue(np.allclose(m.run('numpy_fdr_bh',CASES['numpy_fdr_bh'])['adjustedPValues'],[.04,.05333333333333334,.05333333333333334,.2]))
  self.assertTrue(m.run('scipy_fisher_exact_2x2',{'table':[[5,0],[0,5]]})['oddsRatioInfinite'])
  self.assertIsNone(m.run('numpy_plane_stress',{'sigmaX':2,'sigmaY':2,'tauXY':0})['principalAngleRadians'])
  self.assertIsNone(m.run('numpy_multiclass_metrics',{'actual':[0],'predicted':[0],'classes':2})['f1'][1])
  self.assertAlmostEqual(m.run('numpy_thin_film_reflectance',{'incidentIndex':1,'filmIndex':math.sqrt(1.5),'substrateIndex':1.5,'thickness':500/(4*math.sqrt(1.5)),'wavelengths':[500]})['reflectance'][0],0)
  with self.assertRaises(ValueError):m.run('numpy_shannon_diversity',{'abundance':[1e-320,1e12]})
  with self.assertRaises(ValueError):m.run('numpy_thin_film_reflectance',{**CASES['numpy_thin_film_reflectance'],'wavelengths':[1e-12]})
 def test_idw_tiny_coordinates_and_exact_matches(self):
  import warnings
  with warnings.catch_warnings():
   warnings.simplefilter('error',RuntimeWarning)
   for scale in (1e-200,1e-155,1e-50,1.,1e12):
    r=m.run('scipy_idw_interpolation',{'points':[[0,0],[scale,0]],'values':[0,2],'query':[[0,0],[scale/2,0],[scale,0]],'neighbors':2,'power':8})
    np.testing.assert_allclose(r['values'],[0,1,2],atol=1e-14)
    np.testing.assert_allclose(r['nearestDistances'],[0,scale/2,0],rtol=1e-12,atol=0)
   r=m.run('scipy_idw_interpolation',{'points':[[0,0],[1e-200,0],[1,0]],'values':[0,2,4],'query':[[5e-201,0]],'neighbors':2,'power':2})
   self.assertAlmostEqual(r['values'][0],1)
 def test_correlation_scaling_and_offset(self):
  a=np.array([0,0,1,0,0,0],dtype=float);b=np.array([0,1,0,0,0,0],dtype=float)
  ref=m.run('scipy_signal_cross_correlation',{'a':a.tolist(),'b':b.tolist(),'maxLag':5})
  for scale,offset in ((1e-250,0),(1e-150,0),(1.,1e12-1),(1e-3,1e12-1)):
   r=m.run('scipy_signal_cross_correlation',{'a':(scale*a+offset).tolist(),'b':(scale*b+offset).tolist(),'maxLag':5})
   np.testing.assert_allclose(r['correlation'],ref['correlation'],atol=1e-13);self.assertEqual(r['peakLag'],1)
  with self.assertRaises(ValueError):m.run('scipy_signal_cross_correlation',{'a':[1e-250]*6,'b':b.tolist(),'maxLag':5})
 def test_oversized_integer_rejected(self):
  with self.assertRaises(ValueError):m.run('numpy_plane_stress',{'sigmaX':10**400,'sigmaY':0,'tauXY':0})
if __name__=='__main__':unittest.main()
