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
if __name__=='__main__':unittest.main()
