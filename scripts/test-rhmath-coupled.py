import importlib.util,pathlib,unittest,json
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-coupled.py');s=importlib.util.spec_from_file_location('coupled',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CASES={'scipy_spin_chain':{'sites':2,'exchange':1,'field':0,'levels':4},'scipy_mass_action':{'initial':[1,0],'reactants':[[1,0]],'products':[[0,1]],'rates':[2],'times':[0,.5,1]},'scipy_structural_transient':{'mass':[[1,0],[0,2]],'damping':[[0,0],[0,0]],'stiffness':[[2,-1],[-1,2]],'initialDisplacement':[1,0],'initialVelocity':[0,0],'force':[0,0],'times':[0,.25,1]},'scipy_sparse_inverse':{'shape':[3,2],'entries':[[0,0,1],[1,1,2],[2,0,1],[2,1,1]],'observations':[1,4,3],'regularization':.25,'iterations':100}}
class Tests(unittest.TestCase):
 def test_reference(self):
  r={op:m.run(op,p) for op,p in CASES.items()};json.dumps(r,allow_nan=False)
  self.assertTrue(np.allclose(r['scipy_spin_chain']['energies'],[-.75,.25,.25,.25]));self.assertLess(max(r['scipy_spin_chain']['residuals']),1e-12)
  v=r['scipy_mass_action'];expected=np.exp(-2*np.array(v['times']));self.assertTrue(np.allclose(v['concentrations'],np.column_stack((expected,1-expected)),atol=1e-7));self.assertLess(v['maxConservationDrift'],1e-10)
  v=r['scipy_structural_transient'];p=CASES['scipy_structural_transient'];from scipy.linalg import eigh
  M=np.array(p['mass']);K=np.array(p['stiffness']);w,U=eigh(K,M);q0=np.array(p['initialDisplacement']);Q=np.array([U@(np.cos(np.sqrt(w)*t)*(U.T@M@q0)) for t in p['times']]);self.assertTrue(np.allclose(v['displacement'],Q));self.assertTrue(np.allclose(v['mechanicalEnergy'],1))
  A=np.array([[1,0],[0,2],[1,1]]);x=np.linalg.solve(A.T@A+.25*np.eye(2),A.T@np.array([1,4,3]));self.assertTrue(np.allclose(r['scipy_sparse_inverse']['solution'],x));self.assertLess(r['scipy_sparse_inverse']['normalResidualNorm'],1e-9)
 def test_invalid(self):
  for op,key,value in [('scipy_spin_chain','sites',9),('scipy_mass_action','reactants',[[.5,0]]),('scipy_structural_transient','mass',[[0,0],[0,1]]),('scipy_sparse_inverse','entries',[[0,0,1],[0,0,2]])]:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],key:value})
  for op,p in CASES.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
 def test_cross_discipline_reference(self):
  from scipy.stats import beta
  a=m.run('scipy_exact_binomial_interval',{'successes':5,'trials':10,'confidence':.95})
  self.assertTrue(np.allclose(a['interval'],[beta.ppf(.025,5,6),beta.ppf(.975,6,5)]))
  self.assertEqual(m.run('scipy_exact_binomial_interval',{'successes':0,'trials':10,'confidence':.95})['interval'][0],0)
  x=np.ones(64)*3
  a=m.run('scipy_zero_phase_filter',{'samples':x.tolist(),'sampleRate':64,'cutoff':6,'order':3})
  self.assertTrue(np.allclose(a['values'],x))
  a=m.run('numpy_randles_impedance',{'frequencies':[1/(2*np.pi)],'seriesResistance':2,'chargeResistance':4,'capacitance':.25})
  self.assertTrue(np.allclose([a['real'][0],a['imaginary'][0]],[4,-2]))
  a=m.run('numpy_leslie_projection',{'fecundity':[0,2],'survival':[.5],'initial':[10,5],'steps':2})
  self.assertTrue(np.allclose(a['populations'],[[10,5],[10,5],[10,5]]))
  self.assertAlmostEqual(a['spectralRadius'],1)
  a=m.run('numpy_spectral_angle',{'spectra':[[2,0],[0,3],[1,1]],'references':[[1,0],[0,1]],'maxAngleDegrees':10})
  self.assertEqual(a['classIndices'],[0,1,-1])
  a=m.run('numpy_seismic_convolution',{'impedance':[2,2,4,4],'wavelet':[1]})
  self.assertTrue(np.allclose(a['trace'],[0,1/3,0]))
 def test_cross_discipline_invalid(self):
  cases=[
   ('scipy_exact_binomial_interval',{'successes':11,'trials':10,'confidence':.95}),
   ('scipy_zero_phase_filter',{'samples':[1]*64,'sampleRate':64,'cutoff':32,'order':3}),
   ('numpy_randles_impedance',{'frequencies':[0],'seriesResistance':0,'chargeResistance':4,'capacitance':1}),
   ('numpy_leslie_projection',{'fecundity':[0,2],'survival':[1.1],'initial':[1,1],'steps':2}),
   ('numpy_spectral_angle',{'spectra':[[0,0]],'references':[[1,0]],'maxAngleDegrees':10}),
   ('numpy_seismic_convolution',{'impedance':[2,0,4],'wavelet':[1]})]
  for op,p in cases:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,p)
 def test_uniform_transition_reuse(self):
  from scipy.linalg import expm
  n=16;A=np.zeros((2*n+1,2*n+1));A[:n,n:2*n]=np.eye(n);A[n:2*n,:n]=-np.diag(np.linspace(1,20,n));A[n:2*n,n:2*n]=-np.eye(n)*.05;A[n:2*n,-1]=.2
  z=np.r_[np.ones(n),np.zeros(n),1.]
  for t in (np.linspace(0,10,256),np.linspace(0,10,64)**2/10,np.array([0.,.5,1.])):
   with self.subTest(samples=len(t)):
    direct=np.array([expm(A*x)@z for x in t])
    self.assertTrue(np.allclose(m.propagate_linear(A,z,t),direct,atol=1e-10,rtol=1e-9))
 def test_multidisciplinary_reference(self):
  from scipy.stats import gamma
  from scipy.constants import h,c,k
  from scipy.special import exp1
  r=m.run('scipy_gamma_poisson',{'counts':[2,3,1],'exposures':[1,1,2],'shape':2,'rate':1,'confidence':.95});self.assertAlmostEqual(r['mean'],1.6);self.assertTrue(np.allclose(r['credibleInterval'],gamma.ppf([.025,.975],8,scale=.2)))
  r=m.run('scipy_hardy_weinberg',{'genotypes':[25,50,25]});self.assertEqual(r['pValue'],1)
  r=m.run('numpy_ab_photometry',{'fluxJy':[3631,363.1,36.31]});self.assertTrue(np.allclose(r['abMagnitudes'],[0,2.5,5]))
  w=1e-6;T=5800;r=m.run('numpy_planck_radiance',{'wavelengthMeters':[w],'temperatureK':T});self.assertAlmostEqual(r['spectralRadiancePerMeter'][0]/(2*h*c*c/(w**5*np.expm1(h*c/(w*k*T)))),1)
  r=m.run('scipy_asls_baseline',{'signal':[3]*32,'smoothness':100,'asymmetry':.01,'iterations':10});self.assertTrue(np.allclose(r['baseline'],3,atol=1e-8))
  r=m.run('scipy_theis_drawdown',{'radiusMeters':[10],'timeSeconds':[1000],'pumpingRate':.01,'transmissivity':.001,'storativity':.001});self.assertAlmostEqual(r['drawdownMeters'][0][0],.01/(4*np.pi*.001)*exp1(.025))
  r=m.run('scipy_voxel_distance',{'mask':[[[0,1,1]]],'spacing':[3,2,4]});self.assertEqual(r['distance'],[[[0.,4.,8.]]])
  r=m.run('numpy_leontief',{'coefficients':[[.5,0],[0,.25]],'finalDemand':[10,15],'intensity':[2,1]});self.assertTrue(np.allclose(r['grossOutput'],[20,20]));self.assertAlmostEqual(r['totalImpact'],60)
  r=m.run('numpy_hall_petch',{'grainSize':[1,4,16],'yieldStrength':[200,150,125]});self.assertTrue(np.allclose([r['intercept'],r['slope']],[100,100]))
  r=m.run('scipy_kepler_elliptic',{'meanAnomaly':[0,.5,np.pi,2*np.pi],'eccentricity':.9});self.assertLess(r['maxResidual'],1e-11)
  r=m.run('numpy_probability_calibration',{'probabilities':[0,1,.5,.5],'labels':[0,1,0,1],'bins':2});self.assertAlmostEqual(r['brierScore'],.125)
  r=m.run('scipy_nnls_unmix',{'basis':[[1,0],[0,1],[1,1]],'observations':[[2,3,5]]});self.assertTrue(np.allclose(r['coefficients'],[[2,3]]))
 def test_new_registered_defaults_and_invalid_fields(self):
  catalog=json.loads(P.with_name('rhmath-lab-catalog.json').read_text(encoding='utf-8'))
  for item in catalog:
   j=item['job'];op=j['operation']
   if op not in m.OPS:continue
   with self.subTest(op=op):
    result=m.run(op,j['parameters']);json.dumps(result,allow_nan=False);self.assertIsInstance(result['scope'],str)
    with self.assertRaises(ValueError):m.run(op,{**j['parameters'],'extra':0})
if __name__=='__main__':unittest.main()
