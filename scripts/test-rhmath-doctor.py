import importlib.util,pathlib,tempfile,unittest
from unittest.mock import patch
P=pathlib.Path(__file__).with_name('rhmath-doctor.py');s=importlib.util.spec_from_file_location('doctor',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class TestDoctor(unittest.TestCase):
    def test_inventory(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/'rhmath-external-requirements.txt').write_text('numpy==2.3.5\nscipy==1.17.0\n')
            templates=[{'job':{'engine':'numpy'}},{'job':{'engine':'numpy'}},{'job':{'engine':'scipy'}},{'job':{'engine':'torch'}}]
            def version(name):
                if name=='scipy':raise m.metadata.PackageNotFoundError(name)
                return {'numpy':'2.3.4','torch':'2.10.0+cpu'}.get(name,'1.0')
            with patch.object(m.metadata,'version',side_effect=version),patch.object(m,'probe',return_value={'imported':False}) as probe:
                r=m.inspect(root,templates);rows={x['engine']:x for x in r['engines']};self.assertEqual(rows['numpy']['state'],'version-differs');self.assertEqual(rows['torch']['state'],'installed');self.assertEqual(rows['scipy']['state'],'missing');self.assertEqual(r['unavailableOperations'],1);probe.assert_not_called()
                r=m.inspect(root,templates,True,True);self.assertEqual(r['unavailableOperations'],4);self.assertIn((('torch',True),),[(c.args,) for c in probe.call_args_list])
    def test_secondary_dependency(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/'rhmath-external-requirements.txt').write_text('rasterio==1.5.0\nshapely==2.1.2\n')
            templates=[{'job':{'engine':'rasterio','operation':'rasterio_polygon_mask'}}]
            def version(name):
                if name=='shapely':raise m.metadata.PackageNotFoundError(name)
                return '1.5.0'
            with patch.object(m.metadata,'version',side_effect=version):
                r=m.inspect(root,templates)
                self.assertEqual(r['unavailableOperations'],1)
                self.assertEqual(next(x for x in r['engines'] if x['engine']=='shapely')['state'],'missing')
    def test_numpy_shared_dependency(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/'rhmath-external-requirements.txt').write_text('numpy==2.3.5\nscipy==1.17.0\n')
            templates=[{'job':{'engine':'numpy','operation':'a'}},{'job':{'engine':'scipy','operation':'b'}}]
            def version(name):
                if name=='numpy':raise m.metadata.PackageNotFoundError(name)
                return '1.17.0'
            with patch.object(m.metadata,'version',side_effect=version):
                r=m.inspect(root,templates,disciplines={'a':'physics','b':'biology'})
            self.assertEqual(r['unavailableOperations'],2);self.assertEqual(r['byDiscipline']['biology']['unavailableOperations'],1)
            self.assertEqual(r['blockedOperations'][1]['unavailableDependencies'],['numpy'])
    def test_real_probe(self):
        self.assertTrue(m.probe('json')['imported']);self.assertFalse(m.probe('rhmath_missing_module_fixture')['imported'])
if __name__=='__main__':unittest.main()
