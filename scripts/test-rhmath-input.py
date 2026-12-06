import importlib.util,pathlib,unittest
P=pathlib.Path(__file__).with_name('rhmath-input.py')
s=importlib.util.spec_from_file_location('rhmath_input',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_valid(self):
  for x in (0,1e30,-1.5,'DNA',[],[1,'x'],[0]*8192,[[1,2],[3,4]]):m.validate_value(x)
  m.validate_parameters({'samples':[0]*8192,'spacing':1})
 def test_invalid_values(self):
  for x in (True,None,{},[{}],[None],float('nan'),float('inf'),1e31,10**400,[0]*8193,'a'*100001,'😀'*50001):
   with self.subTest(kind=type(x).__name__),self.assertRaises(ValueError):m.validate_value(x)
 def test_depth(self):
  v=0
  for _ in range(8):v=[v]
  m.validate_value(v)
  with self.assertRaises(ValueError):m.validate_value([v])
 def test_references(self):
  r={'$ref':{'step':1,'path':['values',0]}}
  m.validate_parameters({'x':r},True)
  with self.assertRaises(ValueError):m.validate_parameters({'x':r})
  for step,path in ((True,['x']),(9,['x']),(1,[]),(1,['__proto__']),(1,[2**53]),(1,[-1])):
   with self.assertRaises(ValueError):m.validate_parameters({'x':{'$ref':{'step':step,'path':path}}},True)
 def test_utf8(self):
  self.assertEqual(m.validate_bytes('汉',5),'"汉"')
  with self.assertRaises(ValueError):m.validate_bytes('汉',4)
  with self.assertRaises(ValueError):m.validate_bytes(float('nan'))
 def test_string_exact_limits(self):
  for x in ('a'*100000,'汉'*100000,'😀'*50000,'a'*99998+'😀'):
   m.validate_value(x)
  for x in ('a'*100001,'汉'*100001,'😀'*50001,'a'*99999+'😀','\ud800'):
   with self.assertRaises(ValueError):m.validate_value(x)
  for k in ('a'*100,'汉'*100,'😀'*50):m.validate_parameters({'x':{'$ref':{'step':1,'path':[k]}}},True)
  for k in ('a'*101,'汉'*101,'😀'*51,'\ud800'):
   with self.assertRaises(ValueError):m.validate_parameters({'x':{'$ref':{'step':1,'path':[k]}}},True)
 def test_ascii_and_multibyte_json_budget(self):
  for value in ('abc','汉','😀','a\n\t','\\"',{'values':[1,2,3],'label':'实验'}):
   import json
   text=json.dumps(value,ensure_ascii=False,allow_nan=False,sort_keys=True,separators=(',',':'))
   n=len(text.encode('utf-8'))
   self.assertEqual(m.validate_bytes(value,n),text)
   with self.assertRaises(ValueError):m.validate_bytes(value,n-1)
  with self.assertRaises(ValueError):m.validate_bytes('\ud800')
 def test_large_strings_rejected_without_encoding(self):
  class Huge(str):
   def encode(self,*a,**k):raise AssertionError('oversize string encoded')
  with self.assertRaises(ValueError):m.validate_value(Huge('研'*100001))
  with self.assertRaises(ValueError):m.validate_parameters({'x':{'$ref':{'step':1,'path':[Huge('研'*101)]}}},True)
if __name__=='__main__':unittest.main()
