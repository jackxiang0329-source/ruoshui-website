import importlib.util,pathlib,tempfile,unittest,time
P=pathlib.Path(__file__).with_name('rhmath-warm.py');s=importlib.util.spec_from_file_location('warm',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
FIXTURE='''import importlib.util, pathlib, sys, time, os
p=pathlib.Path(__file__).with_name('rhmath-warm.py');s=importlib.util.spec_from_file_location('warm',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
def run(j):
    op=j['operation']
    if op=='hang':time.sleep(5)
    if op=='crash':os._exit(7)
    if op=='oversize':return {'status':'completed','operation':op,'engine':j['engine'],'data':'x'*3000001}
    if op=='error':raise ValueError('fixture error')
    import numpy as np
    from scipy.fft import dstn,idstn
    a=np.ones((32,32,32));v=dstn(a,type=1,norm='ortho');x=idstn(v,type=1,norm='ortho')
    return {'status':'completed','engine':j['engine'],'operation':op,'pid':os.getpid(),'value':float(x.mean())}
if __name__=='__main__':m.child_loop(run,sys.stdin.buffer,sys.stdout.buffer)
'''
def job(op='fft'):return {'operation':op,'engine':'scipy'}
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);root=pathlib.Path(self.tmp.name);(root/'rhmath-warm.py').write_bytes(P.read_bytes());self.script=root/'fixture.py';self.script.write_text(FIXTURE)
    def test_reuse_and_isolation(self):
        with m.WarmChild(self.script,timeout=15) as c:
            rows=[c.request(job()) for _ in range(8)];self.assertEqual(len({r['pid'] for r in rows}),1);self.assertTrue(all(abs(r['value']-1)<1e-12 for r in rows));p=c.child
            with self.assertRaises(ValueError):c.request(job())
        self.assertIsNotNone(p.poll())
        with m.WarmChild(self.script,timeout=15) as c:self.assertNotEqual(c.request(job())['pid'],rows[0]['pid'])
    def test_failure_and_oversize(self):
        for op in ('error','crash','oversize'):
            with self.subTest(op=op),m.WarmChild(self.script,timeout=15) as c:
                with self.assertRaises(ValueError):c.request(job(op))
                self.assertIsNone(c.child)
                with self.assertRaises(ValueError):c.request(job())
    def test_cancel(self):
        import threading
        with m.WarmChild(self.script,timeout=15) as c:
            event=threading.Event();timer=threading.Timer(.3,event.set);timer.start()
            try:
                start=time.monotonic()
                with self.assertRaisesRegex(ValueError,'cancelled'):c.request(job('hang'),cancelled=event.is_set)
                self.assertLess(time.monotonic()-start,4);self.assertIsNone(c.child)
            finally:timer.cancel();timer.join()
    def test_timeout(self):
        with m.WarmChild(self.script,timeout=.25) as c:
            start=time.monotonic()
            with self.assertRaises(TimeoutError):c.request(job('hang'))
            self.assertLess(time.monotonic()-start,4);self.assertIsNone(c.child)
if __name__=='__main__':unittest.main()
