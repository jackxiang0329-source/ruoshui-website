import importlib.util
import pathlib
import threading
import unittest

ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

pool=load('rhmath-ordered-pool')

class Tests(unittest.TestCase):
    def test_before_start(self):
        for workers in (1,2,4):
            with self.subTest(workers=workers):
                calls=[];out=[]
                pool.ordered_run(range(16),lambda i:calls.append(i),out.append,workers,lambda:True)
                self.assertEqual(calls,[]);self.assertEqual(out,[])

    def test_serial_prefix(self):
        stop=threading.Event();calls=[];out=[]
        def execute(i):calls.append(i);return i
        def publish(i):out.append(i);stop.set()
        pool.ordered_run(range(16),execute,publish,1,stop.is_set)
        self.assertEqual(calls,[0]);self.assertEqual(out,[0])

    def test_parallel_prefix(self):
        stop=threading.Event();barrier=threading.Barrier(2);calls=[];out=[];lock=threading.Lock()
        def execute(i):
            with lock:calls.append(i)
            barrier.wait(timeout=3)
            if i==0:stop.set()
            if not stop.wait(3):raise RuntimeError('cancel not observed')
            return i
        pool.ordered_run(range(16),execute,out.append,2,stop.is_set)
        self.assertEqual(sorted(calls),[0,1]);self.assertEqual(out,[0,1])

    def test_cancel_after_completed_out_of_order(self):
        stop=threading.Event();third=threading.Event();calls=[];out=[];lock=threading.Lock()
        def execute(i):
            with lock:calls.append(i)
            if i==0:
                if not third.wait(3):raise RuntimeError('later slot starved')
            elif i==2:stop.set();third.set()
            return i
        pool.ordered_run(range(16),execute,out.append,2,stop.is_set)
        self.assertEqual(sorted(calls),[0,1,2]);self.assertEqual(out,[0,1,2])


    def test_actual_science_stream_cancel_resume(self):
        import hashlib,json
        b=load('rhmath-batch');h=load('rhmath-batch-http');c=load('rhmath-project-control');science=load('rhmath-integrated-science')
        job={'schema':'rhmath-external-job/1','engine':'numpy','operation':'numpy_hhi_concentration','parameters':{'weights':[1,1,1,1]}}
        plan={'schema':'rhmath-scientific-batch/1','projects':[{'id':f'case-{i}','project':{'schema':'rhmath-scientific-project/1','jobs':[job]}} for i in range(8)]}
        registry=c.Registry();session=registry.start('a'*32);child=c.BatchChild(session);rows=[];calls=[]
        def execute(p):
            child.check();calls.append(p);j=p['jobs'][0];r=science.run(j['operation'],j['parameters'])
            self.assertEqual(r['effectiveNumber'],4)
            return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None,'result':r}
        def write(raw):
            row=json.loads(raw);rows.append(row)
            if row.get('schema')=='rhmath-batch-project/1':registry.request({'id':'a'*32,'action':'cancel'})
        self.assertIsNone(h.stream_batch({'batch':plan,'workers':1},b,execute,lambda p:None,lambda:None,write,session=session))
        self.assertEqual(len(calls),1);self.assertEqual(rows[0]['status'],'completed');self.assertEqual(rows[0]['result']['result']['effectiveNumber'],4)
        self.assertEqual(rows[1]['schema'],'rhmath-batch-stream-error/1');self.assertEqual(session.snapshot()['completedSteps'],1)
        registry.finish(session);session=registry.start('b'*32);child=c.BatchChild(session);out=[];calls.clear()
        # Fixture verifier: the normal lab performs full project and environment verification.
        def verify(r):
            self.assertEqual(r['result']['effectiveNumber'],4);return {'failedStep':None,'completedSteps':1,'plannedSteps':1}
        self.assertTrue(b.run_batch(plan,execute,out.append,workers=2,prior=rows[:1],verify=verify))
        self.assertEqual(len(calls),7);self.assertEqual(out[0],rows[0]);self.assertEqual(out[-1]['completedProjects'],8)

    def test_shared_cancel_reaps_two_subprocesses(self):
        import os,sys,tempfile,time
        from concurrent.futures import ThreadPoolExecutor
        c=load('rhmath-project-control');registry=c.Registry();session=registry.start('c'*32);child=c.BatchChild(session)
        with tempfile.TemporaryDirectory() as d,ThreadPoolExecutor(max_workers=2) as executor:
            paths=[pathlib.Path(d)/str(i) for i in range(2)]
            def execute(p):
                with self.assertRaisesRegex(ValueError,'cancelled'):
                    c.communicate([sys.executable,'-c','import os,sys,time;open(sys.argv[1],"w").write(str(os.getpid()));time.sleep(10)',str(p)],'',dict(os.environ),child.cancelled,timeout=15)
            futures=[executor.submit(execute,p) for p in paths]
            try:
                deadline=time.monotonic()+5
                while not all(p.exists() and p.stat().st_size for p in paths):
                    self.assertLess(time.monotonic(),deadline);time.sleep(.005)
            finally:
                registry.request({'id':'c'*32,'action':'cancel'})
            for future in futures:future.result(timeout=3)
            if os.name=='posix':
                for p in paths:
                    with self.assertRaises(ProcessLookupError):os.kill(int(p.read_text()),0)

if __name__=='__main__':unittest.main()
