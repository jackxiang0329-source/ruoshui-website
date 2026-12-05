import copy,importlib.util,json,pathlib,sqlite3,tempfile,unittest
P=pathlib.Path(__file__).resolve().parent
def load(name):
    s=importlib.util.spec_from_file_location(name,P/(name+'.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
bundle=load('rhmath-bundle');workspace=load('rhmath-workspace');workflow=load('rhmath-workflow')
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.a=workspace.Workspace(pathlib.Path(self.tmp.name)/'a.db',workflow.resolve)
        self.b=workspace.Workspace(pathlib.Path(self.tmp.name)/'b.db',workflow.resolve)
    def fixtures(self):
        j={'schema':'rhmath-external-job/1','engine':'numpy','operation':'fixture','parameters':{'x':[1,2]}}
        p={'schema':'rhmath-scientific-project/1','jobs':[j]};e={'schema':'rhmath-execution-environment/1'}
        result={'schema':'rhmath-external-result/1','status':'completed','engine':'numpy','operation':'fixture','result':{'values':[1,2],'scope':'fixture'}}
        def pack(k,v):
            text=workspace.encode(v);return {k+'Json':text,k+'Sha256':workspace.digest(text)}
        r={'schema':'rhmath-scientific-project-result/1','steps':[{'index':1,'status':'completed',**pack('job',j),**pack('result',result)}],'completedSteps':1,'failedStep':None,**pack('project',p),**pack('environment',e)}
        return [self.a.put(k,k,['tag'],v)['id'] for k,v in [('dataset','x,y\n1,2\n'),('project',p),('result',r),('bibliography',[{'title':'Research','doi':'10.1234/example'}]),('note','note')]]
    def test_roundtrip_and_deduplication(self):
        ids=self.fixtures();value=self.a.export_bundle(ids,bundle)
        preview=self.b.inspect_bundle(value,bundle)
        self.assertEqual(preview['newItems'],5);self.assertEqual(len(self.b.list()),0)
        original=self.b.put('note','local title',[],'note')
        self.assertEqual(self.b.inspect_bundle(value,bundle,True)['imported'],4)
        self.assertEqual(self.b.get(original['id'])['title'],'local title')
        self.assertEqual(self.b.inspect_bundle(value,bundle,True)['existing'],5)
        self.assertEqual({x['id'] for x in self.b.list()},set(ids))
    def test_tampering_and_atomic_rollback(self):
        ids=self.fixtures();v=self.a.export_bundle(ids,bundle)
        bad=copy.deepcopy(v);bad['artifacts'][-1]['payload']='changed'
        with self.assertRaisesRegex(ValueError,'bundle digest'):self.b.inspect_bundle(bad,bundle,True)
        bad=bundle.make(bad['artifacts'])
        with self.assertRaisesRegex(ValueError,'artifact digest'):self.b.inspect_bundle(bad,bundle,True)
        self.assertEqual(self.b.list(),[])
        with self.b.connect() as db:
            db.execute("CREATE TRIGGER fail_note BEFORE INSERT ON artifacts WHEN NEW.kind='note' BEGIN SELECT RAISE(ABORT,'fixture failure'); END")
        with self.assertRaises(sqlite3.IntegrityError):self.b.inspect_bundle(v,bundle,True)
        self.assertEqual(self.b.list(),[])
    def test_limits_and_recomputed_summary(self):
        ids=self.fixtures();v=self.a.export_bundle(ids,bundle)
        with self.assertRaises(ValueError):self.a.export_bundle([ids[0],ids[0]],bundle)
        with self.assertRaises(ValueError):self.a.export_bundle(['0'*64],bundle)
        changed=copy.deepcopy(v['artifacts']);changed[0]['summary']={'rows':999}
        self.b.inspect_bundle(bundle.make(changed),bundle,True)
        self.assertEqual(self.b.get(ids[0])['summary']['rows'],1)
        with self.assertRaises(ValueError):self.b.inspect_bundle(bundle.make([changed[0],changed[0]]),bundle)
if __name__=='__main__':unittest.main()
