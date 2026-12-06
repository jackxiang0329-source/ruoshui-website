import importlib.util,pathlib,unittest,json,threading
P=pathlib.Path(__file__).with_name('rhmath-audit.py');s=importlib.util.spec_from_file_location('audit',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
def item(op,device='cpu'):return {'job':{'operation':op,'engine':'fixture','parameters':{'device':device}}}
def result(j):return {'resultJson':json.dumps({'status':'completed','operation':j['operation'],'engine':j['engine'],'engineVersion':'1','result':{'scope':'fixture'}})}
class Tests(unittest.TestCase):
 def test_parallel_order(self):
  barrier=threading.Barrier(2,timeout=5);active=0;peak=0;lock=threading.Lock()
  def execute(j):
   nonlocal active,peak
   with lock:active+=1;peak=max(active,peak)
   try:
    if j['operation'] in ('a','b'):barrier.wait()
    if j['operation']=='b':raise ValueError('fixture error')
    return result(j)
   finally:
    with lock:active-=1
  r=m.audit([item(x) for x in 'abcd'],execute,None,lambda *_:{},workers=2);self.assertEqual(peak,2);self.assertEqual([x['operation'] for x in r['rows']],list('abcd'));self.assertEqual(r['passed'],3);self.assertEqual(r['failed'],1);self.assertEqual(r['workers'],2)
 def test_rejections(self):
  calls=[]
  def execute(j):calls.append(j);return result(j)
  r=m.audit([item('a'),item('a')],execute,None,lambda *_:{},2);self.assertEqual(r['failed'],2);self.assertEqual(calls,[])
  for w in [0,5,True,1.5]:
   with self.assertRaises(ValueError):m.audit([item('a')],execute,None,lambda *_:{},w)
  with self.assertRaises(ValueError):m.audit([item('a','cuda')],execute,None,lambda *_:{},2)
  self.assertEqual(calls,[])
 def test_performance_budget(self):
  from unittest.mock import patch
  with patch.object(m.time,'monotonic',side_effect=[0,0,1,1,4,4,9,9]):
   r=m.audit([item(x) for x in 'abc'],result,None,lambda *_:{},max_job_seconds=2)
  self.assertEqual(r['passed'],3);self.assertEqual(r['performance']['slowOperations'],['b','c']);self.assertEqual(r['performance']['p95Seconds'],5);self.assertFalse(r['performance']['passed'])
  for v in [0,-1,float('nan'),True]:
   with self.assertRaises(ValueError):m.audit([item('a')],result,None,lambda *_:{},max_job_seconds=v)
 def test_discipline_selection(self):
  templates=[item('a'),item('b'),item('c')];templates[2]['job']['engine']='other';disc={'a':'physics','b':'physics','c':'biology'};calls=[]
  def run(j):
   calls.append(j['operation'])
   if j['operation']=='b':raise ValueError('fixture failure')
   return result(j)
  r=m.audit(templates,run,None,lambda _,t:{'count':len(t)},disciplines=disc,discipline='physics')
  self.assertEqual(calls,['a','b']);self.assertEqual(r['coverage'],'selected-operations');self.assertEqual(r['catalogTotal'],3);self.assertEqual(r['environment']['count'],3);self.assertEqual(r['byDiscipline']['physics']['failed'],1);self.assertEqual(r['byDiscipline']['physics']['passed'],1)
  full=m.audit(templates,result,None,lambda *_:{},disciplines=disc);self.assertEqual(full['coverage'],'full-catalog');self.assertEqual(full['total'],3);self.assertEqual(len(full['byDiscipline']),2)
  for kwargs in ({'discipline':'unknown'},{'engine':'unknown'},{'discipline':'physics','engine':'other'}):
   with self.assertRaises(ValueError):m.audit(templates,result,None,lambda *_:{},disciplines=disc,**kwargs)
  with self.assertRaises(ValueError):m.audit(templates,result,None,lambda *_:{},disciplines={'a':'physics'})
 def test_recipe_audit(self):
  recipes=[{'id':x,'title':x,'project':{'jobs':[1,2]}} for x in ('a','b')];calls=[]
  def execute(p):
   calls.append(p)
   return {'steps':[{'error':'fixture failure'}]} if len(calls)==2 else {'steps':[{},{}]}
  def verify(r):
   n=len(r['steps']);return {'completedSteps':n,'plannedSteps':2,'failedStep':None if n==2 else 2}
  r=m.audit_recipes(recipes,execute,verify);self.assertEqual(r['passed'],1);self.assertEqual(r['failed'],1);self.assertEqual(r['rows'][1]['error'],'fixture failure');self.assertEqual(r['coverage'],'all-recipes')
  r=m.audit_recipes(recipes,lambda _: {'steps':[{},{}]},verify,'b');self.assertEqual(r['total'],1);self.assertEqual(r['catalogTotal'],2);self.assertEqual(r['coverage'],'selected-recipe')
  with self.assertRaises(ValueError):m.audit_recipes(recipes,execute,verify,'unknown')
  with self.assertRaises(ValueError):m.audit_recipes([recipes[0],recipes[0]],execute,verify)
 def test_recipe_parallel_and_budget(self):
  recipes=[{'id':x,'title':x,'project':{'jobs':[{'parameters':{}}]}} for x in ('a','b')]
  barrier=threading.Barrier(2,timeout=5)
  def execute(p):
   barrier.wait();return {'steps':[{}]}
  def verify(r):return {'completedSteps':1,'plannedSteps':1,'failedStep':None}
  r=m.audit_recipes(recipes,execute,verify,workers=2,max_recipe_seconds=10)
  self.assertEqual([x['id'] for x in r['rows']],['a','b']);self.assertEqual(r['passed'],2);self.assertTrue(r['performance']['passed'])
  from unittest.mock import patch
  with patch.object(m.time,'monotonic',side_effect=[0,0,2,2,5,5]):
   r=m.audit_recipes(recipes,lambda p:{'steps':[{}]},verify,max_recipe_seconds=1)
  self.assertFalse(r['performance']['passed']);self.assertEqual(r['performance']['slowRecipes'],['a','b']);self.assertEqual(r['performance']['p95Seconds'],3)
  for kw in ({'workers':0},{'workers':True},{'max_recipe_seconds':float('nan')}):
   with self.assertRaises(ValueError):m.audit_recipes(recipes,execute,verify,**kw)
  recipes[0]['project']['jobs'][0]['parameters']['device']='cuda'
  with self.assertRaises(ValueError):m.audit_recipes(recipes,execute,verify,workers=2)
if __name__=='__main__':unittest.main()
