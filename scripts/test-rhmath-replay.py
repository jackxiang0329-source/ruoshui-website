import importlib.util, pathlib, json, hashlib, unittest
P=pathlib.Path(__file__).parent
def load(name):
    s=importlib.util.spec_from_file_location(name,P/(name+'.py')); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
r=load('rhmath-replay')
class ReplayTests(unittest.TestCase):
    def test_compare(self):
        self.assertEqual(r.compare_values([1,2],[1,2+1e-9],1e-10,1e-8)['differences'],0)
        for a,b in [({'x':1},{'x':2}),([1,2],[1]),({'x':1},{'y':1}),(True,1),('a','b')]:
            self.assertEqual(r.compare_values(a,b,0,0)['differences'],1)
        with self.assertRaises(ValueError):r.compare_values(float('inf'),1,0,0)
    def test_replay_real_engine(self):
        lab=load('rhmath-lab'); w=load('rhmath-workspace'); f=load('rhmath-workflow')
        p={'schema':'rhmath-scientific-project/1','jobs':[{'schema':'rhmath-external-job/1','engine':'scipy','operation':'scipy_poisson','parameters':{'size':3,'source':1}}]}
        original=lab.project(p)
        verify=lambda x:w.verify_result(x,f.resolve)
        result=r.replay(original,lab.project,verify)
        self.assertEqual(result['status'],'within-tolerance')
        self.assertEqual(result['environmentComparison'],'same-fingerprint')
        bad=dict(original,projectSha256='0'*64)
        with self.assertRaises(ValueError):r.replay(bad,lab.project,verify)
        with self.assertRaises(ValueError):r.replay(original,lab.project,verify,rtol=.2)
if __name__=='__main__':unittest.main()
