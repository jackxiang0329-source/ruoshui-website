import copy,hashlib,importlib.util,json,pathlib,unittest
ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

b=load('rhmath-batch');h=load('rhmath-batch-http');science=load('rhmath-integrated-science')
def pair(name,v):
    s=b.encode(v);return {name+'Json':s,name+'Sha256':hashlib.sha256(s.encode()).hexdigest()}
ENV={'schema':'rhmath-execution-environment/1','fixture':True}
def verify(r):
    # Fixture verifier checks the result hash and reference value; production uses workspace.verify_result.
    s=r['steps'][0]
    if hashlib.sha256(s['resultJson'].encode()).hexdigest()!=s['resultSha256']:raise ValueError('result digest mismatch')
    if json.loads(s['resultJson'])['result']['effectiveNumber']!=4:raise ValueError('incorrect result')
    return {'environmentVerified':True,'completedSteps':1,'plannedSteps':1,'failedStep':None}

class Tests(unittest.TestCase):
    def setUp(self):
        j={'schema':'rhmath-external-job/1','engine':'numpy','operation':'numpy_hhi_concentration','parameters':{'weights':[1,1,1,1]}}
        self.batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[j]}} for i in range(8)]}
        self.calls=[];self.out=[];self.started=[]
        b.run_batch(self.batch,self.execute,self.out.append);self.prior=copy.deepcopy(self.out[:3]);self.calls.clear();self.out.clear()
    def execute(self,p):
        self.calls.append(p);j=p['jobs'][0];data=science.run(j['operation'],j['parameters']);r={'schema':'rhmath-external-result/1','status':'completed','engine':j['engine'],'operation':j['operation'],'result':data}
        return {'schema':'rhmath-scientific-project-result/1','completedSteps':1,'failedStep':None,'steps':[{'index':1,'status':'completed',**pair('job',j),**pair('result',r)}],**pair('project',p),**pair('environment',ENV)}
    def stream(self,prior,verifier=None):
        return h.stream_batch({'batch':self.batch,'workers':2,'prior':prior},b,self.execute,lambda p:None,lambda:self.started.append(True),lambda raw:self.out.append(json.loads(raw)),verify=verifier or h.checkpoint_verifier(b.encode(ENV),verify))
    def test_actual_science_resume(self):
        self.assertTrue(self.stream(self.prior));self.assertEqual(len(self.calls),5);self.assertEqual(self.out[:3],self.prior);self.assertEqual(self.out[-1]['completedProjects'],8)
    def test_reject_changed_environment_before_start(self):
        r=copy.deepcopy(self.prior);r[0]['result'].update(pair('environment',{**ENV,'fixture':False}))
        with self.assertRaisesRegex(ValueError,'environment differs'):self.stream(r)
        self.assertEqual((self.started,self.calls,self.out),([],[],[]))
    def test_reject_corrupt_result_or_wrong_plan_before_start(self):
        for edit in ('result','id'):
            r=copy.deepcopy(self.prior)
            if edit=='result':r[0]['result']['steps'][0]['resultJson']+=' '
            else:r[0]['id']='wrong'
            with self.assertRaises(ValueError):self.stream(r)
        self.assertEqual((self.started,self.calls,self.out),([],[],[]))
    def test_reject_missing_evidence(self):
        with self.assertRaisesRegex(ValueError,'not verified'):self.stream(self.prior,h.checkpoint_verifier(b.encode(ENV),lambda r:{'environmentVerified':False}))
        with self.assertRaises(ValueError):self.stream([])
        self.assertEqual(self.started,[])
    def test_failed_rows_recomputed(self):
        r=copy.deepcopy(self.prior);r[1]={'schema':'rhmath-batch-project/1','index':2,'id':'1','projectSha256':r[1]['projectSha256'],'status':'failed','error':'fixture'}
        self.assertTrue(self.stream(r));self.assertEqual(len(self.calls),6);self.assertEqual(self.out[1]['status'],'completed')

if __name__=='__main__':unittest.main()
