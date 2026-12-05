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
        c=lab.catalog(); self.assertGreaterEqual(len(c['templates']),132)
        self.assertEqual(len(c['templates']),len({x['job']['operation'] for x in c['templates']}))
        a=lab.load('rhmath-external-runner').OPERATIONS; b=lab.load('rhmath-professional').EXTRA; d=lab.load('rhmath-domains').OPS
        expected={**a,**b,**d,**lab.load('rhmath-frontier').OPS,**lab.load('rhmath-advanced-science').OPS,**lab.load('rhmath-research-methods').OPS,**lab.load('rhmath-accelerated').OPS,**lab.load('rhmath-multiphysics').OPS,**lab.load('rhmath-specialist').OPS,**lab.load('rhmath-trajectory').OPS,**lab.load('rhmath-visual-models').OPS,**lab.load('rhmath-coupled').OPS,**lab.load('rhmath-comprehensive').OPS,**lab.load('rhmath-integrated-science').OPS}; self.assertEqual(set(expected),{x['job']['operation'] for x in c['templates']})
        for x in c['templates']:
            j=x['job']; self.assertEqual((j['engine'],set(j['parameters'])),expected[j['operation']])
        j=EXAMPLES[0]['job']; r=lab.project({'schema':'rhmath-scientific-project/1','jobs':[j,dict(j,operation='bad'),j]})
        self.assertEqual(hashlib.sha256(r['projectJson'].encode()).hexdigest(),r['projectSha256']); self.assertEqual(len(json.loads(r['projectJson'])['jobs']),3)
        self.assertEqual(r['failedStep'],2)
    def test_lazy_dispatch_and_plan(self):
        from unittest.mock import patch
        import importlib.metadata as metadata
        index=lab.operation_index(); self.assertEqual(len(index),len(lab.catalog()['templates']))
        j=EXAMPLES[0]['job']
        lab.engine_adapter.cache_clear()
        with patch.object(lab,'load',wraps=lab.load) as loader:
            with self.assertRaisesRegex(ValueError,'not registered'):
                lab.one(dict(j,operation='bad'))
            self.assertEqual(loader.call_count,0)
            a=lab.one(j); b=lab.one(j)
            self.assertEqual(a,b)
            self.assertEqual([c.args[0] for c in loader.call_args_list],['rhmath-professional'])
        lab.engine_adapter.cache_clear()
        job={'schema':'rhmath-external-job/1','engine':'numpy','operation':'numpy_hall_petch','parameters':{'grainSize':[1,4,16],'yieldStrength':[200,150,125]}}
        with patch.object(metadata,'version',side_effect=metadata.PackageNotFoundError):
            r=lab.plan_project(job); self.assertEqual(r['status'],'blocked');self.assertEqual(r['steps'][0]['missingDependencies'],['numpy'])
        with patch.object(metadata,'version',return_value='fixture'):
            r=lab.plan_project(job);self.assertEqual(r['status'],'ready-for-execution')
            p={'schema':'rhmath-scientific-project/2','jobs':[job,{**job,'parameters':{**job['parameters'],'yieldStrength':{'$ref':{'step':1,'path':['fitted']}}}}]}
            r=lab.plan_project(p);self.assertEqual(r['steps'][1]['dependsOn'],[1])
            with self.assertRaises(ValueError):lab.plan_project({'schema':'rhmath-scientific-project/1','jobs':p['jobs']})
        with self.assertRaisesRegex(ValueError,'mismatched'):
            lab.validate_engine_result(j,{'schema':'rhmath-external-result/1','status':'completed','engine':'wrong'})
    def test_strict_input_preflight(self):
        j=EXAMPLES[0]['job'];p={'schema':'rhmath-scientific-project/1','jobs':[j]}
        self.assertEqual(lab.validate_project_input(p),p)
        self.assertEqual(lab.validate_project_input({'kind':'external-job-manifest','manifest':j}),p)
        self.assertEqual(lab.validate_project_input({'schema':'rhmath-research-record/1','input':{'job':j},'result':{'manifest':j}}),p)
        with self.assertRaises(ValueError):lab.validate_project_input({'schema':'rhmath-research-record/1','input':{'job':j},'result':{'manifest':dict(j,operation='bad')}})
        for invalid in (dict(j,operation='bad'),dict(j,parameters={**j['parameters'],'rhs':[None]}),dict(j,parameters={**j['parameters'],'rhs':[0]*8193})):
            with self.assertRaises(ValueError):lab.validate_project_input({'schema':'rhmath-scientific-project/1','jobs':[j,invalid]})
        with self.assertRaises(ValueError):lab.one(dict(j,parameters={**j['parameters'],'rhs':[True,False]}))
    def test_cancel_keeps_previous_result(self):
        from unittest.mock import patch
        j=EXAMPLES[0]['job'];s=lab.load('rhmath-project-control').Session('a'*32)
        executed=[]
        def execute(job):
            executed.append(job)
            r=lab.one(job);text=lab.encode(job);result=lab.encode(r);s.event.set()
            return {'jobJson':text,'jobSha256':lab.digest(text),'resultJson':result,'resultSha256':lab.digest(result)}
        p={'schema':'rhmath-scientific-project/1','jobs':[j,j,j]}
        with patch.object(lab,'execution_environment',return_value={'schema':'rhmath-execution-environment/1'}):
            r=lab._project(p,execute,False,s)
        self.assertEqual(len(executed),1);self.assertEqual(r['completedSteps'],1);self.assertEqual(r['failedStep'],2)
        self.assertIn('cancelled',r['steps'][1]['error'])
        self.assertEqual(lab.load('rhmath-workspace').verify_result(r,lab.load('rhmath-workflow').resolve)['completedSteps'],1)
        self.assertEqual(s.snapshot()['phase'],'finished')
    def test_scientific_recipes(self):
        recipes=lab.scientific_recipes();self.assertGreaterEqual(len(recipes),32)
        for item in recipes:
            with self.subTest(recipe=item['id']):
                p=item['project'];self.assertGreaterEqual(len(p['jobs']),2)
                r=lab.project(p)
                self.assertIsNone(r['failedStep'],r['steps'][-1].get('error'))
                self.assertEqual(r['completedSteps'],len(p['jobs']))
                self.assertEqual(lab.load('rhmath-workspace').verify_result(r,lab.load('rhmath-workflow').resolve)['completedSteps'],len(p['jobs']))
    def test_resume_project_prefix(self):
        from unittest.mock import patch
        j=EXAMPLES[0]['job'];p={'schema':'rhmath-scientific-project/1','jobs':[j,j,j]}
        session=lab.load('rhmath-project-control').Session('a'*32)
        calls=[]
        def execute(job):
            calls.append(job);r=lab.one(job);text=lab.encode(job);result=lab.encode(r)
            if len(calls)==1:session.event.set()
            return {'jobJson':text,'jobSha256':lab.digest(text),'resultJson':result,'resultSha256':lab.digest(result)}
        env={'schema':'rhmath-execution-environment/1','fixture':True}
        with patch.object(lab,'execution_environment',return_value=env):
            old=lab._project(p,execute,False,session);self.assertEqual(old['failedStep'],2)
            new=lab._project(p,execute,False,prior=old)
            self.assertEqual(new['completedSteps'],3);self.assertIsNone(new['failedStep']);self.assertEqual(new['steps'][0],old['steps'][0]);self.assertEqual(len(calls),3)
            self.assertEqual(lab.load('rhmath-workspace').verify_result(new,lab.load('rhmath-workflow').resolve)['completedSteps'],3)
        with patch.object(lab,'execution_environment',return_value={**env,'fixture':False}):
            with self.assertRaisesRegex(ValueError,'environment differs'):lab._project(p,execute,False,prior=old)
    def test_old_engine(self):
        r=lab.project({'schema':'rhmath-external-job/1','engine':'scipy','operation':'scipy_poisson','parameters':{'size':3,'source':1}})
        self.assertEqual(r['completedSteps'],1)
        self.assertAlmostEqual(json.loads(r['steps'][0]['resultJson'])['result']['grid'][1][1],.0625)
    def test_warm_project(self):
        j=EXAMPLES[0]['job']; obj={'schema':'rhmath-scientific-project/1','jobs':[j,j]}
        a=lab.project(obj); b=lab.project(obj,warm=True)
        self.assertEqual(a['completedSteps'],2); self.assertEqual(b['completedSteps'],2)
        self.assertEqual(a['projectSha256'],b['projectSha256'])
        self.assertEqual([s['resultJson'] for s in a['steps']],[s['resultJson'] for s in b['steps']])
        self.assertEqual(json.loads(a['environmentJson'])['executionMode'],'isolated-per-job')
        self.assertEqual(json.loads(b['environmentJson'])['executionMode'],'project-warm-cpu')
        self.assertNotEqual(a['environmentSha256'],b['environmentSha256'])
        r=lab.project({'schema':'rhmath-scientific-project/1','jobs':[j,dict(j,operation='bad'),j]},warm=True)
        self.assertEqual(r['completedSteps'],1);self.assertEqual(r['failedStep'],2)
        bad=dict(j,parameters={**j['parameters'],'device':'cuda'})
        r=lab.project(bad,warm=True);self.assertEqual(r['failedStep'],1);self.assertIn('CPU tasks only',r['steps'][0]['error'])
    def test_loopback_batch_and_health(self):
        import socket,time,urllib.request,urllib.error,re
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        base='http://127.0.0.1:'+str(port)
        server=subprocess.Popen([sys.executable,str(ROOT/'rhmath-lab.py'),'--serve',str(port)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            deadline=time.monotonic()+15
            while True:
                if server.poll() is not None or time.monotonic()>deadline:self.fail('local server did not start')
                try:
                    with opener.open(base+'/lab.js',timeout=2) as r:
                        script=r.read().decode()
                    break
                except (OSError,urllib.error.URLError):time.sleep(.05)
            token=json.loads(re.match(r'const TOKEN=("[^"]+");',script).group(1))
            with opener.open(base+'/',timeout=3) as r:
                self.assertIn('id="batch-run"',r.read().decode())
            with opener.open(base+'/batch-stream.js',timeout=3) as r:
                self.assertIn('RHMathBatchStream',r.read().decode())
            def post(path,data,authorized=True):
                headers={'Content-Type':'application/json','Origin':base,'X-RHMath-Token':token if authorized else 'wrong'}
                return opener.open(urllib.request.Request(base+path,data=json.dumps(data).encode(),headers=headers),timeout=120)
            with self.assertRaises(urllib.error.HTTPError) as e:post('/api/doctor',{'imports':False,'gpu':False},False)
            self.assertEqual(e.exception.code,403)
            with post('/api/doctor',{'imports':False,'gpu':False}) as response:
                report=json.load(response);self.assertEqual(report['schema'],'rhmath-engine-health/1');self.assertEqual(report['operations'],len(lab.catalog()['templates']))
            j=EXAMPLES[0]['job']; batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[j]}} for i in range(2)]}
            with post('/api/batch',{'batch':batch,'workers':2}) as response:
                self.assertTrue(response.headers['Content-Type'].startswith('application/x-ndjson'));self.assertIn("default-src 'none'",response.headers['Content-Security-Policy']);rows=[json.loads(x) for x in response]
            self.assertEqual(rows[-1]['completedProjects'],2)
            with post('/api/report',{'record':rows[0]['result'],'includeValues':False}) as response:
                report=json.load(response);self.assertEqual(report['schema'],'rhmath-scientific-report/1');self.assertIn('RHMath 科研执行报告',report['html'])
            with self.assertRaises(urllib.error.HTTPError) as e:post('/api/report',{'record':rows[0]['result'],'includeValues':False},False)
            self.assertEqual(e.exception.code,403)
            with opener.open(base+'/api/catalog',timeout=5) as response:
                c=json.load(response);self.assertEqual(set(c['missingDependencies']),{x['job']['operation'] for x in c['templates']})
            for i,row in enumerate(rows[:-1]):
                self.assertEqual(row['id'],str(i));record=row['result'];self.assertEqual(record['projectSha256'],lab.digest(lab.encode(batch['projects'][i]['project'])))
                self.assertEqual(json.loads(record['steps'][0]['resultJson'])['result']['solution'],[['2','1']])
            with self.assertRaises(urllib.error.HTTPError) as e:post('/api/batch',{'batch':batch,'workers':5})
            self.assertEqual(e.exception.code,400)
        finally:
            server.terminate()
            try:server.wait(timeout=5)
            except subprocess.TimeoutExpired:server.kill();server.wait(timeout=5)
if __name__=='__main__': unittest.main()
