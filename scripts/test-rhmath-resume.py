import importlib.util,pathlib,unittest,hashlib,json,copy
P=pathlib.Path(__file__).with_name('rhmath-resume.py')
s=importlib.util.spec_from_file_location('resume',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
def encode(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(v):return hashlib.sha256(v.encode()).hexdigest()
def fixture():
 p=encode({'schema':'rhmath-scientific-project/1','jobs':[1,2,3]});e=encode({'schema':'rhmath-execution-environment/1','version':'fixture'})
 steps=[]
 for i in (1,2):
  j=encode({'job':i});r=encode({'result':{'x':[i]}})
  steps.append({'index':i,'status':'completed','jobJson':j,'jobSha256':digest(j),'resultJson':r,'resultSha256':digest(r)})
 steps.append({'index':3,'status':'failed','error':'fixture'})
 return {'projectJson':p,'projectSha256':digest(p),'environmentJson':e,'environmentSha256':digest(e),'steps':steps,'completedSteps':2,'failedStep':3}
def verify(r):
 for k in ('project','environment'):
  if digest(r[k+'Json'])!=r[k+'Sha256']:raise ValueError('digest mismatch')
 for row in r['steps'][:r['completedSteps']]:
  for k in ('job','result'):
   if digest(row[k+'Json'])!=row[k+'Sha256']:raise ValueError('digest mismatch')
 return {'plannedSteps':3,'completedSteps':r['completedSteps'],'failedStep':r['failedStep'],'environmentVerified':True}
class Tests(unittest.TestCase):
 def test_prefix(self):
  r=fixture();p,previous,total=m.prepare(r,r['projectJson'],r['environmentJson'],verify,encode,digest)
  self.assertEqual(p,r['steps'][:2]);self.assertEqual(previous,[{'result':{'x':[1]}},{'result':{'x':[2]}}]);self.assertGreater(total,0)
  p[0]['status']='changed';self.assertEqual(r['steps'][0]['status'],'completed')
 def test_reject(self):
  r=fixture()
  for p,e in [('changed',r['environmentJson']),(r['projectJson'],'changed')]:
   with self.assertRaises(ValueError):m.prepare(r,p,e,verify,encode,digest)
  bad=copy.deepcopy(r);bad['steps'][0]['resultJson']='{}'
  with self.assertRaisesRegex(ValueError,'digest mismatch'):m.prepare(bad,r['projectJson'],r['environmentJson'],verify,encode,digest)
  for n,f in [(0,1),(2,2)]:
   bad={**r,'completedSteps':n,'failedStep':f}
   with self.assertRaises(ValueError):m.prepare(bad,r['projectJson'],r['environmentJson'],verify,encode,digest)
  with self.assertRaises(ValueError):m.prepare(r,r['projectJson'],r['environmentJson'],lambda x:{**verify(x),'environmentVerified':False},encode,digest)
if __name__=='__main__':unittest.main()
