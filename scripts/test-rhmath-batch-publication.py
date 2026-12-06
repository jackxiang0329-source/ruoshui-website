"""Exercise cancellation during publication using the real batch executor."""
import hashlib
import importlib.util
import json
import pathlib
import threading
import unittest
from unittest.mock import patch

ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

batch=load('rhmath-batch');http=load('rhmath-batch-http')

class Session:
    def __init__(self):self.event=threading.Event()
    def cancelled(self):return self.event.is_set()
    def progress(self,*args):pass

def plan():
    return {'schema':'rhmath-scientific-batch/1','projects':[{'id':str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[{'i':i}]}} for i in range(4)]}

def result(p):
    return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(batch.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None}

class Tests(unittest.TestCase):
    def exercise(self,kind):
        session=Session();entered=threading.Event();observed=[];calls=[];out=[]
        def execute(p):
            i=p['jobs'][0]['i'];calls.append(i)
            if i==0:
                if not entered.wait(3):raise RuntimeError('second task did not start')
            elif i==1:
                entered.set();observed.append(session.event.wait(1))
            return result(p)
        def write(raw):
            row=json.loads(raw)
            if row['schema']=='rhmath-batch-project/1':
                if kind=='transport':raise ConnectionAbortedError('client aborted')
                if kind=='write':raise ValueError('publication failed')
            out.append(row)
        original=batch.encode
        def encode(row):
            if kind=='encode' and row.get('schema')=='rhmath-batch-project/1':raise ValueError('serialization failed')
            return original(row)
        with patch.object(batch,'encode',side_effect=encode):
            self.assertIsNone(http.stream_batch({'batch':plan(),'workers':2},batch,execute,lambda p:None,lambda:None,write,session=session))
        self.assertEqual(observed,[True]);self.assertTrue(session.cancelled());self.assertEqual(sorted(calls),[0,1]);self.assertFalse(any(r['schema']=='rhmath-batch-summary/1' for r in out))
        if kind=='transport':self.assertEqual(out,[])
        else:self.assertEqual(out[0]['schema'],'rhmath-batch-stream-error/1')
    def test_transport_abort(self):self.exercise('transport')
    def test_serialization_failure(self):self.exercise('encode')
    def test_write_failure(self):self.exercise('write')
    def test_normal_parallel_numerics(self):
        import numpy as np
        from scipy.integrate import solve_ivp
        out=[];session=Session()
        def execute(p):
            rate=p['jobs'][0]['i']+1
            sol=solve_ivp(lambda t,y:-rate*y,(0,1),[1.],rtol=1e-10,atol=1e-12)
            self.assertTrue(sol.success);return dict(result(p),value=float(sol.y[0,-1]))
        self.assertTrue(http.stream_batch({'batch':plan(),'workers':2},batch,execute,lambda p:None,lambda:None,lambda raw:out.append(json.loads(raw)),session=session))
        self.assertFalse(session.cancelled());self.assertEqual(out[-1]['completedProjects'],4)
        np.testing.assert_allclose([r['result']['value'] for r in out[:-1]],np.exp(-np.arange(1,5)),rtol=1e-9)

if __name__=='__main__':unittest.main()
