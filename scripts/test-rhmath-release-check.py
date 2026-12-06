import ast,importlib.util,json,pathlib,tempfile,unittest
P=pathlib.Path(__file__).with_name('rhmath-release-check.py');s=importlib.util.spec_from_file_location('gate',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_fixture(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);scripts=root/'scripts';scripts.mkdir();src=root/'cloudflare-rh/src';src.mkdir(parents=True);entries=[]
   for i,(module,name) in enumerate(m.REGISTRIES.items()):
    op='operation'+str(i);(scripts/('rhmath-'+module+'.py')).write_text(f'{name} = {{"{op}": ("fixture", {{"x"}})}}\n');entries.append({'title':op,'job':{'schema':'rhmath-external-job/1','engine':'fixture','operation':op,'parameters':{'x':1}}})
   recipes=[{'id':'fixture','title':'fixture','scope':'fixture','project':{'schema':'rhmath-scientific-project/1','jobs':[entries[0]['job']]}}];(scripts/'rhmath-scientific-recipes.json').write_text(json.dumps(recipes));local=scripts/'rhmath-lab-catalog.json';web=src/'latex-research-external.js';local.write_text(json.dumps(entries));disciplines={x['job']['operation']:'fixture' for x in entries};(scripts/'rhmath-research-disciplines.json').write_text(json.dumps(disciplines));suffix=';\nexport const EXTERNAL_RESEARCH_DISCIPLINES='+json.dumps(disciplines)+';\nexport const EXTERNAL_SCIENTIFIC_RECIPES='+json.dumps(recipes)+';\n';web.write_text('export const EXTERNAL_ENGINE_PRESETS='+json.dumps(entries)+suffix);self.assertEqual(m.check(root)['operations'],len(entries));web.write_text('export const EXTERNAL_ENGINE_PRESETS=[];\n')
   with self.assertRaisesRegex(ValueError,'catalogs differ'):m.check(root)
   web.write_text('export const EXTERNAL_ENGINE_PRESETS='+json.dumps(entries)+suffix);(scripts/'rhmath-broken.py').write_text('def broken(:\n')
   with self.assertRaises(SyntaxError):m.check(root)
 def test_index_without_imports(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d)
   for i,(module,name) in enumerate(m.REGISTRIES.items()):
    (root/('rhmath-'+module+'.py')).write_text(f'{name} = {{"op{i}": ("fixture", {{"x"}})}}\nraise RuntimeError("must not import")\n')
   index=m.operation_index(root)
   self.assertEqual(len(index),len(m.REGISTRIES))
   self.assertEqual(index['op0'],('external-runner','fixture',frozenset({'x'})))
   (root/'rhmath-coupled.py').write_text('OPS={"op0":("fixture",{"x"})}')
   with self.assertRaisesRegex(ValueError,'duplicate'):m.operation_index(root)
 def test_recipes(self):
  reg={'op':('numpy',{'x'})};job={'schema':'rhmath-external-job/1','operation':'op','engine':'numpy','parameters':{'x':1}}
  ref={**job,'parameters':{'x':{'$ref':{'step':1,'path':['values',0]}}}}
  r={'id':'a','title':'fixture','scope':'fixture','project':{'schema':'rhmath-scientific-project/2','jobs':[job,ref]}}
  self.assertEqual(m.check_recipes([r],reg),2)
  for jobs in ([ref],[job,{**ref,'parameters':{'x':{'$ref':{'step':2,'path':['values']}}}}],[job,{**ref,'parameters':{'x':{'$ref':{'step':1,'path':['__proto__']}}}}],[{**job,'engine':'wrong'}]):
   with self.subTest(jobs=jobs),self.assertRaises(ValueError):m.check_recipes([{**r,'project':{**r['project'],'jobs':jobs}}],reg)
  with self.assertRaises(ValueError):m.check_recipes([r,r],reg)
  with self.assertRaisesRegex(ValueError,'noncanonical'):m.check_recipes([{**r,'project':{**r['project'],'jobs':[job]}}],reg)
 def test_duplicate(self):
  with self.assertRaisesRegex(ValueError,'duplicate'):m.registry(ast.parse('OPS={"a":1,"a":2}'),'OPS')
if __name__=='__main__':unittest.main()
