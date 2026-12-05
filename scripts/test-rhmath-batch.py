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
if __name__=='__main__':unittest.main()
