import importlib.util, hashlib, pathlib, unittest
p=pathlib.Path(__file__).with_name('rhmath-batch.py');s=importlib.util.spec_from_file_location('batch',p);b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
class BatchTests(unittest.TestCase):
    def test_continuation(self):
        p={'schema':'rhmath-scientific-project/1','jobs':[{'x':1}]}; q={'schema':'rhmath-scientific-batch/1','projects':[{'id':i,'project':p} for i in ['a','b','c']]};rows=[];calls=[]
        def run(p):
            calls.append(p)
            if len(calls)==2: raise ValueError('fixture failure')
            return {'schema':'rhmath-scientific-project-result/1','projectSha256':hashlib.sha256(b.encode(p).encode()).hexdigest(),'completedSteps':1,'failedStep':None}
        self.assertFalse(b.run_batch(q,run,rows.append));self.assertEqual([r['status'] for r in rows[:-1]],['completed','failed','completed']);self.assertEqual(rows[-1]['completedProjects'],2);self.assertEqual(rows[-1]['failedProjects'],1)
        for bad in [dict(q,projects=[q['projects'][0]]*2),dict(q,projects=[]),dict(q,projects=[{'id':str(i),'project':dict(p,jobs=[{}]*8)} for i in range(5)]),dict(q,projects=[{'id':'a/b','project':p}])]:
            with self.assertRaises(ValueError):b.run_batch(bad,run,rows.append)
        self.assertEqual(len(calls),3)
if __name__=='__main__':unittest.main()
