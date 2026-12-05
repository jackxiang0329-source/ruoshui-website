import importlib.util,pathlib,tempfile,unittest,json
from unittest.mock import patch
P=pathlib.Path(__file__).with_name('rhmath-hpc.py'); s=importlib.util.spec_from_file_location('hpc',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class BundleTests(unittest.TestCase):
    def test_bundle(self):
        j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'test','parameters':{'a':1}}
        batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':'A','project':{'schema':'rhmath-scientific-project/1','jobs':[j]}}]}
        env={'sourceSha256':{'file.py':'0'*64},'packages':{'numpy':'1','scipy':'2'}}
        fixture=([{'job':j}],lambda p:None,env)
        with tempfile.TemporaryDirectory() as d,patch.object(m,'context',return_value=fixture):
            out=pathlib.Path(d)/'bundle'
            result=m.prepare(batch,out,75,4096);self.assertEqual(result['plannedJobs'],1)
            self.assertIn('#SBATCH --time=01:15:00',(out/'submit.slurm').read_text())
            report,data=m.check(out);self.assertEqual(json.loads(data),batch);self.assertEqual(report['missingEngines'],[])
            with self.assertRaises(FileExistsError):m.prepare(batch,out,75,4096)
            with patch.object(m,'context',return_value=([{'job':j}],lambda p:None,{**env,'packages':{'numpy':'1','scipy':'3'}})):
                self.assertEqual(m.check(out)[0]['changedPackages'],['scipy'])
                with self.assertRaises(ValueError):m.run(out,True)
            with patch.object(m,'context',return_value=([{'job':j}],lambda p:None,{**env,'sourceSha256':{'file.py':'1'*64}})):
                with self.assertRaises(ValueError):m.check(out)
            (out/'batch.json').write_text('{}')
            with self.assertRaises(ValueError):m.check(out)
    def test_parallel_resources(self):
        j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'test','parameters':{'a':1}}
        batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':'A','project':{'schema':'rhmath-scientific-project/1','jobs':[j]}}]}
        env={'sourceSha256':{'file.py':'0'*64},'packages':{'numpy':'1','scipy':'2'}}
        with tempfile.TemporaryDirectory() as d,patch.object(m,'context',return_value=([{'job':j}],lambda p:None,env)):
            out=pathlib.Path(d)/'bundle'
            with self.assertRaises(ValueError):m.prepare(batch,out,60,512,workers=4)
            self.assertFalse(out.exists())
            m.prepare(batch,out,60,4096,workers=4)
            self.assertIn('#SBATCH --cpus-per-task=4',(out/'submit.slurm').read_text())
            self.assertEqual(m.check(out)[0]['resources']['cpus'],4)
            with patch.dict(m.os.environ,{'SLURM_CPUS_PER_TASK':'2'}):
                with self.assertRaises(ValueError):m.run(out)
            self.assertFalse((out/'results.jsonl').exists())
            with patch.dict(m.os.environ,{'SLURM_CPUS_PER_TASK':'4'}),patch.object(m.subprocess,'run') as call:
                call.return_value.returncode=0
                self.assertEqual(m.run(out),0)
                self.assertEqual(call.call_args.args[0][-3:],['--batch','--workers','4'])
            with self.assertRaises(FileExistsError):m.run(out)
    def test_cpu_only_bundle(self):
        j={'schema':'rhmath-external-job/1','engine':'torch','operation':'test','parameters':{'device':'cuda'}}
        p={'schema':'rhmath-scientific-project/1','jobs':[j]}
        batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':'A','project':p}]}
        with self.assertRaisesRegex(ValueError,'CPU-only'):
            m.validate(batch,[{'job':j}],lambda p:None)
        j['parameters']['device']='cpu'
        self.assertEqual(m.validate(batch,[{'job':j}],lambda p:None),(['numpy','torch'],1))
    def test_gpu_bundle(self):
        j={'schema':'rhmath-external-job/1','engine':'torch','operation':'test','parameters':{'device':'cuda'}}
        p={'schema':'rhmath-scientific-project/1','jobs':[j]}
        batch={'schema':'rhmath-scientific-batch/1','projects':[{'id':'A','project':p}]}
        env={'sourceSha256':{'file.py':'0'*64},'packages':{'numpy':'1','torch':'2'}}
        with tempfile.TemporaryDirectory() as d,patch.object(m,'context',return_value=([{'job':j}],lambda p:None,env)):
            out=pathlib.Path(d)/'bundle'
            with self.assertRaises(ValueError):m.prepare(batch,out,60,4096,workers=2,gpus=1)
            with self.assertRaisesRegex(ValueError,'CPU-only'):m.prepare(batch,out,60,4096)
            self.assertFalse(out.exists())
            m.prepare(batch,out,60,4096,gpus=1)
            self.assertIn('#SBATCH --gres=gpu:1',(out/'submit.slurm').read_text())
            self.assertEqual(m.check(out)[0]['resources']['gpus'],1)
            with patch.dict(m.os.environ,{'SLURM_CPUS_PER_TASK':'1'}),patch.object(m.subprocess,'run') as call:
                call.return_value.returncode=1
                with self.assertRaisesRegex(ValueError,'GPU is not visible'):m.run(out)
                self.assertFalse((out/'results.jsonl').exists())
                call.return_value.returncode=0
                self.assertEqual(m.run(out),0)
                self.assertIn('torch.cuda.is_available()',call.call_args_list[-2].args[0][-1])
                self.assertEqual(call.call_args.args[0][-3:],['--batch','--workers','1'])
        j['parameters']['device']='cpu'
        with self.assertRaisesRegex(ValueError,'at least one'):m.validate(batch,[{'job':j}],lambda p:None,1)
    def test_rejections(self):
        j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'test','parameters':{'a':1}}
        p={'schema':'rhmath-scientific-project/1','jobs':[j]}
        for entries in [[],[{'id':'a/b','project':p}],[{'id':'x','project':p}]*2,[{'id':'x','project':dict(p,jobs=[dict(j,operation='exec')])}]]:
            with self.assertRaises(ValueError):m.validate({'schema':'rhmath-scientific-batch/1','projects':entries},[{'job':j}],lambda p:None)
if __name__=='__main__':unittest.main()
