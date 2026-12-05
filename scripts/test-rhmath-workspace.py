import importlib.util as iu, pathlib, tempfile, unittest, copy, json
R=pathlib.Path(__file__).parent
def load(n):
 s=iu.spec_from_file_location(n,R/(n+'.py'));m=iu.module_from_spec(s);s.loader.exec_module(m);return m
w=load('rhmath-workspace'); ref=load('rhmath-workflow')
class Tests(unittest.TestCase):
 def test_csv(self):
  self.assertEqual(w.profile_csv('a,b\n1,\n1,\n2,"x,y"\n'),{'rows':3,'columns':['a','b'],'missing':[0,2],'duplicateRows':1})
  for bad in ('a,a\n1,2','a,b\n1','a,b\n"unclosed'):
   with self.assertRaises((ValueError,w.csv.Error)):w.profile_csv(bad)
 def test_bib(self):
  rows,summary=w.bibliography([{'title':'Test','doi':'https://doi.org/10.1234/ABC'},{'title':' test ','doi':'10.1234/abc'}]);self.assertEqual(summary['duplicateDOI'],[2]);self.assertEqual(summary['repeatedTitle'],[2]);self.assertEqual(rows[0]['doi'],'10.1234/abc')
 def test_db(self):
  with tempfile.TemporaryDirectory() as d:
   db=w.Workspace(pathlib.Path(d)/'db.sqlite3',ref.resolve); a=db.put('dataset','A_1',['tag'],'x\n1'); b=db.put('dataset','another',[],'x\n1');self.assertEqual(a['id'],b['id']);self.assertEqual(len(db.list('A_')),1);self.assertEqual(len(db.list('%')),0);self.assertEqual(db.get(a['id'])['payload'],'x\n1');self.assertTrue(db.remove(a['id']));self.assertEqual(db.list(),[])
 def test_import(self):
  with tempfile.TemporaryDirectory() as d:
   a=w.Workspace(pathlib.Path(d)/'a.sqlite3',ref.resolve); b=w.Workspace(pathlib.Path(d)/'b.sqlite3',ref.resolve); x=a.put('bibliography','papers',['biology'],[{'title':'Test','doi':'10.1234/ABC'}]); exported=a.get(x['id']); self.assertEqual(b.import_artifact(exported)['id'],x['id']); self.assertEqual(b.get(x['id'])['payload'],exported['payload']); bad=copy.deepcopy(exported);bad['payload'][0]['title']='changed'
   with self.assertRaises(ValueError):b.import_artifact(bad)
   self.assertEqual(len(b.list()),1)
 def test_result(self):
  j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'demo','parameters':{'x':1}}; p={'schema':'rhmath-scientific-project/1','jobs':[j]}; result={'schema':'rhmath-external-result/1','status':'completed','engine':'scipy','operation':'demo','result':{'scope':'fixture'}}; step={'index':1,'status':'completed'};r={'schema':'rhmath-scientific-project-result/1','steps':[step],'completedSteps':1,'failedStep':None}
  for obj,k,dst in [(p,'project',r),(j,'job',step),(result,'result',step)]:dst[k+'Json']=w.encode(obj);dst[k+'Sha256']=w.digest(dst[k+'Json'])
  self.assertEqual(w.verify_result(r,ref.resolve)['completedSteps'],1);bad=copy.deepcopy(r);bad['steps'][0]['resultJson']+=' '
  with self.assertRaises(ValueError):w.verify_result(bad,ref.resolve)
  bad=copy.deepcopy(r);bad['completedSteps']=0
  with self.assertRaises(ValueError):w.verify_result(bad,ref.resolve)
if __name__=='__main__':unittest.main()
