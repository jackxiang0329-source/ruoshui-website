import importlib.util,json,math,unittest,hashlib,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('lab',ROOT/'rhmath-lab.py')
lab=importlib.util.module_from_spec(spec); spec.loader.exec_module(lab)
EXAMPLES=json.loads("[{\"title\":\"精确有理线性方程组\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"sympy_exact_system\",\"engine\":\"sympy\",\"parameters\":{\"matrix\":[[2,1],[1,-1]],\"rhs\":[5,1]}}},{\"title\":\"自适应线性微分方程\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"scipy_linear_ode\",\"engine\":\"scipy\",\"parameters\":{\"matrix\":[[-1]],\"initial\":[1],\"duration\":1,\"samples\":10}}},{\"title\":\"HiGHS 线性规划\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"scipy_linear_program\",\"engine\":\"scipy\",\"parameters\":{\"objective\":[-1,-1],\"constraints\":[[1,1]],\"boundsRhs\":[2]}}},{\"title\":\"Welch 功率谱\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"scipy_welch\",\"engine\":\"scipy\",\"parameters\":{\"values\":[1,0.7071067811865476,6.123233995736766e-17,-0.7071067811865475,-1,-0.7071067811865477,-1.8369701987210297e-16,0.7071067811865474,1,0.7071067811865477,3.061616997868383e-16,-0.7071067811865467,-1,-0.7071067811865471,-4.286263797015736e-16,0.7071067811865466,1,0.7071067811865472,5.51091059616309e-16,-0.7071067811865465,-1,-0.7071067811865474,-2.4499125789312946e-15,0.7071067811865464,1,0.7071067811865475,-9.803364199544708e-16,-0.7071067811865464,-1,-0.7071067811865476,-2.6948419387607653e-15,0.7071067811865462,1,0.7071067811865476,-7.354070601250002e-16,-0.7071067811865461,-1,-0.7071067811865477,-2.939771298590236e-15,0.707106781186546,1,0.7071067811865503,-4.904777002955296e-16,-0.707106781186546,-1,-0.7071067811865479,-3.1847006584197066e-15,0.7071067811865483,1,0.7071067811865505,-2.45548340466059e-16,-0.7071067811865458,-1,-0.707106781186548,-3.4296300182491773e-15,0.7071067811865482,1,0.7071067811865507,-6.189806365883577e-19,-0.7071067811865456,-1,-0.7071067811865482,-3.674559378078648e-15,0.707106781186548],\"sampleRate\":64,\"segmentLength\":32}}},{\"title\":\"SVM 分层交叉验证\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"sklearn_svm_cv\",\"engine\":\"scikit-learn\",\"parameters\":{\"features\":[[0],[1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[11],[12],[13],[14],[15],[16],[17],[18],[19]],\"labels\":[0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1],\"folds\":4,\"seed\":7}}},{\"title\":\"Poisson 广义线性模型\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"statsmodels_poisson_glm\",\"engine\":\"statsmodels\",\"parameters\":{\"features\":[[0],[1],[2],[3],[0],[1],[2],[3],[0],[1],[2],[3]],\"counts\":[1,3,2,6,2,1,4,5,1,2,3,7]}}},{\"title\":\"PyTorch 神经网络回归\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"torch_mlp_regression\",\"engine\":\"torch\",\"parameters\":{\"features\":[[0],[0.05],[0.1],[0.15],[0.2],[0.25],[0.3],[0.35],[0.4],[0.45],[0.5],[0.55],[0.6],[0.65],[0.7],[0.75],[0.8],[0.85],[0.9],[0.95],[1],[1.05],[1.1],[1.15],[1.2],[1.25],[1.3],[1.35],[1.4],[1.45],[1.5],[1.55],[1.6],[1.65],[1.7],[1.75],[1.8],[1.85],[1.9],[1.95]],\"targets\":[1,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9,2,2.1,2.2,2.3,2.4,2.5,2.6,2.7,2.8,2.9,3,3.1,3.2,3.3,3.4,3.5,3.6,3.7,3.8,3.9,4,4.1,4.2,4.3,4.4,4.5,4.6,4.7,4.8,4.9],\"epochs\":150,\"seed\":7}}},{\"title\":\"三维分子构象\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"rdkit_conformer\",\"engine\":\"rdkit\",\"parameters\":{\"smiles\":\"CCO\",\"seed\":7}}},{\"title\":\"BLOSUM62 蛋白质序列比对\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"biopython_protein_alignment\",\"engine\":\"biopython\",\"parameters\":{\"sequenceA\":\"ACDE\",\"sequenceB\":\"ACDE\"}}},{\"title\":\"Otsu 分割与连通域\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"operation\":\"skimage_otsu\",\"engine\":\"scikit-image\",\"parameters\":{\"image\":[[0,0,8],[0,0,8],[8,0,0]]}}}]")
class LabTests(unittest.TestCase):
    def test_algorithms(self):
        extra=lab.load('rhmath-professional')
        results={}
        for item in EXAMPLES:
            j=item['job']
            with self.subTest(op=j['operation']):
                r=extra.run_extra(j['operation'],j['parameters']); json.dumps(r,allow_nan=False); results[j['operation']]=r
        self.assertEqual(results['sympy_exact_system']['solution'],[['2','1']])
        self.assertAlmostEqual(results['scipy_linear_ode']['values'][-1][0],math.exp(-1),places=8)
        self.assertAlmostEqual(results['scipy_linear_program']['objective'],-2)
        self.assertAlmostEqual(results['scipy_welch']['peakFrequency'],8)
        self.assertGreater(results['sklearn_svm_cv']['accuracy'],.8)
        self.assertGreater(results['statsmodels_poisson_glm']['rateRatios'][1],1)
        self.assertLess(results['torch_mlp_regression']['testRMSE'],.2)
        self.assertEqual(len(results['rdkit_conformer']['atoms']),9)
        self.assertEqual(results['biopython_protein_alignment']['score'],24)
        self.assertEqual(results['skimage_otsu']['components'],2)
    def test_project(self):
        j=EXAMPLES[0]['job']; r=lab.project({'schema':'rhmath-scientific-project/1','jobs':[j,dict(j,operation='bad'),j]})
        self.assertEqual(r['completedSteps'],1); self.assertEqual(r['failedStep'],2)
        for key in ('job','result'):
            self.assertEqual(hashlib.sha256(r['steps'][0][key+'Json'].encode()).hexdigest(),r['steps'][0][key+'Sha256'])
        self.assertEqual(json.loads(r['steps'][0]['resultJson'])['result']['solution'],[['2','1']])
    def test_catalog_and_project_manifest(self):
        c=lab.catalog(); self.assertGreaterEqual(len(c['templates']),63)
        self.assertEqual(len(c['templates']),len({x['job']['operation'] for x in c['templates']}))
        a=lab.load('rhmath-external-runner').OPERATIONS; b=lab.load('rhmath-professional').EXTRA; d=lab.load('rhmath-domains').OPS
        expected={**a,**b,**d,**lab.load('rhmath-frontier').OPS,**lab.load('rhmath-advanced-science').OPS,**lab.load('rhmath-research-methods').OPS,**lab.load('rhmath-accelerated').OPS,**lab.load('rhmath-multiphysics').OPS}; self.assertEqual(set(expected),{x['job']['operation'] for x in c['templates']})
        for x in c['templates']:
            j=x['job']; self.assertEqual((j['engine'],set(j['parameters'])),expected[j['operation']])
        j=EXAMPLES[0]['job']; r=lab.project({'schema':'rhmath-scientific-project/1','jobs':[j,dict(j,operation='bad'),j]})
        self.assertEqual(hashlib.sha256(r['projectJson'].encode()).hexdigest(),r['projectSha256']); self.assertEqual(len(json.loads(r['projectJson'])['jobs']),3)
        self.assertEqual(r['failedStep'],2)
    def test_old_engine(self):
        r=lab.project({'schema':'rhmath-external-job/1','engine':'scipy','operation':'scipy_poisson','parameters':{'size':3,'source':1}})
        self.assertEqual(r['completedSteps'],1)
        self.assertAlmostEqual(json.loads(r['steps'][0]['resultJson'])['result']['grid'][1][1],.0625)
if __name__=='__main__': unittest.main()
