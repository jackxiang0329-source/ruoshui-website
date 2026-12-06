import importlib.util,json,math,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def load(name):
    s=importlib.util.spec_from_file_location(name,ROOT/(name+'.py')); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
f=load('rhmath-frontier')
w=load('rhmath-workflow')
lab=load('rhmath-lab')
catalog=json.loads((ROOT/'rhmath-lab-catalog.json').read_text(encoding='utf-8'))
class FrontierTests(unittest.TestCase):
    def test_numerical(self):
        r={}
        for item in catalog:
            j=item['job']; op=j['operation']
            if op in f.OPS:
                with self.subTest(op=op):
                    r[op]=f.run(op,j['parameters']); json.dumps(r[op],allow_nan=False)
        self.assertEqual(set(r),set(f.OPS))
        self.assertLess(r['scipy_transport_fvm']['massDrift'],1e-12)
        self.assertEqual(r['scipy_bootstrap_mean']['mean'],3)
        self.assertEqual(len(r['statsmodels_arima']['forecast']),4)
        self.assertAlmostEqual(r['statsmodels_ipw_ate']['estimate'],2)
        self.assertEqual(len(r['sklearn_singlecell_pca']['embedding']),4)
        self.assertEqual(r['torch_cnn_classifier']['accuracy'],1)
        self.assertEqual(r['scipy_raster_zonal']['zones'][0]['mean'],2)
        self.assertEqual(r['scipy_kaplan_meier']['medianSurvival'],3)
        self.assertLess(r['scipy_rigid_registration']['rmse'],1e-12)
        self.assertTrue(r['sympy_polynomial_system']['zeroDimensional'])
    def test_reference(self):
        j={'schema':'rhmath-external-job/1','operation':'scipy_bootstrap_mean','engine':'scipy','parameters':{'values':{'$ref':{'step':1,'path':['values']}},'resamples':1000,'seed':7}}
        self.assertEqual(w.resolve(j,[{'result':{'values':[1,2]}}])['parameters']['values'],[1,2])
        for ref in [{'step':2,'path':['values']},{'step':1,'path':['__proto__']},{'step':True,'path':['values']},{'step':1,'path':['values',9]}]:
            with self.assertRaises(ValueError): w.resolve(dict(j,parameters={'values':{'$ref':ref}}),[{'result':{'values':[1,2]}}])
        first=next(x['job'] for x in catalog if x['job']['operation']=='scipy_transport_fvm')
        result=lab.project({'schema':w.SCHEMA,'jobs':[first,j]})
        self.assertEqual(result['completedSteps'],2)
        self.assertAlmostEqual(json.loads(result['steps'][1]['resultJson'])['result']['mean'],.8)
        self.assertEqual(lab.digest(result['environmentJson']),result['environmentSha256'])
if __name__=='__main__': unittest.main()
