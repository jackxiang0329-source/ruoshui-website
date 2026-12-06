"""Independent batch completion and bounded sweep regressions."""
import hashlib
import importlib.util
import pathlib
import unittest
import numpy as np
from scipy.integrate import solve_ivp

P=pathlib.Path(__file__).with_name('rhmath-batch.py')
s=importlib.util.spec_from_file_location('batch',P);b=importlib.util.module_from_spec(s);s.loader.exec_module(b)


def fixture():
    return {'schema':'rhmath-scientific-batch/1','projects':[{'id':str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[{'rate':i+1}]}} for i in range(3)]}


def execute(p):
    rate=p['jobs'][0]['rate']
    sol=solve_ivp(lambda t,y:-rate*y,(0,1),[1.0],rtol=1e-10,atol=1e-12)
    assert sol.success
    return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None,'value':float(sol.y[0,-1])}


def verify(result):
    return {'completedSteps':1,'plannedSteps':1,'failedStep':None}


class Tests(unittest.TestCase):
    def test_real_science_parallel_resume(self):
        plan=fixture();rows=[];calls=[]
        self.assertTrue(b.run_batch(plan,execute,rows.append,workers=2))
        for i,row in enumerate(rows[:-1]):np.testing.assert_allclose(row['result']['value'],np.exp(-(i+1)),rtol=1e-9)
        self.assertEqual(rows[-1]['completedProjects'],3)
        out=[]
        def run(p):calls.append(p);return execute(p)
        self.assertTrue(b.run_batch(plan,run,out.append,workers=2,prior=rows[:2],verify=verify))
        self.assertEqual(len(calls),1);self.assertEqual(out[:2],rows[:2]);self.assertEqual(out[-1],rows[-1])
    def test_malformed_completion_is_not_success(self):
        plan=fixture()
        for changes in ({'completedSteps':True},{'completedSteps':1.0},{'completedSteps':-1},{'completedSteps':2},{'failedStep':'missing'}):
            out=[]
            def run(p):
                r=execute(p);r.update(changes)
                if changes.get('failedStep')=='missing':del r['failedStep']
                return r
            with self.subTest(changes=changes):
                self.assertFalse(b.run_batch(plan,run,out.append));self.assertEqual(out[-1]['completedProjects'],0);self.assertEqual(out[-1]['failedProjects'],3)
    def test_invalid_checkpoint_rejected_before_execution(self):
        plan=fixture();rows=[];b.run_batch(plan,execute,rows.append)
        for changes in ({'schema':'wrong'},{'completedSteps':True},{'completedSteps':1.0},{'failedStep':1}):
            prior=[dict(rows[0],result=dict(rows[0]['result'],**changes))];calls=[]
            with self.subTest(changes=changes),self.assertRaises(ValueError):b.run_batch(plan,calls.append,lambda r:None,prior=prior,verify=verify)
            self.assertEqual(calls,[])
        for report in ({'failedStep':None,'completedSteps':True,'plannedSteps':1},{'failedStep':None,'completedSteps':1,'plannedSteps':1.0},{}):
            with self.subTest(report=report),self.assertRaises(ValueError):b.run_batch(plan,execute,lambda r:None,prior=rows[:1],verify=lambda r:report)
        plan={'schema':plan['schema'],'projects':plan['projects'][:1]};rows=[];b.run_batch(plan,execute,rows.append)
        with self.assertRaises(ValueError):b.run_batch(plan,execute,lambda r:None,prior=[rows[0],dict(rows[1],completedProjects=True)],verify=verify)
    def test_sweep_budget_stops_before_remaining_validation(self):
        job={'schema':'rhmath-external-job/1','engine':'numpy','operation':'fixture','parameters':{'x':0,'a':'研'*100000,'b':'a'*100000}}
        plan={'schema':'rhmath-parameter-sweep/1','job':job,'grid':{'x':list(range(16))}}
        calls=[]
        with self.assertRaisesRegex(ValueError,'expanded sweep exceeds'):b.parameter_sweep(plan,[{'job':job}],calls.append)
        self.assertGreater(len(calls),0);self.assertLess(len(calls),16)
        self.assertEqual(len(calls),9)
    def test_sweep_order_and_utf8(self):
        job={'schema':'rhmath-external-job/1','engine':'numpy','operation':'fixture','parameters':{'x':0,'label':'实验'}}
        plan={'schema':'rhmath-parameter-sweep/1','job':job,'grid':{'x':[1,2],'label':['甲','乙']}}
        batch=b.parameter_sweep(plan,[{'job':job}],lambda p:None)
        self.assertEqual([x['project']['jobs'][0]['parameters'] for x in batch['projects']],[{'x':1,'label':'甲'},{'x':2,'label':'甲'},{'x':1,'label':'乙'},{'x':2,'label':'乙'}]);self.assertEqual(job['parameters'],{'x':0,'label':'实验'})

if __name__=='__main__':unittest.main()
