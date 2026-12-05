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
if __name__=='__main__':unittest.main()
