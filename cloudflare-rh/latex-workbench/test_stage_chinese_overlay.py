import io
import tarfile
import tempfile
import unittest
from pathlib import Path
from stage_chinese_overlay import extraction_plan, extract_selected
from build_chinese_overlay import SEEDS, PREFIX

class TargetedStageTests(unittest.TestCase):
    def test_plan(self):
        packages={n:([],[]) for n in SEEDS}
        packages["ctex"]=([],["texmf-dist/tex/ctex.cls","texmf-dist/tex/base.sty","texmf-dist/doc/manual.pdf"])
        packages["fandol"]=([],["texmf-dist/fonts/fandol.otf"])
        packages["other"]=([],["texmf-dist/fonts/latin.otf","texmf-dist/fonts/unrelated.otf"])
        self.assertEqual(extraction_plan(packages,{PREFIX+"tex/base.sty":1,PREFIX+"fonts/latin.otf":2}),
                         ["fonts/fandol.otf","fonts/latin.otf","tex/ctex.cls"])

    def test_archive_allowlist(self):
        def archive(name, kind=tarfile.REGTYPE):
            result=io.BytesIO()
            with tarfile.open(fileobj=result,mode="w") as tar:
                info=tarfile.TarInfo(name);info.type=kind
                if kind==tarfile.REGTYPE:
                    info.size=3;tar.addfile(info,io.BytesIO(b"abc"))
                else: tar.addfile(info)
            result.seek(0)
            return result
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.assertEqual(extract_selected(archive("tex/a.sty"),root,["tex/a.sty"]),3)
            self.assertEqual((root/"tex/a.sty").read_bytes(),b"abc")
            for name,kind in [("../bad",tarfile.REGTYPE),("tex/b.sty",tarfile.SYMTYPE),("other",tarfile.REGTYPE)]:
                with self.assertRaises(ValueError):
                    extract_selected(archive(name,kind),root,["tex/b.sty"])
            with self.assertRaises(ValueError):
                extract_selected(archive("tex/c.sty"),root,["tex/c.sty","tex/d.sty"])

if __name__=="__main__": unittest.main()
