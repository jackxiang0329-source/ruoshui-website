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
if __name__=='__main__': unittest.main()
