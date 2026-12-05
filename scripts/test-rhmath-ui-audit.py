import importlib.util,pathlib,unittest,copy
P=pathlib.Path(__file__).with_name('rhmath-ui-audit.py')
s=importlib.util.spec_from_file_location('ui',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def fixture(self):
  return {'schema':'rhmath-ui-audit/1','status':'passed','catalogCount':152,'disciplineCount':13,'uiBudgetMs':10000,'projectBudgetMs':30000,'profiles':[{'profile':p,'status':'passed','checks':list(m.CHECKS),'operations':list(m.OPERATIONS),'pageErrors':[],'catalogMs':50,'searchMaxMs':10,'dataQualityMs':100,'planMs':100,'projectMs':2000,'figureMs':20,'reportMs':200,'batchMs':2000,'measurementMs':200} for p in m.PROFILES]}
 def test_complete(self):
  m.verify_evidence(self.fixture(),152,13)
 def test_fail_closed(self):
  for update in ({'status':'failed'},{'catalogCount':151},{'profiles':[]},{'uiBudgetMs':float('nan')}):
   with self.assertRaises(ValueError):m.verify_evidence({**self.fixture(),**update},152,13)
  for update in ({'status':'failed'},{'checks':[]},{'operations':['fake']},{'pageErrors':['error']},{'projectMs':30001},{'catalogMs':-1},{'reportMs':None},{'dataQualityMs':10001},{'batchMs':30001},{'measurementMs':10001}):
   r=self.fixture();r['profiles'][0].update(update)
   with self.assertRaises(ValueError):m.verify_evidence(r,152,13)
 def test_duplicate_profile(self):
  r=self.fixture();r['profiles'][1]['profile']='desktop'
  with self.assertRaises(ValueError):m.verify_evidence(r,152,13)
if __name__=='__main__':unittest.main()
