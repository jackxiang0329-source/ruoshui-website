import importlib.util, json, math, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('domains',ROOT/'rhmath-domains.py')
m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
CATALOG=json.loads((ROOT/'rhmath-lab-catalog.json').read_text(encoding='utf-8'))
class DomainTests(unittest.TestCase):
    def test_algorithms(self):
        r={}
        for item in CATALOG:
            j=item['job']; op=j['operation']
            if op in m.OPS:
                with self.subTest(op=op):
                    r[op]=m.run(op,j['parameters']); json.dumps(r[op],allow_nan=False)
        self.assertEqual(set(r),set(m.OPS))
        self.assertAlmostEqual(r['scipy_triangular_fem']['values'][4],1/12)
        self.assertAlmostEqual(r['scipy_quantum_well']['energies'][0],math.pi**2/2,places=3)
        self.assertLess(r['scipy_lj_dynamics']['maxEnergyDrift'],1e-10)
        self.assertEqual(r['scipy_xrd_peaks']['peaks'][0]['angle'],2)
        self.assertGreater(r['statsmodels_rna_nb']['genes'][0]['log2FoldChange'],1)
        self.assertAlmostEqual(r['pyproj_coordinates']['points'][1][0],111319.49079327357)
        self.assertEqual(r['networkx_graph']['components'],[[0,1,2],[3]])
        self.assertEqual(r['skimage_registration']['shift'],[-1.,-2.])
        self.assertEqual(r['pandas_group_summary']['rows'][0]['mean'],2)
    def test_invalid(self):
        with self.assertRaises(ValueError): m.run('networkx_graph',{'nodeCount':3,'edges':[[0,0]]})
        with self.assertRaises(ValueError): m.run('pyproj_coordinates',{'points':[[0,0]],'sourceEPSG':4326,'targetEPSG':123})
        with self.assertRaises(ValueError): m.run('scipy_lj_dynamics',{'positions':[[0,0],[.1,0]],'velocities':[[0,0],[0,0]],'dt':.001,'steps':10})
    def test_signed_xrd_baseline_workflow(self):
        spec=importlib.util.spec_from_file_location('coupled',ROOT/'rhmath-coupled.py')
        coupled=importlib.util.module_from_spec(spec); spec.loader.exec_module(coupled)
        r=coupled.run('scipy_asls_baseline',{'signal':[1,1,1,1,4,8,4,1,1,1,1],'smoothness':100,'asymmetry':.01,'iterations':10})
        self.assertLess(min(r['corrected']),0)
        peaks=m.run('scipy_xrd_peaks',{'angles':list(range(20,31)),'intensities':r['corrected'],'prominence':1})['peaks']
        self.assertEqual(len(peaks),1); self.assertEqual(peaks[0]['angle'],25)
        self.assertGreater(peaks[0]['prominence'],6)
        self.assertTrue(1.7<peaks[0]['halfProminenceWidth']<1.8)
    def test_signed_xrd_translation_and_validation(self):
        p={'angles':[0,1,2,3,4],'intensities':[-2,-1,3,-1,-2],'prominence':1}
        a=m.run('scipy_xrd_peaks',p)['peaks'][0]
        b=m.run('scipy_xrd_peaks',dict(p,intensities=[v+2 for v in p['intensities']]))['peaks'][0]
        self.assertEqual(a['intensity'],3)
        self.assertEqual(a['angle'],b['angle']); self.assertEqual(a['prominence'],b['prominence'])
        self.assertEqual(a['halfProminenceWidth'],b['halfProminenceWidth'])
        self.assertEqual(a['prominence'],5); self.assertAlmostEqual(a['halfProminenceWidth'],1.25)
        for bad in (dict(p,angles=[0,1,1,3,4]),dict(p,prominence=0),dict(p,intensities=[-2,-1,float('nan'),-1,-2]),dict(p,intensities=[1,2])):
            with self.assertRaises(ValueError):m.run('scipy_xrd_peaks',bad)
if __name__=='__main__': unittest.main()
