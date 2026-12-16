"""Pure ZIP validation tests; these do not invoke the native compiler."""
import io
import os
import subprocess
from unittest.mock import patch
import pathlib
import stat
import tempfile
import unittest
import zipfile
from native_job import publication_resource_lookup, resource_catalog, package_file_audit, metapost_preloads, unpack_project, safe_path, read_regular, job_environment, project_fingerprint, graphics_plan, validate_graphic, tds_file, configure_project_texmf, read_build_spec, index_options, auxiliary_record, glossary_preflight, glossary_inputs, glossary_outputs, classic_pipeline_options, classic_pipeline_verified, minted_reserved, minted_options, minted_verified, configure_engine_read_policy, dependency_record, missing_file_names, package_inventory, installed_tlpdb, verify_environment_lock, needs_final_review

def bundle(entries):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, content in entries:
            z.writestr(name, content)
    return out.getvalue()

class JobTests(unittest.TestCase):
    def unpack(self, entries, main="main.tex"):
        with tempfile.TemporaryDirectory() as directory:
            return unpack_project(bundle(entries), pathlib.Path(directory), main).read_bytes()

    def test_valid(self):
        self.assertEqual(self.unpack([("book/main.tex", b"test"), ("book/章节.tex", b"x")], "book/main.tex"), b"test")

    def test_paths(self):
        for name in ("../main.tex", "/main.tex", "a/../b", "a\\b", "a//b", "a\x00b", "C:/a", "a/.", "a/ "):
            with self.subTest(name=name), self.assertRaises(ValueError):
                safe_path(name)

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            self.unpack([("main.tex", b"a"), ("main.tex", b"b")])

    def test_portable_directory_namespace(self):
        for entries in (
            [("Main.tex", b"x")],
            [("chapters/a.tex", b"x"), ("Chapters/b.tex", b"y")],
            [("chapter", b"x"), ("Chapter/part.tex", b"y")],
            [("chapter/part.tex", b"x"), ("CHAPTER", b"y")],
            [("chapters/", b""), ("CHAPTERS/", b"")],
            [("chapters/", b""), ("chapters/", b"")],
        ):
            with self.subTest(entries=entries), self.assertRaises(ValueError):
                self.unpack([("main.tex", b"a"), *entries])
        for entries in (
            [("chapters/", b""), ("chapters/a.tex", b"x")],
            [("chapters/a.tex", b"x"), ("chapters/", b"")],
            [("chapters/a.tex", b"x"), ("chapters/b.tex", b"y")],
        ):
            self.assertEqual(self.unpack([("main.tex", b"a"), *entries]), b"a")

    def test_symlink(self):
        entry = zipfile.ZipInfo("evil.tex")
        entry.create_system = 3
        entry.external_attr = (stat.S_IFLNK | 0o777) << 16
        with self.assertRaises(ValueError):
            self.unpack([("main.tex", b"a"), (entry, b"/etc/passwd")])

    def test_conflict(self):
        for entries in ([("a", b"a"), ("a/b", b"b")], [("a/b", b"b"), ("a", b"a")]):
            with self.assertRaises(ValueError):
                self.unpack([("main.tex", b"a"), *entries])

    def test_stale_outputs(self):
        for name in ("main.pdf", "main.aux", "main.log", "main.fdb_latexmk", "main.synctex.gz", "main.run.xml", "main.SYNCTEX.GZ"):
            with self.assertRaises(ValueError):
                self.unpack([("main.tex", b"a"), (name, b"old")])

    def test_fresh_publication_state(self):
        for ext in ("lof", "lot", "out", "idx", "ind", "ilg", "blg",
                    "glo", "gls", "glg", "acn", "acr", "alg"):
            for name in ("main." + ext, "chapters/part." + ext.upper()):
                with self.subTest(name=name), self.assertRaises(ValueError):
                    self.unpack([("main.tex", b"source"), (name, b"old")])
        with self.assertRaises(ValueError):
            self.unpack([("main.tex", b"source"), ("MAIN.PDF", b"old")])
        self.assertEqual(self.unpack([("main.tex", b"source"),
                                      ("main.bbl", b"authored bibliography"),
                                      ("custom.ist", b"style"),
                                      ("custom.xdy", b"style"),
                                      ("figures/example.pdf", b"figure")]), b"source")

    def test_final_review(self):
        for log in (None, b"", b"Reference `sec:one' on page 2 undefined",
                    b"Package natbib Warning: Citation foo undefined",
                    b"Package biblatex Warning: Please (re)run Biber",
                    b"Please rerun LaTeX.",
                    b"Rerun to get outlines right",
                    b"Package rerunfilecheck Warning: File main.out has changed.",
                    b"Package biblatex Warning: Empty bibliography",
                    b"Missing character: There is no x"):
            with self.subTest(log=log):
                self.assertTrue(needs_final_review(log))
        for log in (b"Output written on main.pdf", b"Overfull \\hbox (2.0pt too wide)",
                    b"Underfull \\vbox (badness 1000)"):
            with self.subTest(log=log):
                self.assertFalse(needs_final_review(log))

    def test_final_review_evidence(self):
        from native_job import final_review_evidence
        evidence = final_review_evidence(b"Reference sec:one undefined\n"
            b"LaTeX Font Warning: Font shape test undefined\n"
            b"Missing character: There is no x\n"
            b"Package fontspec Error: missing\nOverfull hbox")
        self.assertTrue(evidence["logPresent"])
        self.assertEqual(len(evidence["finalWarnings"]), 2)
        self.assertEqual(len(evidence["fontSubstitutions"]), 1)
        self.assertEqual(len(evidence["missingGlyphs"]), 1)
        self.assertEqual(len(evidence["fontErrors"]), 1)
        self.assertNotIn("Overfull", str(evidence))

    def test_final_review_evidence_missing_and_bounded(self):
        from native_job import final_review_evidence
        for log in (None, b""):
            evidence = final_review_evidence(log)
            self.assertFalse(evidence["logPresent"])
            self.assertTrue(all(not v for k, v in evidence.items() if k != "logPresent"))
        evidence = final_review_evidence((b"Missing character: " + b"x" * 1000 + b"\n") * 30)
        self.assertEqual(len(evidence["missingGlyphs"]), 8)
        self.assertTrue(all(len(v) <= 240 for v in evidence["missingGlyphs"]))
        self.assertEqual(len(evidence["finalWarnings"]), 8)

    def test_final_review_evidence_invalid_utf8(self):
        from native_job import final_review_evidence
        evidence = final_review_evidence(b"Missing character: \xff")
        self.assertTrue(evidence["logPresent"])
        self.assertEqual(len(evidence["missingGlyphs"]), 1)
        self.assertIn("\ufffd", evidence["missingGlyphs"][0])

    def test_missing(self):
        with self.assertRaises(ValueError):
            self.unpack([("other.tex", b"x")])

    def test_private_job_environment(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as c:
            with patch.dict(os.environ, {"PAR_GLOBAL_TEMP": "/bad", "HOME": "/bad"}):
                env = job_environment(pathlib.Path(d), pathlib.Path(c))
            self.assertEqual(env["PAR_GLOBAL_TMPDIR"], c)
            self.assertNotIn("PAR_GLOBAL_TEMP", env)
            self.assertEqual(env["HOME"], str(pathlib.Path(d) / "home"))
            self.assertEqual(env["openout_any"], "p")
            self.assertEqual((pathlib.Path(d) / "home").stat().st_mode & 0o777, 0o700)

    def test_project_fingerprint(self):
        import hashlib
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "main.tex").write_bytes(b"abc")
            expected = hashlib.sha256(b"RHMath-native-project-v1\n6d61696e2e746578:3:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\n").hexdigest()
            self.assertEqual(project_fingerprint(root), expected)
            (root / "章节.tex").write_bytes(b"x")
            before = project_fingerprint(root)
            (root / "章节.tex").write_bytes(b"y")
            self.assertNotEqual(project_fingerprint(root), before)
            (root / "章节.tex").rename(root / "chapter.tex")
            self.assertNotEqual(project_fingerprint(root), before)

    def test_graphics_plan(self):
        import json
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "main.tex"
            main.write_bytes(b"")
            (root / "curve.mp").write_bytes(b"")
            (root / "diagram.asy").write_bytes(b"")
            manifest = root / "rhmath-native-build.json"
            self.assertEqual(graphics_plan(root, main), [])
            def plan(rows):
                manifest.write_text(json.dumps({"schema": 1, "graphics": rows}), encoding="utf-8")
                return graphics_plan(root, main)
            steps = plan([{"tool": "metapost", "source": "curve.mp"},
                          {"tool": "asymptote", "source": "diagram.asy"}])
            self.assertEqual([x[2] for x in steps], ["curve-1.mps", "diagram.pdf"])
            self.assertIn("--restricted", steps[0][1])
            self.assertIn("-safe", steps[1][1])
            for row in ({"tool": "sh", "source": "curve.mp"},
                        {"tool": "metapost", "source": "../curve.mp"},
                        {"tool": "metapost", "source": "curve.mp", "args": ["--unsafe"]},
                        {"tool": "asymptote", "source": "curve.mp"}):
                with self.assertRaises(ValueError):
                    plan([row])
            with self.assertRaises(ValueError):
                plan([{"tool": "metapost", "source": "curve.mp"}] * 2)
            (root / "diagram.pdf").write_bytes(b"%PDF-1.5")
            with self.assertRaises(ValueError):
                plan([{"tool": "asymptote", "source": "diagram.asy"}])
            validate_graphic(root / "diagram.pdf", "asymptote")
            with self.assertRaises(ValueError):
                validate_graphic(root / "curve.mp", "metapost")

    def test_metapost_preloads(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            dist = root / "dist"
            base = dist / "metapost" / "base"
            base.mkdir(parents=True)
            work = root / "book"
            work.mkdir()
            for name in ("mpost.mp", "plain.mp"):
                (base / name).write_bytes(name.encode("ascii"))
            with metapost_preloads(str(dist), work):
                for name in ("mpost.mp", "plain.mp"):
                    self.assertEqual((work / name).read_bytes(), name.encode("ascii"))
            self.assertEqual(list(work.iterdir()), [])
            with self.assertRaisesRegex(RuntimeError, "compile failed"):
                with metapost_preloads(str(dist), work):
                    raise RuntimeError("compile failed")
            self.assertEqual(list(work.iterdir()), [])
            for name in ("MPOST.MP", "plain.mp"):
                target = work / name
                target.mkdir()
                with self.assertRaises(ValueError):
                    with metapost_preloads(str(dist), work):
                        self.fail("collision accepted")
                self.assertTrue(target.is_dir())
                target.rmdir()
            (base / "plain.mp").unlink()
            with self.assertRaises(ValueError):
                with metapost_preloads(str(dist), work):
                    self.fail("missing preload accepted")
            self.assertEqual(list(work.iterdir()), [])
            (base / "plain.mp").symlink_to(base / "mpost.mp")
            with self.assertRaises(OSError):
                with metapost_preloads(str(dist), work):
                    self.fail("symlink accepted")
            self.assertEqual(list(work.iterdir()), [])

    def test_metapost_reserved_source(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            work = root / "book"
            work.mkdir()
            main = work / "main.tex"
            main.write_bytes(b"")
            (work / "curve.mp").write_bytes(b"")
            spec = {"graphics": [{"tool": "metapost", "source": "curve.mp"}]}
            plan = graphics_plan(root, main, spec)
            self.assertIn("--mem=mpost", plan[0][1])
            self.assertIn("--restricted", plan[0][1])
            self.assertEqual(plan[0][2], "book/curve-1.mps")
            (work / "PLAIN.MP").mkdir()
            with self.assertRaises(ValueError):
                graphics_plan(root, main, spec)

    def test_nested_graphics_plan(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            work = root / "book"
            work.mkdir()
            main = work / "main.tex"
            main.write_bytes(b"")
            (root / "diagram.svg").write_bytes(b"root")
            row = {"tool": "svg-pdf", "source": "diagram.svg"}
            spec = {"graphics": [row]}
            with self.assertRaises(ValueError):
                graphics_plan(root, main, spec)
            (work / "diagram.svg").write_bytes(b"nested")
            self.assertEqual(graphics_plan(root, main, spec),
                [("svg-pdf", ["inkscape", "--export-type=pdf",
                  "--export-filename=diagram.pdf", "diagram.svg"], "book/diagram.pdf")])
            (root / "diagram.pdf").write_bytes(b"other directory")
            self.assertEqual(graphics_plan(root, main, spec)[0][2], "book/diagram.pdf")
            (work / "DIAGRAM.PDF").mkdir()
            with self.assertRaises(ValueError):
                graphics_plan(root, main, spec)
            for bad in ("../diagram.svg", "book/diagram.svg", "main.svg"):
                with self.assertRaises(ValueError):
                    graphics_plan(root, main, {"graphics": [{"tool": "svg-pdf", "source": bad}]})

    def test_private_texmf(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            env = {"TEXMFHOME": "/private/home"}
            self.assertEqual(configure_project_texmf(root, env), 0)
            self.assertEqual(env["TEXMFHOME"], "/private/home")
            for name in ("texmf/tex/latex/rhmath/rhmathprobe.sty",
                         "texmf/bibtex/bib/rhmath/refs.bib",
                         "texmf/fonts/opentype/rhmath/probe.otf"):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"test")
                self.assertTrue(tds_file(name))
            self.assertEqual(configure_project_texmf(root, env), 3)
            self.assertEqual(env["TEXMFHOME"], str(root / "texmf"))
            for name in ("texmf/ls-R", "texmf/web2c/texmf.cnf", "texmf/scripts/run.py",
                         "texmf/tex/latex/run.sh", "texmf/fonts/opentype/a.exe"):
                with self.assertRaises(ValueError):
                    tds_file(name)
            bad = root / "texmf" / "ls-R"
            bad.write_text("stale", encoding="ascii")
            with self.assertRaises(ValueError):
                configure_project_texmf(root, env)

    def test_index_options(self):
        import json
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "main.tex"
            main.write_bytes(b"")
            manifest = root / "rhmath-native-build.json"
            self.assertEqual(index_options(root, main, read_build_spec(root)), [])
            for mode in ("xindy-english", "xindy-german-duden"):
                manifest.write_text(json.dumps({"schema": 1, "index": mode}), encoding="utf-8")
                spec = read_build_spec(root)
                self.assertEqual(graphics_plan(root, main, spec), [])
                opts = index_options(root, main, spec)
                self.assertEqual(opts[0], "-e")
                self.assertIn("texindy -L " + mode[6:] + " -C utf8", opts[1])
                stale = root / "main.ind"
                stale.write_bytes(b"old")
                with self.assertRaises(ValueError):
                    index_options(root, main, spec)
                stale.unlink()
            for spec in ({"schema": 1, "index": "xindy; sh"},
                         {"schema": 1, "index": ["xindy-english"]},
                         {"schema": 1, "command": "texindy"},
                         {"schema": 2, "index": "makeindex"}):
                manifest.write_text(json.dumps(spec), encoding="utf-8")
                with self.assertRaises(ValueError):
                    read_build_spec(root)
            manifest.write_text('{"schema":1,"index":"makeindex","index":"xindy-english"}', encoding="utf-8")
            with self.assertRaises(ValueError):
                read_build_spec(root)

    def test_engine_read_policy(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            for engine in ("pdflatex", "xelatex", "lualatex", "latex-dvips"):
                env = {"openin_any": "a", "openout_any": "a"}
                expected = "r" if engine == "lualatex" else "p"
                with patch("native_job.subprocess.run") as run:
                    def query(args, **kwargs):
                        key = args[-1].split("=")[-1]
                        return subprocess.CompletedProcess(args, 0, stdout=(kwargs["env"][key] + "\n").encode("ascii"))
                    run.side_effect = query
                    self.assertEqual(configure_engine_read_policy(engine, root, env), expected)
                    self.assertEqual(env["openin_any"], expected)
                    self.assertEqual(env["openout_any"], "p")
                    self.assertEqual(run.call_count, 2)
                with patch("native_job.subprocess.run") as run:
                    run.return_value.stdout = b"a"
                    with self.assertRaises(RuntimeError):
                        configure_engine_read_policy(engine, root, env)

    def test_nested_minted_policy(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "book" / "main.tex"
            main.parent.mkdir()
            main.write_bytes(b"")
            for engine in ("pdflatex", "xelatex", "lualatex"):
                with self.subTest(engine=engine), patch("native_job.subprocess.run") as run:
                    env = {}
                    run.return_value.stdout = b"latexminted\n"
                    self.assertEqual(minted_options(root, main, engine, True, env), ["-shell-restricted"])
                    self.assertEqual(env, {"shell_escape_commands": "latexminted"})
                    self.assertEqual(run.call_args.kwargs["cwd"], main.parent)
                    self.assertIn("--progname=" + engine, run.call_args.args[0])
            with self.assertRaises(ValueError):
                minted_options(root, main, "latex-dvips", True, {})
            with self.assertRaises(ValueError):
                minted_options(root, root.parent / "main.tex", "xelatex", True, {})
            for reserved in (root / ".latexminted_config", main.parent / "_minted", root / "old.highlight.minted"):
                reserved.mkdir()
                with self.subTest(reserved=reserved), self.assertRaises(ValueError):
                    minted_options(root, main, "xelatex", True, {})
                reserved.rmdir()
            cache = main.parent / "_minted"
            cache.mkdir()
            log = b"runsystem(latexminted config ...)...executed safely (allowed)."
            self.assertFalse(minted_verified(main, log))
            (cache / "sample.highlight.minted").write_bytes(b"highlight")
            self.assertTrue(minted_verified(main, log))
            self.assertFalse(minted_verified(root / "main.tex", log))

    def test_minted_policy(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "main.tex"
            main.write_text("source", encoding="utf-8")
            env = {}
            self.assertEqual(minted_options(root, main, "pdflatex", False, env), ["-no-shell-escape"])
            self.assertEqual(env, {})
            for name in (".latexminted_config", "texmf/.latexminted_config",
                         "_minted/x.highlight.minted", "main.data.minted"):
                self.assertTrue(minted_reserved(name))
            self.assertFalse(minted_reserved("sample.py"))
            with self.assertRaises(ValueError):
                minted_options(root, main, "latex-dvips", True, env)
            for name in (".latexminted_config", "_minted", "old.highlight.minted"):
                p = root / name
                p.touch()
                with self.assertRaises(ValueError):
                    minted_options(root, main, "pdflatex", True, env)
                p.unlink()
            with patch("native_job.subprocess.run") as run:
                run.return_value.stdout = b"latexminted\n"
                self.assertEqual(minted_options(root, main, "xelatex", True, env), ["-shell-restricted"])
                self.assertEqual(env["shell_escape_commands"], "latexminted")
                self.assertIn("--progname=xelatex", run.call_args.args[0])
                run.return_value.stdout = b"latexminted,kpsewhich\n"
                with self.assertRaises(RuntimeError):
                    minted_options(root, main, "xelatex", True, env)
            log = b"runsystem(latexminted config ...)...executed safely (allowed)."
            self.assertFalse(minted_verified(main, log))
            cache = root / "_minted"
            cache.mkdir()
            (cache / "a.highlight.minted").write_bytes(b"highlight")
            self.assertTrue(minted_verified(main, log))
            self.assertFalse(minted_verified(main, b"no minted call"))
            manifest = root / "rhmath-native-build.json"
            self.assertFalse(read_build_spec(root)["minted"])
            manifest.write_text('{"schema":1,"minted":true}', encoding="ascii")
            self.assertTrue(read_build_spec(root)["minted"])
            manifest.write_text('{"schema":1,"minted":"yes"}', encoding="ascii")
            with self.assertRaises(ValueError):
                read_build_spec(root)

    def test_svg_eps_prebuild(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "main.tex"
            main.write_text("source", encoding="utf-8")
            for source in ("diagram.svg", "curve.eps", "diagram.eps", "main.svg"):
                (root / source).write_bytes(b"source")
            rows = [{"tool": "svg-pdf", "source": "diagram.svg"},
                    {"tool": "eps-pdf", "source": "curve.eps"}]
            plan = graphics_plan(root, main, {"graphics": rows})
            self.assertEqual(plan[0], ("svg-pdf", ["inkscape", "--export-type=pdf",
                             "--export-filename=diagram.pdf", "diagram.svg"], "diagram.pdf"))
            self.assertEqual(plan[1][0], "eps-pdf")
            self.assertEqual(plan[1][2], "curve.pdf")
            self.assertIn("-dSAFER", plan[1][1])
            self.assertIn("-dEPSCrop", plan[1][1])
            for bad in (
                [{"tool": "eps-pdf", "source": "diagram.svg"}],
                [{"tool": "svg-pdf", "source": "main.svg"}],
                [{"tool": "svg-pdf", "source": "diagram.svg", "args": ["--shell"]}],
                [rows[0], {"tool": "eps-pdf", "source": "diagram.eps"}],
                [{"tool": "eps-pdf", "source": "../curve.eps"}],
            ):
                with self.assertRaises(ValueError):
                    graphics_plan(root, main, {"graphics": bad})
            generated = root / "DIAGRAM.PDF"
            generated.write_bytes(b"old")
            with self.assertRaises(ValueError):
                graphics_plan(root, main, {"graphics": rows})
            generated.unlink()
            generated = root / "diagram.pdf"
            generated.write_bytes(b"%PDF-1.7\npartial")
            with self.assertRaises(ValueError):
                validate_graphic(generated, "svg-pdf")
            generated.write_bytes(b"%PDF-1.7\n%%EOF\n")
            validate_graphic(generated, "svg-pdf")
            validate_graphic(generated, "eps-pdf")

    def test_classic_pipeline_policy(self):
        with tempfile.TemporaryDirectory() as d:
            entry = pathlib.Path(d) / "main.tex"
            entry.write_bytes(b"source")
            self.assertEqual(classic_pipeline_options(entry, "xelatex"), [])
            self.assertIn("-dSAFER", classic_pipeline_options(entry, "latex-dvips")[1])
            for suffix in (".dvi", ".PS"):
                stale = entry.with_suffix(suffix)
                stale.write_bytes(b"old")
                with self.assertRaises(ValueError):
                    classic_pipeline_options(entry, "latex-dvips")
                stale.unlink()
            build = b"Running 'dvips main.dvi'\nRunning 'ps2pdf -dSAFER main.ps main.pdf'\n"
            self.assertFalse(classic_pipeline_verified(entry, build))
            entry.with_suffix(".dvi").write_bytes(b"\xf7\x02")
            entry.with_suffix(".ps").write_bytes(b"%!PS-Adobe")
            self.assertTrue(classic_pipeline_verified(entry, build))
            self.assertFalse(classic_pipeline_verified(entry, b"no tool run"))
            entry.with_suffix(".dvi").write_bytes(b"invalid")
            self.assertFalse(classic_pipeline_verified(entry, build))

    def test_glossary_policy(self):
        import json
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "main.tex"
            main.write_bytes(b"")
            manifest = root / "rhmath-native-build.json"
            self.assertFalse(read_build_spec(root)["glossaries"])
            manifest.write_text(json.dumps({"schema": 1, "glossaries": True}), encoding="utf-8")
            self.assertTrue(read_build_spec(root)["glossaries"])
            glossary_preflight(root, main, True)
            self.assertEqual(glossary_inputs(main), {})
            main.with_suffix(".glo").write_bytes(b"entry")
            inputs = glossary_inputs(main)
            self.assertIn(".gls", inputs)
            self.assertFalse(glossary_outputs(main, inputs))
            main.with_suffix(".gls").write_bytes(b"\\glossentry{probe}{1}")
            self.assertTrue(glossary_outputs(main, inputs))
            with self.assertRaises(ValueError):
                glossary_preflight(root, main, True)
            manifest.write_text('{"schema":1,"glossaries":"yes"}', encoding="utf-8")
            with self.assertRaises(ValueError):
                read_build_spec(root)

    def test_nested_glossary_policy(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            main = root / "book" / "main.tex"
            main.parent.mkdir()
            main.write_bytes(b"")
            glossary_preflight(root, main, True)
            self.assertEqual(glossary_inputs(main), {})
            for path in (root / "old.ist", main.with_suffix(".glo"),
                         main.parent / "other.acr"):
                path.write_bytes(b"stale")
                with self.subTest(path=path), self.assertRaises(ValueError):
                    glossary_preflight(root, main, True)
                path.unlink()
            with self.assertRaisesRegex(ValueError, "inside project"):
                glossary_preflight(root, root.parent / "main.tex", True)
            main.with_suffix(".glo").write_bytes(b"entry")
            main.with_suffix(".acn").write_bytes(b"acronym")
            inputs = glossary_inputs(main)
            self.assertEqual(set(inputs), {".gls", ".acr"})
            main.with_suffix(".gls").write_bytes(b"\\glossentry{probe}{1}")
            self.assertFalse(glossary_outputs(main, inputs))
            main.with_suffix(".acr").write_bytes(b"\\glossentry{rh}{1}")
            self.assertTrue(glossary_outputs(main, inputs))

    def test_selected_package_file_audit(self):
        def db(runfiles, other=""):
            return ("name scheme-full\ncategory Scheme\nrevision 1\n\n"
                    "name probe\ncategory Package\nrevision 42\nrunfiles size=1\n"
                    + "".join(" " + p + "\n" for p in runfiles)
                    + "\n" + other).encode("utf-8")
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            dist = root / "texmf-dist"
            dist.mkdir()
            (dist / "present.sty").write_bytes(b"package")
            (dist / "directory.sty").mkdir()
            (root / "external.sty").write_bytes(b"outside")
            (dist / "external.sty").symlink_to(root / "external.sty")
            (dist / "inside.sty").symlink_to(dist / "present.sty")
            files = ["texmf-dist/" + p for p in ("present.sty", "inside.sty",
                      "directory.sty", "external.sty", "missing.sty")]
            report = package_file_audit(db(files), str(dist), ["probe"])
            row = report["packages"][0]
            self.assertEqual(row["revision"], 42)
            self.assertEqual(row["present"], 2)
            self.assertEqual(row["distributionRunfiles"], 5)
            self.assertEqual(row["problems"], {"missing": 1, "outside": 1,
                                               "nonregular": 1, "unreadable": 0})
            self.assertEqual(row["status"], "issues")
            self.assertEqual(row["omitted"], 0)
            row = package_file_audit(db(["bin/x"]), str(dist), ["probe"])["packages"][0]
            self.assertEqual((row["status"], row["otherRunfiles"]), ("not-covered", 1))
            row = package_file_audit(db(files[:2]), str(dist), ["probe"])["packages"][0]
            self.assertEqual(row["status"], "present")
            for paths in (["texmf-dist/../secret"], ["texmf-dist/present.sty"] * 2):
                with self.assertRaises(ValueError):
                    package_file_audit(db(paths), str(dist), ["probe"])
            for selection in ([], ["probe", "probe"], ["scheme-full"], ["unknown"]):
                with self.assertRaises(ValueError):
                    package_file_audit(db(files), str(dist), selection)
            row = package_file_audit(db(["texmf-dist/missing" + str(i) + ".sty"
                                        for i in range(25)]), str(dist), ["probe"])["packages"][0]
            self.assertEqual((len(row["examples"]), row["omitted"]), (20, 5))

    def test_environment_lock(self):
        import hashlib
        db = b"name scheme-full\nrevision 80000\n"
        lock = hashlib.sha256(db).hexdigest()
        verify_environment_lock({}, None)
        verify_environment_lock({"tlpdbSha256": lock}, db)
        for raw in (None, db + b"\n"):
            with self.assertRaises(ValueError):
                verify_environment_lock({"tlpdbSha256": lock}, raw)
        invalid = b"name latex\nrevision 80000\n"
        with self.assertRaises(ValueError):
            verify_environment_lock({"tlpdbSha256": hashlib.sha256(invalid).hexdigest()}, invalid)
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            manifest = root / "rhmath-native-build.json"
            import json
            for bad in (None, 1, "", "A" * 64, "a" * 63):
                manifest.write_text(json.dumps({"schema": 1, "tlpdbSha256": bad}), encoding="ascii")
                with self.assertRaises(ValueError):
                    read_build_spec(root)
            manifest.write_text(json.dumps({"schema": 1, "tlpdbSha256": lock}), encoding="ascii")
            self.assertEqual(read_build_spec(root)["tlpdbSha256"], lock)

    def test_package_inventory(self):
        entries = [
            {"kind": "project", "path": "main.tex"},
            {"kind": "texlive", "path": "tex/latex/base/article.cls"},
            {"kind": "texlive", "path": "tex/latex/amsmath/amsmath.sty"},
            {"kind": "texlive", "path": "tex/latex/common.sty"},
            {"kind": "texlive", "path": "tex/latex/unknown.sty"},
        ]
        db = b"""name scheme-full
category Scheme
revision 80000

name latex
category Package
revision 80101
runfiles size=10
 texmf-dist/tex/latex/base/article.cls
 texmf-dist/tex/latex/common.sty

name amsmath
category Package
revision 80202
docfiles size=1
 texmf-dist/tex/latex/unknown.sty
runfiles size=20
 texmf-dist/tex/latex/amsmath/amsmath.sty
 texmf-dist/tex/latex/common.sty
"""
        inv = package_inventory(db, entries)
        self.assertEqual(inv["status"], "available")
        self.assertEqual(inv["packages"], [
            {"name": "amsmath", "revision": 80202, "files": [2]},
            {"name": "latex", "revision": 80101, "files": [1]}])
        self.assertEqual(inv["unmapped"], 1)
        self.assertEqual(inv["ambiguous"], 1)
        self.assertEqual(len(inv["tlpdbSha256"]), 64)
        self.assertNotEqual(package_inventory(db.replace(b"80202", b"80203"), entries)["tlpdbSha256"], inv["tlpdbSha256"])
        for invalid in (None, b"\xff", b"name latex\nrevision 2\n", db + b"\nname latex\nrevision 2\n"):
            unavailable = package_inventory(invalid, entries)
            self.assertEqual(unavailable["status"], "unavailable")
            self.assertEqual(unavailable["unmapped"], 4)
            self.assertIsNone(unavailable["tlpdbSha256"])

    def test_missing_package_candidates(self):
        db = b"name scheme-full\nrevision 1\n\n"
        for i in range(10, 0, -1):
            db += (f"name pkg{i:02d}\nrevision {i}\n"
                   "runfiles size=2\n texmf-dist/tex/latex/example/shared.sty\n"
                   " texmf-dist/tex/latex/example/unique.cls\n"
                   "docfiles size=1\n texmf-dist/doc/doconly.sty\n\n").encode("ascii")
        db += (b"name special\nrevision 42\nrunfiles size=1\n"
               b" texmf-dist/tex/latex/special/only.sty\n")
        inv = package_inventory(db, [], ["shared.sty", "only.sty", "doconly.sty",
                                         "chapters/unique.cls", "Shared.sty"])
        self.assertEqual(inv["status"], "available")
        rows = {row["file"]: row for row in inv["missingCandidates"]}
        self.assertEqual(set(rows), {"shared.sty", "only.sty", "doconly.sty", "Shared.sty"})
        self.assertEqual(rows["only.sty"]["packages"], [{"name": "special", "revision": 42}])
        self.assertEqual(rows["doconly.sty"]["packages"], [])
        self.assertEqual(rows["Shared.sty"]["packages"], [])
        self.assertEqual(rows["shared.sty"]["packages"],
                         [{"name": f"pkg{i:02d}", "revision": i} for i in range(1, 9)])
        self.assertTrue(rows["shared.sty"]["truncated"])
        self.assertFalse(rows["only.sty"]["truncated"])
        self.assertNotIn("missingCandidates", package_inventory(None, [], ["only.sty"]))
        self.assertNotIn("missingCandidates", package_inventory(db, [], ["chapters/unique.cls"]))
        self.assertNotIn("missingCandidates", package_inventory(db, []))

    def test_dependency_record(self):
        project = pathlib.Path("/work/example/project")
        texdist = "/usr/local/texlive/2026/texmf-dist"
        raw = (f"PWD {project}\nINPUT main.tex\nINPUT ./main.tex\n"
               f"INPUT {project}/chapters/a.tex\nINPUT main.aux\n"
               f"INPUT {texdist}/tex/latex/base/article.cls\n"
               f"INPUT /etc/passwd\nINPUT ../outside.txt\nINPUT {project}/bad:name\n"
               "PWD /outside\nINPUT secret.txt\nOUTPUT main.pdf\n").encode("utf-8")
        result = dependency_record(raw, project, project, texdist, {"main.tex", "chapters/a.tex"})
        self.assertEqual(result["recorder"], "present")
        self.assertEqual(result["externalInputs"], 2)
        self.assertEqual(result["omitted"], 2)
        self.assertEqual(result["entries"], [
            {"kind": "generated", "path": "main.aux"},
            {"kind": "project", "path": "chapters/a.tex"},
            {"kind": "project", "path": "main.tex"},
            {"kind": "texlive", "path": "tex/latex/base/article.cls"}])
        self.assertEqual(dependency_record(b"\xff", project, project, texdist, set())["recorder"], "unavailable")
        raw = "\n".join(f"INPUT file{i}.tex" for i in range(1030)).encode("ascii")
        bounded = dependency_record(raw, project, project, texdist, set())
        self.assertEqual(len(bounded["entries"]), 1024)
        self.assertEqual(bounded["omitted"], 6)
        self.assertEqual(missing_file_names(b"File \x60foo.sty' not found.\nFile \x60foo.sty' not found.\nFile \x60/etc/a' not found."),
                         ["foo.sty"])

    def test_package_catalog(self):
        import hashlib
        from native_job import package_catalog
        raw = (b"name scheme-full\ncategory Scheme\nrevision 1\n\n"
               b"name amsmath\ncategory Package\nrevision 76543\n"
               b"runfiles size=1\n texmf-dist/tex/latex/amsmath/amsmath.sty\n\n"
               b"name collection-latex\ncategory Collection\nrevision 2\n")
        r = package_catalog(raw)
        self.assertEqual(r["tlpdbSha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(r["packages"], [
            {"name": "amsmath", "revision": 76543, "category": "Package"},
            {"name": "collection-latex", "revision": 2, "category": "Collection"},
            {"name": "scheme-full", "revision": 1, "category": "Scheme"}])
        for bad in (b"", b"name amsmath\ncategory Package\nrevision 1\n",
                    raw + b"\nname amsmath\ncategory Package\nrevision 3\n",
                    raw + b"\nname bad\nrevision 2\n",
                    raw + b"\nname bad\ncategory Package\nrevision -1\n"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                package_catalog(bad)

    def test_unversioned_installation_metadata_catalog(self):
        import hashlib
        from native_job import package_catalog, package_file_audit
        # Mirrors upstream TLPDB::_set_value_pkg, which sets name/category
        # and depend lines but does not set the revision.
        metadata = (b"name 00texlive.installation\ncategory TLCore\n"
                    b"depend opt_install_docfiles:0\n\n")
        packages = (b"name scheme-full\ncategory Scheme\nrevision 1\n\n"
                    b"name amsmath\ncategory Package\nrevision 42\n"
                    b"runfiles size=1\n texmf-dist/amsmath.sty\n")
        config = (b"name 00texlive.config\ncategory TLCore\n"
                  b"depend minrelease/2026\ndepend release/2026\n\n")
        raw = config + metadata + packages
        report = package_catalog(raw)
        self.assertEqual(report["tlpdbSha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual([r["name"] for r in report["packages"]], ["amsmath", "scheme-full"])
        with tempfile.TemporaryDirectory() as tmp:
            dist = pathlib.Path(tmp) / "texmf-dist"
            dist.mkdir()
            (dist / "amsmath.sty").write_bytes(b"fixture")
            audit = package_file_audit(raw, dist, ["amsmath"])
            self.assertEqual(audit["tlpdbSha256"], report["tlpdbSha256"])
            self.assertEqual(audit["packages"][0]["status"], "present")
            for name in ("00texlive.config", "00texlive.installation"):
                with self.assertRaises(ValueError):
                    package_file_audit(raw, dist, [name])
        self.assertNotEqual(package_catalog(raw.replace(b":0", b":1"))["tlpdbSha256"],
                            report["tlpdbSha256"])
        for malformed in (
            metadata + raw,
            config + raw,
            config.replace(b"TLCore", b"Package") + packages,
            config.replace(b"\n\n", b"\nrunfiles size=1\n texmf-dist/a.sty\n\n") + packages,
            config.replace(b"00texlive.config", b"00texlive.unknown") + packages,
            metadata.replace(b"TLCore", b"Package") + packages,
            metadata.replace(b"00texlive.installation", b"other") + packages,
            metadata.replace(b"\n\n", b"\nrunfiles size=1\n texmf-dist/a.sty\n\n") + packages,
            metadata.replace(b"\n\n", b"\nrevision invalid\n\n") + packages,
            raw + b"\nname amsmath\ncategory Package\nrevision 42\n",
            raw + b"\nname bad\ncategory Package\n",
        ):
            with self.subTest(malformed=malformed), self.assertRaises(ValueError):
                package_catalog(malformed)

    def test_font_catalog(self):
        from native_job import font_catalog
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            fonts = root / "fonts" / "opentype" / "public" / "probe"
            fonts.mkdir(parents=True)
            (fonts / "Probe.otf").write_bytes(b"fixture only")
            (fonts / "readme.txt").write_bytes(b"not a font")
            (fonts / "alias.otf").symlink_to(fonts / "Probe.otf")
            (fonts / "broken.otf").symlink_to(fonts / "absent.otf")
            raw = ("/private/system/Probe.ttf\t0\tProbe Family\tRegular\n"
                   "/private/system/Probe.ttf\t1\tProbe Family\tBold\n"
                   "/private/system/Probe.ttf\t0\tProbe Family\tRegular\n"
                   "/private/system/中文.otf\t0\t中文字体\tRegular\n"
                   "/private/system/Bad.otf\tbad\tBad\tRegular\n"
                   "invalid\n").encode("utf-8")
            report = font_catalog(str(root), raw)
            self.assertEqual(report["texliveFiles"], ["fonts/opentype/public/probe/Probe.otf",
                                                      "fonts/opentype/public/probe/alias.otf"])
            self.assertEqual(report["texliveOmitted"], 0)
            self.assertEqual(report["fontconfigOmitted"], 2)
            self.assertEqual(len(report["fontconfigFaces"]), 3)
            self.assertEqual({row["index"] for row in report["fontconfigFaces"]}, {0, 1})
            self.assertNotIn("/private/", str(report))
            self.assertIn("中文字体", str(report))
            with self.assertRaises(ValueError):
                font_catalog(str(root / "absent"), raw)
            with self.assertRaises(UnicodeDecodeError):
                font_catalog(str(root), b"\xff")

    def test_font_probes(self):
        from unittest.mock import patch
        from native_job import probe_font_files
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            dist = root / "dist"
            dist.mkdir()
            inside = dist / "inside.otf"
            inside.write_bytes(b"probe")
            outside = root / "outside.otf"
            outside.write_bytes(b"probe")
            replies = [subprocess.CompletedProcess([], 0, str(inside).encode(), b""),
                       subprocess.CompletedProcess([], 0, str(outside).encode(), b""),
                       subprocess.CompletedProcess([], 1, b"", b""),
                       subprocess.TimeoutExpired("kpsewhich", 5)]
            with patch("native_job.FONT_PROBES", ("one.otf", "two.otf", "three.otf", "four.otf")), \
                 patch("native_job.subprocess.run", side_effect=replies):
                rows = probe_font_files(root, {}, str(dist))
            self.assertEqual([r["status"] for r in rows],
                             ["texlive", "other-tree", "missing", "unavailable"])
            self.assertNotIn(str(root), str(rows))

    def test_font_diagnostics(self):
        from native_job import font_diagnostics
        log = ('Missing character: There is no 数 (U+6570) in font Latin Modern Roman!\n'
               'Missing character: There is no x in font Probe!\n'
               'Missing character: There is no 数 (U+6570) in font Probe!\n'
               'Package fontspec Error: The font "RHMath Absent Font" cannot be found.\n'
               'The font "FandolSong Probe"\n(fontspec) cannot be found.\n'
               '(fontspec)                The font "RHMath Absent Font Probe" cannot be\n'
               '(fontspec)                found; this may be but usually is not a fontspec\n'
               'The font "/private/font.otf" cannot be found.\n'
               'LaTeX Font Warning: Font shape \x60TU/probe/bx/n\x27 undefined\n'
               'LaTeX Font Warning: Some font shapes were not available, defaults substituted.\n'
               'LaTeX Font Info: Checking defaults for TU/cmr/m/n\n').encode("utf-8")
        d = font_diagnostics(log)
        self.assertEqual(d["status"], "present")
        self.assertEqual(d["missingGlyphs"], 3)
        self.assertEqual(d["codepoints"], ["U+0078", "U+6570"])
        self.assertEqual(d["fontNames"], ["FandolSong Probe", "RHMath Absent Font", "RHMath Absent Font Probe"])
        self.assertGreaterEqual(d["fontErrors"], 2)
        self.assertEqual(d["substitutions"], 2)
        self.assertEqual(font_diagnostics(None)["status"], "unavailable")
        self.assertEqual(font_diagnostics(b"Normal compilation")["missingGlyphs"], 0)
        bounded = "\n".join("Missing character: There is no ? (U+%04X) in font Probe!" % n
                            for n in range(1000, 1100)).encode("ascii")
        self.assertEqual(len(font_diagnostics(bounded)["codepoints"]), 64)

    def test_missing_dependency_diagnostics(self):
        final = ("! LaTeX Error: File \x60chapters/缺失.tex' not found.\n"
                 "No file main.aux.\n"
                 "! I can't find file \x60figures/chart.pdf'.\n"
                 "File \u2018custom.sty\u2019 not found\n"
                 "File '/etc/passwd' not found\n"
                 "File '../private.tex' not found\n"
                 "File 'nested/../private.tex' not found\n"
                 "File 'C:/secret.tex' not found\n").encode("utf-8")
        build = (b"I couldn't open database file bib/refs.bib\n"
                 b"I couldn't open style file custom.bst\n"
                 b"ERROR - Cannot find 'bib/second.bib'!\n"
                 b"File 'chapters/unused.tex' not found\n"
                 b"File 'bad\xff.sty' not found\n")
        self.assertEqual(missing_file_names(final, build),
                         ["bib/refs.bib", "bib/second.bib", "chapters/unused.tex",
                          "chapters/缺失.tex", "custom.bst", "custom.sty",
                          "figures/chart.pdf"])
        self.assertEqual(missing_file_names(None, b"No file main.aux."), [])
        logs = "\n".join("File 'f%03d.sty' not found" % n
                         for n in reversed(range(100))).encode("ascii")
        self.assertEqual(missing_file_names(logs), ["f%03d.sty" % n for n in range(64)])

    def test_auxiliary_record(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "chapter").mkdir()
            (root / "main.aux").write_bytes(b"new")
            (root / "chapter" / "chapter.aux").write_bytes(b"chapter")
            (root / "original.bbl").write_bytes(b"original")
            (root / "main.tex").write_bytes(b"source")
            (root / "evil.aux").symlink_to(root / "main.tex")
            (root / "large.log").write_bytes(b"x")
            archive, info = auxiliary_record(root, {"main.tex", "original.bbl"})
            self.assertEqual(info, {"files": 2, "bytes": 10, "omitted": 1})
            with zipfile.ZipFile(io.BytesIO(archive)) as z:
                self.assertEqual(set(z.namelist()), {"main.aux", "chapter/chapter.aux"})
                self.assertEqual(z.read("main.aux"), b"new")

    def test_read_regular(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "a"
            p.write_bytes(b"123")
            self.assertEqual(read_regular(p, 3), b"123")
            with self.assertRaises(ValueError):
                read_regular(p, 2)
            s = pathlib.Path(d) / "symlink"
            s.symlink_to(p)
            with self.assertRaises(OSError):
                read_regular(s, 10)


    def test_resource_catalog(self):
        raw = b"""name scheme-full
category Scheme
revision 1

name ctex
category Package
revision 5
runfiles size=3
 texmf-dist/tex/latex/ctex/ctexbook.cls
 texmf-dist/tex/latex/ctex/missing.sty
 texmf-dist/tex/latex/ctex/outside.sty
 texmf-dist/doc/latex/ctex/guide.pdf

name another
category Package
revision 8
runfiles size=1
 texmf-dist/tex/latex/another/ctexbook.cls
"""
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            dist = root / "texmf-dist"
            ctex = dist / "tex/latex/ctex"
            ctex.mkdir(parents=True)
            (ctex / "ctexbook.cls").write_text("test")
            outside = root / "outside.sty"
            outside.write_text("outside")
            (ctex / "outside.sty").symlink_to(outside)
            another = dist / "tex/latex/another"
            another.mkdir(parents=True)
            (another / "ctexbook.cls").mkdir()
            report = resource_catalog(raw, dist)
            rows = {(x["package"], x["name"]): x for x in report["resources"]}
            self.assertEqual(len(rows), 4)
            self.assertTrue(rows["ctex", "ctexbook.cls"]["present"])
            self.assertEqual(rows["ctex", "ctexbook.cls"]["revision"], 5)
            self.assertFalse(rows["ctex", "missing.sty"]["present"])
            self.assertFalse(rows["ctex", "outside.sty"]["present"])
            self.assertFalse(rows["another", "ctexbook.cls"]["present"])
            with self.assertRaises(ValueError):
                resource_catalog(raw.replace(b"texmf-dist/tex/latex/ctex/missing.sty", b"texmf-dist/../outside.sty"), dist)
            with self.assertRaises(ValueError):
                resource_catalog(raw.replace(b"texmf-dist/tex/latex/ctex/missing.sty", b"texmf-dist/tex/latex/ctex/ctexbook.cls"), dist)


    def test_publication_resource_lookup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory) / "dist"
            root.mkdir()
            for name in ("ctexart.cls", "ctexbook.cls", "elegantnote.cls"):
                (root / name).write_text("fixture")
            outside = root.parent / "outside.sty"
            outside.write_text("fixture")
            (root / "elegantpaper.cls").mkdir()

            def record(name, package):
                return {"name": name, "path": name, "package": package, "revision": 1, "present": True}

            catalog = {"resources": [record("ctexart.cls", "ctex"),
                                     record("ctexbook.cls", "one"), record("ctexbook.cls", "two")]}

            def fake(cmd, **kwargs):
                name = cmd[-1]
                if name == "elegantbook.cls":
                    return subprocess.CompletedProcess(cmd, 0, str(outside).encode() + b"\n", b"")
                if name == "amsthm.sty":
                    raise subprocess.TimeoutExpired(cmd, 5)
                if (root / name).exists():
                    return subprocess.CompletedProcess(cmd, 0, str(root / name).encode() + b"\n", b"")
                return subprocess.CompletedProcess(cmd, 1, b"", b"")

            with patch("native_job.subprocess.run", side_effect=fake):
                report = publication_resource_lookup(catalog, root, directory, {})
            rows = {r["name"]: r for r in report["rows"]}
            expected = {"ctexart.cls": "resolved", "ctexbook.cls": "ambiguous",
                        "elegantbook.cls": "outside-distribution", "elegantnote.cls": "unregistered",
                        "elegantpaper.cls": "unreadable", "amsthm.sty": "error", "plain.bst": "not-found"}
            for name, status in expected.items():
                self.assertEqual(rows[name]["status"], status)
            self.assertEqual(len(rows), 19)
            self.assertEqual(rows["plain.bst"]["program"], "bibtex")
            self.assertEqual(rows["ctexart.cls"]["path"], "ctexart.cls")

if __name__ == "__main__":
    unittest.main()
