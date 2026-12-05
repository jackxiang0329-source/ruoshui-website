import importlib.util,json,pathlib,unittest
import numpy as np
P=pathlib.Path(__file__).with_name('rhmath-specialist.py');s=importlib.util.spec_from_file_location('specialist',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CIF="""data_test
_cell_length_a 5
_cell_length_b 5
_cell_length_c 5
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
_space_group_name_H-M_alt 'P 1'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
C1 C 0 0 0 1
O1 O 0.5 0.5 0.5 1
"""
CASES={
 'gemmi_reflections':{'cell':[5,5,5,90,90,90],'spaceGroup':'I m -3 m','hkl':[[1,0,0],[1,1,0]]},
 'gemmi_cif_structure':{'cif':CIF},
 'xarray_area_series':{'values':[[[1,1],[3,3]],[[2,2],[4,-999]]],'latitudes':[0,60],'longitudes':[0,10],'missing':-999},
 'xarray_month_anomaly':{'values':[[1,2],[3,4],[5,6],[7,8]],'months':[1,2,1,2]},
 'shapely_polygon_overlay':{'polygonA':[[0,0],[2,0],[2,2],[0,2]],'polygonB':[[1,1],[3,1],[3,3],[1,3]]},
 'rasterio_polygon_mask':{'polygon':[[0,0],[1,0],[1,2],[0,2]],'bounds':[0,0,2,2],'rows':2,'columns':2},
 'mne_evoked_average':{'epochs':[[[1,3,5]],[[2,4,8]]],'sampleRate':2,'startTime':-.5,'baseline':[-.5,0]},
}
class Tests(unittest.TestCase):
 def test_reference(self):
  r={op:m.run(op,p) for op,p in CASES.items()};json.dumps(r,allow_nan=False)
  self.assertAlmostEqual(r['gemmi_reflections']['volume'],125);self.assertTrue(r['gemmi_reflections']['reflections'][0]['systematicallyAbsent']);self.assertFalse(r['gemmi_reflections']['reflections'][1]['systematicallyAbsent']);self.assertAlmostEqual(r['gemmi_reflections']['reflections'][1]['dSpacing'],5/np.sqrt(2))
  self.assertEqual([x['element'] for x in r['gemmi_cif_structure']['sites']],['C','O']);self.assertAlmostEqual(r['gemmi_cif_structure']['volume'],125)
  self.assertTrue(np.allclose(r['xarray_area_series']['weightedMean'],[5/3,6/2.5]));self.assertEqual(r['xarray_area_series']['validCells'],[4,3])
  self.assertTrue(np.allclose(r['xarray_month_anomaly']['climatology'],[[3,4],[5,6]]));self.assertTrue(np.allclose(r['xarray_month_anomaly']['anomaly'],[[-2,-2],[-2,-2],[2,2],[2,2]]))
  self.assertAlmostEqual(r['shapely_polygon_overlay']['jaccard'],1/7);self.assertEqual(r['shapely_polygon_overlay']['distance'],0)
  self.assertEqual(r['rasterio_polygon_mask']['mask'],[[1,0],[1,0]]);self.assertEqual(r['rasterio_polygon_mask']['selectedCells'],2)
  self.assertTrue(np.allclose(r['mne_evoked_average']['mean'],[[-1,1,4]]));self.assertTrue(np.allclose(r['mne_evoked_average']['sem'],[[0,0,1]]))
 def test_invalid(self):
  bad=[('gemmi_reflections','hkl',[[0,0,0]]),('gemmi_cif_structure','cif','data_empty'),('xarray_area_series','latitudes',[60,0]),('xarray_month_anomaly','months',[1,2,3,13]),('shapely_polygon_overlay','polygonA',[[0,0],[1,1],[0,1],[1,0]]),('rasterio_polygon_mask','rows',257),('mne_evoked_average','baseline',[-2,0])]
  for op,key,value in bad:
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**CASES[op],key:value})
  for op,p in CASES.items():
   with self.subTest(op=op),self.assertRaises(ValueError):m.run(op,{**p,'extra':0})
if __name__=='__main__':unittest.main()
