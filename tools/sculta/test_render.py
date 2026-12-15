"""CLI integration against self-contained GLB fixtures, without Blender."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from test_glb_guard import tetrahedron

SCRIPT = Path(__file__).with_name('render.py')


class RenderCLITests(unittest.TestCase):
    def test_check_and_reject_existing_output(self):
        with tempfile.TemporaryDirectory() as d:
            source = Path(d)/'model.glb'
            source.write_bytes(tetrahedron())
            check = subprocess.run([sys.executable,str(SCRIPT),str(source),'--check'],capture_output=True,text=True)
            self.assertEqual(check.returncode,0,check.stderr)
            self.assertIn('"meshes": 1',check.stdout)
            output = Path(d)/'existing.png'
            output.write_bytes(b'preserve')
            result = subprocess.run([sys.executable,str(SCRIPT),str(source),str(output)],capture_output=True)
            self.assertNotEqual(result.returncode,0)
            self.assertEqual(output.read_bytes(),b'preserve')


if __name__ == '__main__':
    unittest.main()
