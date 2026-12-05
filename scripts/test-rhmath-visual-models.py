import importlib.util,pathlib,unittest,json
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-visual-models.py');s=importlib.util.spec_from_file_location('models',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CASES={'vtk_isosurface':{'field':[[[0,1,2] for _ in range(3)] for _ in range(3)],'origin':[10,20,30],'spacing':[2,3,4],'level':.5},'jax_logistic_derivatives':{'features':[[0],[1],[2]],'labels':[0,0,1],'coefficients':[0,0],'penalty':.5},'jax_decay_derivatives':{'times':[0,1,2],'observations':[3,2,1],'weights':[1,2,1],'parameters':[2,.5,1]}}
class Tests(unittest.TestCase):
 def test_reference(self):
  r={op:m.run(op,p) for op,p in CASES.items()};json.dumps(r,allow_nan=False);v=r['vtk_isosurface'];self.assertTrue(np.allclose(np.array(v['vertices'])[:,0],11));self.assertAlmostEqual(v['surfaceArea'],48);self.assertEqual(v['boundaryEdges'],8);self.assertEqual(v['nonmanifoldEdges'],0)
  v=r['jax_logistic_derivatives'];X=np.array([[1,0],[1,1],[1,2]]);y=np.array([0,0,1]);self.assertAlmostEqual(v['loss'],np.log(2));self.assertTrue(np.allclose(v['gradient'],X.T@(.5-y)/3));self.assertTrue(np.allclose(v['hessian'],X.T@X/12+np.diag([0,.5])))
  p=CASES['jax_decay_derivatives'];t,y,w,b=map(np.array,(p['times'],p['observations'],p['weights'],p['parameters']));e=np.exp(-b[1]*t);pred=b[0]*e+b[2];J=np.column_stack((e,-b[0]*t*e,np.ones(3)));g=J.T@(w*(pred-y))/w.sum();H=J.T@np.diag(w)@J/w.sum()
  for i in range(len(t)):
   H+=w[i]*(pred[i]-y[i])*np.array([[0,-t[i]*e[i],0],[-t[i]*e[i],b[0]*t[i]**2*e[i],0],[0,0,0]])/w.sum()
  v=r['jax_decay_derivatives'];self.assertTrue(np.allclose(v['gradient'],g));self.assertTrue(np.allclose(v['hessian'],H));self.assertTrue(np.allclose(v['predictions'],pred))
 def test_invalid(self):
  for op,k,v in [('vtk_isosurface','level',4),('jax_logistic_derivatives','labels',[0,2,1]),('jax_decay_derivatives','weights',[1,0,1])]:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],k:v})
  for op,p in CASES.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
if __name__=='__main__':unittest.main()
