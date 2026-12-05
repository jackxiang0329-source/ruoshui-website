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
if __name__=='__main__':unittest.main()
