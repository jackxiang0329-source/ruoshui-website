import hashlib,importlib.util,json,pathlib,unittest
P=pathlib.Path(__file__).parent
def load(name):
 s=importlib.util.spec_from_file_location(name,P/(name+'.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
report=load('rhmath-report');workspace=load('rhmath-workspace');workflow=load('rhmath-workflow')
def encode(v):return json.dumps(v,ensure_ascii=False,allow_nan=False,sort_keys=True,separators=(',',':'))
def pair(name,v):
 s=encode(v);return {name+'Json':s,name+'Sha256':hashlib.sha256(s.encode()).hexdigest()}
def fixture():
 j={'schema':'rhmath-external-job/1','engine':'numpy','operation':'numpy_weighted_line','parameters':{'x':[1,2,3],'y':[2,4,6],'sigma':[1,1,1]}}
 r={'schema':'rhmath-external-result/1','status':'completed','operation':j['operation'],'engine':j['engine'],'engineVersion':'<script>bad</script>','result':{'scope':'<img src=x onerror=alert(1)>','slope':123.456,'privateArray':[987654321]}}
 return {'schema':'rhmath-scientific-project-result/1','completedSteps':1,'failedStep':None,'steps':[{'index':1,'status':'completed',**pair('job',j),**pair('result',r)}],**pair('project',{'schema':'rhmath-scientific-project/1','jobs':[j]}),**pair('environment',{'schema':'rhmath-execution-environment/1','python':'3.12'})}
def verify(v):return workspace.verify_result(v,workflow.resolve)
class Tests(unittest.TestCase):
 def test_privacy_and_escape(self):
  r=fixture();s=report.render(r,verify)
  self.assertIn('RHMath 科研执行报告',s);self.assertNotIn('<script>',s);self.assertNotIn('<img src=x',s);self.assertIn('&lt;img',s);self.assertNotIn('123.456',s);self.assertNotIn('987654321',s)
  s=report.render(r,verify,True);self.assertIn('123.456',s);self.assertNotIn('987654321',s);self.assertIn(r['projectSha256'],s)
 def test_tamper(self):
  r=fixture();r['steps'][0]['resultJson']+=' '
  with self.assertRaises(ValueError):report.render(r,verify)
 def test_failure_and_skipped_steps(self):
  r=fixture();p=json.loads(r['projectJson']);p['jobs']*=3;r.update(pair('project',p));r['steps'].append({'index':2,'status':'failed','error':'private-error'});r['failedStep']=2
  s=report.render(r,verify);self.assertIn('未执行',s);self.assertNotIn('private-error',s)
  self.assertIn('private-error',report.render(r,verify,True))
if __name__=='__main__':unittest.main()
