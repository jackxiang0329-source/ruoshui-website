"""Check one-pass preflight and ordered execution with real numerical workloads."""
import hashlib
import importlib.util
import json
import pathlib
import threading
import unittest
from unittest.mock import patch
import numpy as np

ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

b=load('rhmath-batch');h=load('rhmath-batch-http')

def fixture():
    projects=[]
    for i in range(4):
        j={'schema':'rhmath-external-job/1','engine':'numpy','operation':'fixture-least-squares','parameters':{'y':[i,i+2,i+4]}}
        projects.append({'id':f'case-{i}','project':{'schema':'rhmath-scientific-project/1','jobs':[j]}})
    return {'schema':'rhmath-scientific-batch/1','projects':projects}

def execute(p):
    x=np.column_stack((np.ones(3),np.arange(3)))
    coef=np.linalg.lstsq(x,p['jobs'][0]['parameters']['y'],rcond=None)[0]
    return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None,'result':coef.tolist()}

class Tests(unittest.TestCase):
    def test_resume_once(self):
        plan=fixture();original=[];b.run_batch(plan,execute,original.append)
        prior=original[:2];out=[];calls=[];verified=[];started=[]
        def verify(r):
            self.assertFalse(started);verified.append(r['projectSha256']);np.testing.assert_allclose(r['result'][1],2)
            return {'failedStep':None,'completedSteps':1,'plannedSteps':1}
        def run(p):calls.append(p);return execute(p)
        with patch.object(b,'prepare_batch',wraps=b.prepare_batch) as prep:
            self.assertTrue(h.stream_batch({'batch':plan,'workers':2,'prior':prior},b,run,lambda p:None,lambda:started.append(True),lambda raw:out.append(json.loads(raw)),verify=verify))
            self.assertEqual(prep.call_count,1)
        self.assertEqual(len(verified),2);self.assertEqual(len(calls),2);self.assertEqual(out[:2],prior);self.assertEqual(out[-1],original[-1])
        for i,row in enumerate(out[:-1]):np.testing.assert_allclose(row['result']['result'],[i,2],atol=1e-12)
    def test_reject_before_start(self):
        plan=fixture();original=[];b.run_batch(plan,execute,original.append);started=[]
        for prior in ([dict(original[0],projectSha256='bad')],original[:1]):
            def reject(r):raise ValueError('invalid evidence')
            with self.assertRaises(ValueError):h.stream_batch({'batch':plan,'workers':1,'prior':prior},b,execute,lambda p:None,lambda:started.append(True),lambda raw:None,verify=reject)
        self.assertEqual(started,[])
    def test_cancel_preserves_prefix(self):
        plan=fixture();rows=[];stop=threading.Event()
        class Session:
            event=stop
            def progress(self,*args):pass
            def cancelled(self):return stop.is_set()
        def write(raw):
            rows.append(json.loads(raw))
            if rows[-1]['schema']=='rhmath-batch-project/1':stop.set()
        self.assertIsNone(h.stream_batch({'batch':plan,'workers':1},b,execute,lambda p:None,lambda:None,write,session=Session()))
        self.assertEqual([r['schema'] for r in rows],['rhmath-batch-project/1','rhmath-batch-stream-error/1'])
        np.testing.assert_allclose(rows[0]['result']['result'],[0,2],atol=1e-12)
    def test_cli_validation_and_failure_isolation(self):
        plan=fixture();out=[]
        def run(p):
            if p['jobs'][0]['parameters']['y'][0]==1:raise ValueError('fixture failure')
            return execute(p)
        self.assertFalse(b.run_batch(plan,run,out.append,workers=2));self.assertEqual([r['status'] for r in out[:-1]],['completed','failed','completed','completed']);self.assertEqual(out[-1]['failedProjects'],1)
        with self.assertRaises(ValueError):b.run_batch(plan,run,out.append,workers=5)

if __name__=='__main__':unittest.main()
