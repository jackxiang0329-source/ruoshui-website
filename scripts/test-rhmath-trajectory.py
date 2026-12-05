import importlib.util,pathlib,unittest,json
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-trajectory.py');s=importlib.util.spec_from_file_location('trajectory',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
X=[[[0,0,0],[1,0,0],[0,1,0]],[[2,3,4],[3,3,4],[2,4,4]]];E=['C','C','C'];A={'samples':np.sin(2*np.pi*500*np.arange(1024)/8000).tolist(),'sampleRate':8000,'fftLength':256,'hopLength':128}
CASES={'mdtraj_rmsd':{'coordinates':X,'elements':E,'referenceFrame':0},'mdtraj_geometry':{'coordinates':X,'elements':E,'pairs':[[0,1],[1,2]],'angles':[[1,0,2]]},'mdtraj_gyration':{'coordinates':X,'elements':E},'librosa_mfcc':{**A,'coefficients':8},'librosa_spectral':A}
class Tests(unittest.TestCase):
 def test_reference(self):
  r={op:m.run(op,p) for op,p in CASES.items()};json.dumps(r,allow_nan=False)
  self.assertTrue(np.allclose(r['mdtraj_rmsd']['rmsdNm'],0,atol=5e-4));self.assertTrue(np.allclose(r['mdtraj_geometry']['distancesNm'],[[1,np.sqrt(2)]]*2));self.assertTrue(np.allclose(r['mdtraj_geometry']['anglesRadians'],np.pi/2));self.assertTrue(np.allclose(r['mdtraj_gyration']['radiusNm'],2/3));self.assertTrue(np.allclose(r['mdtraj_gyration']['centerOfMassNm'],[[1/3,1/3,0],[2+1/3,3+1/3,4]]));self.assertEqual(np.array(r['librosa_mfcc']['mfcc']).shape,(8,7));self.assertTrue(np.allclose(r['librosa_spectral']['centroidHz'],500,atol=.01));self.assertTrue(np.allclose(r['librosa_spectral']['timesSeconds'],np.arange(1,8)*.016))
 def test_invalid(self):
  for op,k,v in [('mdtraj_rmsd','referenceFrame',2),('mdtraj_geometry','pairs',[[0,0]]),('mdtraj_gyration','elements',['Qq','C','C']),('librosa_mfcc','coefficients',21),('librosa_spectral','fftLength',100)]:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],k:v})
  for op,p in CASES.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**p,'extra':1})
if __name__=='__main__':unittest.main()
