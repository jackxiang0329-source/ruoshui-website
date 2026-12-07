import tempfile
import unittest
from pathlib import Path
from build_chinese_overlay import parse_db, closure, relative_runfile, stage, REQUIRED, copy_regular
from texlive_server import FANDOL

class OverlayTests(unittest.TestCase):
    def test_db_and_closure(self):
        db=parse_db("name a\ndepend b\ndepend foo.ARCH\nrunfiles size=2\n texmf-dist/tex/a.sty\ndocfiles size=1\n texmf-dist/doc/a.pdf\n\nname b\nrunfiles size=1\n texmf-dist/fonts/b.otf\n")
        self.assertEqual(closure(db,("a",)),["a","b"])
        self.assertEqual(db["a"][1],["texmf-dist/tex/a.sty"])
        with self.assertRaises(ValueError): closure(db,("missing",))
        for bad in ("texmf-dist/tex/../x","texmf-dist/tex//x","texmf-dist/tex/\\x"):
            with self.assertRaises(ValueError): relative_runfile(bad)
        self.assertIsNone(relative_runfile("texmf-dist/tex/a.fmt"))
        self.assertIsNone(relative_runfile("texmf-dist/doc/a.pdf"))
        self.assertEqual(relative_runfile("texmf-dist/fonts/a.otf"),"fonts/a.otf")

    def test_empty_resource_is_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"empty.tex").touch()
            result=copy_regular(root,"empty.tex",root/"copy.tex")
            self.assertEqual(result["bytes"],0)
            self.assertEqual((root/"copy.tex").read_bytes(),b"")

    def test_real_file_selection(self):
        from build_chinese_overlay import SEEDS, PREFIX, OVERLAY_PREFIX, FONT_INDEX_REL
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"root";root.mkdir()
            out=Path(tmp)/"overlay";out.mkdir()
            names={n:("fonts/" if n.endswith(".otf") else "tex/")+n for n in REQUIRED if n!="busytex-fontindex.txt"}
            for name,rel in names.items():
                path=root/rel;path.parent.mkdir(exist_ok=True)
                path.write_bytes(b"OTTO"+bytes(8) if name.endswith(".otf") else b"fixture")
            (root/"tex/base.sty").write_bytes(b"base")
            (root/"busytex-fontindex.txt").write_text("busytex-fontindex 1\n"+"".join("\t".join([n,"0","PS","400","5","0","1","0","0","10","0","0","0","0","Family","Regular","Full"])+"\n" for n in (*FANDOL,"Absent.otf")),encoding="utf-8")
            db={n:([],[]) for n in SEEDS}
            db[SEEDS[0]]=([],["texmf-dist/"+rel for rel in names.values()]+["texmf-dist/tex/base.sty"])
            _,files=stage(root,db,{PREFIX+"tex/base.sty":4},out)
            self.assertEqual({Path(p).name for p in files},REQUIRED|{"ls-R"})
            self.assertTrue(all(p.startswith(OVERLAY_PREFIX) for p in files))
            self.assertIn("./tex/generic/rhmath:\n"+"busytex-fontindex.txt", (out/"ls-R").read_text())
            self.assertIn("./tex:\n", (out/"ls-R").read_text())
            self.assertFalse((out/"tex/base.sty").exists())
            self.assertNotIn("Absent.otf",(out/FONT_INDEX_REL).read_text())
            self.assertEqual(len(files),12)

if __name__=="__main__": unittest.main()
