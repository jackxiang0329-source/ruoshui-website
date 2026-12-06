import importlib.util,pathlib,sys,tempfile,unittest,json
P=pathlib.Path(__file__).with_name('rhmath-acceptance.py')
s=importlib.util.spec_from_file_location('acceptance',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
    def test_process_evidence_and_failure(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);cmd=[sys.executable,'-c','import json,sys;print("warning",file=sys.stderr);print(json.dumps({"ok":True}))']
            r=m.run_stage(p,p,'good',cmd,5,lambda x:m.need(x['ok'],'invalid'))
            self.assertEqual(r['status'],'passed');self.assertEqual((p/r['stderrLog']).read_text().strip(),'warning')
            r=m.run_stage(p,p,'bad',[sys.executable,'-c','raise SystemExit(7)'],5)
            self.assertEqual(r['status'],'failed');self.assertEqual(r['exitCode'],7)
            r=m.run_stage(p,p,'missing',[str(p/'missing')],5)
            self.assertEqual(r['status'],'failed')
            r=m.run_stage(p,p,'wrong',cmd,5,lambda x:m.need(False,'fixture rejection'))
            self.assertEqual(r['error'],'fixture rejection')
            r=m.run_stage(p,p,'timeout',[sys.executable,'-c','import time;time.sleep(2)'],.05)
            self.assertEqual(r['status'],'failed')
    def test_catalog_and_recipe_coverage(self):
        ops={'a','b'};recipes={'r':2}
        r={'schema':'rhmath-catalog-audit/1','coverage':'full-catalog','total':2,'catalogTotal':2,'passed':2,'failed':0,'performance':{'passed':True},'rows':[{'operation':x,'status':'passed'} for x in ops]}
        m.evidence('catalog',r,ops,recipes)
        for change in ({'coverage':'selected-operations'},{'performance':{'passed':False}},{'rows':[r['rows'][0],r['rows'][0]]}):
            with self.assertRaises(ValueError):m.evidence('catalog',{**r,**change},ops,recipes)
        v={'schema':'rhmath-recipe-audit/1','coverage':'all-recipes','total':1,'catalogTotal':1,'passed':1,'failed':0,'performance':{'passed':True},'rows':[{'id':'r','status':'passed','completedSteps':2,'plannedSteps':2,'failedStep':None}]}
        m.evidence('recipes',v,ops,recipes)
        for change in ({'performance':{'passed':False}},{'performance':{}},{'coverage':'selected-recipe'}):
            with self.assertRaises(ValueError):m.evidence('recipes',{**v,**change},ops,recipes)
        v['rows'][0]['completedSteps']=1
        with self.assertRaises(ValueError):m.evidence('recipes',v,ops,recipes)
if __name__=='__main__':unittest.main()
