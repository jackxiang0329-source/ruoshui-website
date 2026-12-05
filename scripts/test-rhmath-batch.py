import importlib.util, hashlib, pathlib, unittest
p=pathlib.Path(__file__).with_name('rhmath-batch.py');s=importlib.util.spec_from_file_location('batch',p);b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
class BatchTests(unittest.TestCase):
    def test_continuation(self):
        p={'schema':'rhmath-scientific-project/1','jobs':[{'x':1}]}; q={'schema':'rhmath-scientific-batch/1','projects':[{'id':i,'project':p} for i in ['a','b','c']]};rows=[];calls=[]
        def run(p):
            calls.append(p)
            if len(calls)==2: raise ValueError('fixture failure')
            return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None}
        self.assertFalse(b.run_batch(q,run,rows.append));self.assertEqual([r['status'] for r in rows[:-1]],['completed','failed','completed']);self.assertEqual(rows[-1]['completedProjects'],2);self.assertEqual(rows[-1]['failedProjects'],1)
        for bad in [dict(q,projects=[q['projects'][0]]*2),dict(q,projects=[]),dict(q,projects=[{'id':str(i),'project':dict(p,jobs=[{}]*8)} for i in range(5)]),dict(q,projects=[{'id':'a/b','project':p}])]:
            with self.assertRaises(ValueError):b.run_batch(bad,run,rows.append)
        self.assertEqual(len(calls),3)
    def test_parallel_order_and_limits(self):
        from threading import Barrier, Lock
        barrier=Barrier(2, timeout=5); lock=Lock(); active=0; peak=0
        def project(i): return {'schema':'rhmath-scientific-project/1','jobs':[{'i':i}]}
        q={'schema':'rhmath-scientific-batch/1','projects':[{'id':str(i),'project':project(i)} for i in range(4)]}
        rows=[]
        def execute(p):
            nonlocal active,peak
            i=p['jobs'][0]['i']
            with lock: active+=1; peak=max(peak,active)
            try:
                if i<2: barrier.wait()
                if i==1: raise ValueError('isolated failure')
                return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None}
            finally:
                with lock: active-=1
        self.assertFalse(b.run_batch(q,execute,rows.append,workers=2))
        self.assertEqual(peak,2)
        self.assertEqual([r['id'] for r in rows[:-1]],['0','1','2','3'])
        self.assertEqual([r['status'] for r in rows[:-1]],['completed','failed','completed','completed'])
        self.assertEqual(rows[-1]['completedProjects'],3)
        for bad in [0,5,True,1.5]:
            with self.assertRaises(ValueError): b.run_batch(q,execute,rows.append,workers=bad)
    def test_parameter_sweep(self):
        job={'schema':'rhmath-external-job/1','engine':'numpy','operation':'fixture','parameters':{'a':1,'b':[0,1]}}
        p={'schema':'rhmath-parameter-sweep/1','job':job,'grid':{'b':[[0],[1]],'a':[1,2,3]}}
        checks=[]
        batch=b.parameter_sweep(p,[{'job':job}],checks.append)
        self.assertEqual(len(checks),6)
        self.assertEqual([x['id'] for x in batch['projects']],[f'sweep-{i:02d}' for i in range(1,7)])
        self.assertEqual([x['jobs'][0]['parameters'] for x in checks],[{'a':a,'b':[v]} for a in (1,2,3) for v in (0,1)])
        self.assertEqual(job['parameters'],{'a':1,'b':[0,1]})
        for grid in [{},{'bad':[1]},{'a':[]},{'a':[1,1]},{'a':list(range(5)),'b':list(range(4))},{'a':[True]},{'a':[{'$ref':{'step':1,'path':['x']}}]}]:
            with self.subTest(grid=grid), self.assertRaises(ValueError):
                b.parameter_sweep(dict(p,grid=grid),[{'job':job}],lambda _:None)
    def test_sweep_long_signal_and_rejections(self):
        j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'fixture','parameters':{'samples':[0]*8192,'spacing':1}}
        plan={'schema':'rhmath-parameter-sweep/1','job':j,'grid':{'spacing':[1,2]}}
        batch=b.parameter_sweep(plan,[{'job':j}],lambda p:None)
        self.assertEqual(len(batch['projects']),2)
        self.assertEqual(len(batch['projects'][0]['project']['jobs'][0]['parameters']['samples']),8192)
        for value in ([0]*8193,[None],[True],1e31):
            with self.assertRaises(ValueError):b.parameter_sweep({**plan,'grid':{'samples':[value]}},[{'job':j}],lambda p:None)
    def test_resume_completed_and_failed(self):
        import tempfile, json
        projects=[{'id':str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[{'i':i}]}} for i in range(4)]
        batch={'schema':'rhmath-scientific-batch/1','projects':projects}
        calls=[]; rows=[]
        def execute(p):
            i=p['jobs'][0]['i']; calls.append(i)
            if i==1: raise ValueError('fixture failure')
            return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None,'verified':True}
        def verify(result):
            if not result.get('verified'): raise ValueError('invalid result')
            return {'completedSteps':1,'plannedSteps':1,'failedStep':None}
        self.assertFalse(b.run_batch(batch,execute,rows.append)); self.assertEqual(calls,[0,1,2,3])
        prior=rows[:3]; calls.clear(); out=[]
        self.assertFalse(b.run_batch(batch,execute,out.append,prior=prior,verify=verify))
        self.assertEqual(calls,[1,3]); self.assertEqual(out[0],rows[0]); self.assertEqual(out[2],rows[2]); self.assertEqual(out[-1],rows[-1])
        calls.clear(); out=[]
        self.assertFalse(b.run_batch(batch,execute,out.append,workers=2,prior=rows,verify=verify))
        self.assertEqual(calls,[1]); self.assertEqual([r['id'] for r in out[:-1]],['0','1','2','3'])
        for corrupted in [[dict(prior[0],id='wrong')],[dict(prior[0],result=dict(prior[0]['result'],verified=False))],[dict(prior[0],projectSha256='0'*64)],rows[:-1]+[dict(rows[-1],completedProjects=4)]]:
            calls.clear()
            with self.assertRaises(ValueError):b.run_batch(batch,execute,lambda _:None,prior=corrupted,verify=verify)
            self.assertEqual(calls,[])
        with tempfile.TemporaryDirectory() as tmp:
            file=pathlib.Path(tmp)/'previous.jsonl'
            file.write_bytes((''.join(json.dumps(row)+'\n' for row in prior)+'{"partial":').encode())
            self.assertEqual(b.read_checkpoint(file),prior)
            file.write_text('not json\n',encoding='utf-8')
            with self.assertRaises(ValueError):b.read_checkpoint(file)
if __name__=='__main__':unittest.main()
