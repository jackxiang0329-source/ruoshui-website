"""Native TeX Live 2026 compatibility acceptance. Original RHMath fixtures only."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile
from native_bridge import docker_args, resolve_image
from native_pdf_audit import publication_audit
from exam_publication_fixture import exam_fixture, check_exam_text

ROOT = Path(__file__).resolve().parent
MANIFEST = ROOT / "elegant-versions.json"
REFS = b"@book{knuth,author={Donald E. Knuth},title={The TeXbook},year={1984},publisher={Addison-Wesley}}\n"


def command(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()


def original_class(spec, root):
    name = spec["name"]
    if name not in ("ElegantBook", "ElegantNote", "ElegantPaper"):
        raise ValueError("Unexpected template")
    if spec["repository"] != "https://github.com/ElegantLaTeX/" + name:
        raise ValueError("Unexpected upstream repository")
    if not re.fullmatch("[a-f0-9]{40}", spec["commit"]) or spec["classFile"] != name.lower() + ".cls":
        raise ValueError("Invalid template pin")
    # Fetch only the pinned commit. Do not check out or execute upstream scripts.
    directory = root / name
    directory.mkdir()
    command(["git", "init", "--bare", "-q", str(directory)], timeout=15)
    command(["git", "-C", str(directory), "fetch", "--no-tags", "--depth=1",
             spec["repository"], spec["commit"]], timeout=120)
    commit = subprocess.check_output(["git", "-C", str(directory), "rev-parse", "FETCH_HEAD"], text=True).strip()
    if commit != spec["commit"]:
        raise RuntimeError("Upstream commit does not match")
    data = subprocess.check_output(["git", "-C", str(directory), "show", commit + ":" + spec["classFile"]], timeout=15)
    if git_blob(data) != spec["classBlob"]:
        raise RuntimeError("Upstream class bytes do not match pinned blob")
    print(name, spec["tag"], "verified original blob", git_blob(data), flush=True)
    return data


def archive(entries):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in entries.items():
            z.writestr(name, data.encode("utf-8") if isinstance(data, str) else data)
    return out.getvalue()


def elegant_fixture(spec, cls):
    name = spec["name"]
    section = r"\chapter{数学章节验收}" if name == "ElegantBook" else r"\section{数学章节验收}"
    body = r"""
\begin{theorem}[数学定理验收]
For real numbers \(a,b\), \((a-b)^2\geq 0\).
\begin{equation}\label{eq:probe}
 a^2+b^2\geq 2ab.
\end{equation}
\end{theorem}
由公式 \eqref{eq:probe} 可知不等式成立。
\begin{tikzpicture}
\draw[->] (-1,0)--(2,0);
\draw[blue,domain=0:1,samples=20] plot (\x,{\x*\x});
\end{tikzpicture}
\par RHMathElegantMarker. \cite{knuth}.
\printbibliography
\end{document}
"""
    source = (r"\documentclass[lang=cn,chinesefont=ctexfont,bibend=biber]{" + name.lower() + "}\n"
              + r"\usepackage{tikz}" + "\n"
              + r"\addbibresource{refs.bib}" + "\n"
              + r"\title{中文数学模板验收}\author{RHMath}\date{2026}" + "\n"
              + r"\begin{document}\maketitle" + "\n" + section + "\n" + body)
    return archive({"main.tex": source, spec["classFile"]: cls, "refs.bib": REFS})


GRAPHICS = r"""\documentclass{article}
\usepackage{amsmath,tikz,pgfplots}
\pgfplotsset{compat=1.18}
\begin{document}
RHMathGraphicsMarker.
\begin{tikzpicture}
\begin{axis}[xlabel={$x$},ylabel={$f(x)$},domain=-2:2]
\addplot[blue,samples=41]{x^2};
\end{axis}
\end{tikzpicture}
\cite{knuth}
\bibliographystyle{plain}
\bibliography{refs}
\end{document}
"""


CLASSIC_TEX = r"""\documentclass{article}
\usepackage{graphicx,pstricks}
\begin{document}
RHMathPSTricksMarker.
\begin{pspicture}(0,0)(3,2)
\psline[linecolor=blue](0,0)(1,1)(3,0)
\pscircle[linecolor=red](1,1){0.3}
\end{pspicture}
\includegraphics{curve.eps}
\end{document}
"""
CLASSIC_EPS = """%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 180 40
/Helvetica findfont 12 scalefont setfont
5 15 moveto (RHMathEPSMarker) show
%%EOF
"""


def prebuild_fixture(tool, main="main.tex"):
    prefix = main.rpartition("/")[0]
    prefix = prefix + "/" if prefix else ""
    if tool == "metapost":
        name, output = "curve.mp", "curve-1.mps"
        source = r"""outputtemplate := "%j-%c.mps";
beginfig(1);
draw (0,0)..(25,40)..(70,0);
endfig;
end.
"""
    elif tool == "asymptote":
        name, output = "curve.asy", "curve.pdf"
        source = "size(70); draw((0,0)..(1,1)..(2,0),blue);\n"
    elif tool == "svg-pdf":
        name, output = "diagram.svg", "diagram.pdf"
        source = ('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">'
                  '<path d="M5 50 L60 8 L110 50" fill="none" stroke="blue"/>'
                  '<text x="10" y="25" font-size="14">RHMathSVGMarker</text></svg>')
    elif tool == "eps-pdf":
        name, output = "curve.eps", "curve.pdf"
        source = CLASSIC_EPS.replace("%%EOF", "showpage\n%%EOF")
    else:
        raise ValueError(tool)
    tex = (r"\documentclass{article}\usepackage{graphicx}\begin{document}" + "\n"
           + "RHMathPrebuildMarker.\n" + r"\includegraphics{" + output + "}\n" + r"\end{document}")
    return archive({main: tex, prefix + name: source,
                    "rhmath-native-build.json": json.dumps({"schema": 1, "graphics": [{"tool": tool, "source": name}]})})



def combined_graphics_fixture():
    # Different stems avoid the explicit generated-file collision policy.
    entries = {
        "book/main.tex": r"""\documentclass{article}
\usepackage{graphicx}
\begin{document}
RHMathCombinedGraphicsMarker.
\par\includegraphics[width=.25\linewidth]{curve-1.mps}
\par\includegraphics[width=.25\linewidth]{fig.pdf}
\par\includegraphics[width=.5\linewidth]{diagram.pdf}
\par\includegraphics[width=.5\linewidth]{plot.pdf}
\end{document}
""",
        "book/curve.mp": 'outputtemplate := "%j-%c.mps";\nbeginfig(1);\ndraw (0,0)..(25,40)..(70,0);\nendfig;\nend.\n',
        "book/fig.asy": "size(70); draw((0,0)..(1,1)..(2,0),blue);\n",
        "book/diagram.svg": ('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">'
                             '<path d="M5 50 L60 8 L110 50" fill="none" stroke="blue"/>'
                             '<text x="10" y="25" font-size="14">RHMathSVGMarker</text></svg>'),
        "book/plot.eps": ("%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 200 50\n"
                          "/Helvetica findfont 12 scalefont setfont\n"
                          "10 25 moveto (RHMathEPSMarker) show\nshowpage\n%%EOF\n"),
    }
    entries["rhmath-native-build.json"] = json.dumps({"schema": 1, "graphics": [
        {"tool": "metapost", "source": "curve.mp"},
        {"tool": "asymptote", "source": "fig.asy"},
        {"tool": "svg-pdf", "source": "diagram.svg"},
        {"tool": "eps-pdf", "source": "plot.eps"}]})
    return archive(entries)


def private_texmf_fixture(image):
    # Use font bytes from the already audited image, not an external download.
    fonts = {}
    for weight, filename in (("regular", "rhmath-test.otf"),
                             ("bold", "rhmath-test-bold.otf"),
                             ("italic", "rhmath-test-italic.otf"),
                             ("bolditalic", "rhmath-test-bolditalic.otf")):
        upstream = "texgyretermes-" + weight + ".otf"
        font = subprocess.check_output(["docker", "run", "--rm", "--network", "none",
                                        "--entrypoint", "kpsewhich", image, upstream],
                                       text=True, timeout=30).strip()
        if not font.startswith("/usr/local/texlive/2026/") or not font.endswith("/" + upstream):
            raise RuntimeError("Expected installed TeX Gyre font in TeX Live 2026")
        data = subprocess.check_output(["docker", "run", "--rm", "--network", "none",
                                        "--entrypoint", "cat", image, font], timeout=30)
        if not data.startswith(b"OTTO") or len(data) > 8 * 1024 * 1024:
            raise RuntimeError("Invalid OTF fixture")
        fonts["texmf/fonts/opentype/rhmath/" + filename] = data
    if len({hashlib.sha256(data).hexdigest() for data in fonts.values()}) != 4:
        raise RuntimeError("Expected four distinct font faces")
    tex = r"""\documentclass{article}
\usepackage{fontspec}
\usepackage{rhmath-private-probe}
\setmainfont[Path=texmf/fonts/opentype/rhmath/,BoldFont=rhmath-test-bold.otf,ItalicFont=rhmath-test-italic.otf,BoldItalicFont=rhmath-test-bolditalic.otf]{rhmath-test.otf}
\begin{document}
\RHMathPrivateMarker
\textbf{\textit{RHMathPrivateBoldItalicMarker}}
\cite{knuth}
\bibliographystyle{plain}
\bibliography{rhmath-private-refs}
\end{document}
"""
    style = r"\ProvidesPackage{rhmath-private-probe}\newcommand{\RHMathPrivateMarker}{RHMathPrivatePackageFontMarker}"
    return archive({"main.tex": tex,
                    "texmf/tex/latex/rhmath/rhmath-private-probe.sty": style,
                    "texmf/bibtex/bib/rhmath/rhmath-private-refs.bib": REFS,
                    **fonts})


def xindy_fixture(mode):
    tex = r"""\documentclass{article}
\usepackage{makeidx}
\makeindex
\begin{document}
RHMathXindyMarker.
\index{ZetaRhmath}\index{AlphaRhmath}\index{BetaRhmath}
\printindex
\end{document}
"""
    return archive({"main.tex": tex, "rhmath-native-build.json":
                    json.dumps({"schema": 1, "index": mode})})


def chinese_publication_fixture():
    return archive({
        "book/main.tex": r"""\documentclass[UTF8,fontset=fandol,openany]{ctexbook}
\usepackage{amsmath,amsthm,unicode-math}
\setmathfont{Asana-Math.otf}
\usepackage[backend=biber]{biblatex}
\addbibresource{bib/refs.bib}
\usepackage{makeidx}
\makeindex
\usepackage[unicode]{hyperref}
\newtheorem{theorem}{定理}[chapter]
\title{数学出版验收}\author{RHMath}\date{2026}
\begin{document}
\frontmatter\maketitle\tableofcontents
\mainmatter
\include{chapters/one}
\include{chapters/two}
\backmatter\printbibliography\printindex
\end{document}
""",
        "book/chapters/one.tex": r"""\chapter{数学分析}\label{ch:analysis}
中文数学正文甲。RHMathChineseFirst.
\begin{theorem}\label{thm:probe}
对任意实数 $a,b$，有
\begin{equation}\label{eq:probe}
(a-b)^2\geq 0.
\end{equation}
\end{theorem}
\begin{proof}由平方的非负性即得结论。\end{proof}
\index{ZetaRhmath}\index{AlphaRhmath}
""",
        "book/chapters/two.tex": r"""\chapter{线性代数}
中文数学正文乙。RHMathChineseSecond.
由第\ref{ch:analysis}章定理\ref{thm:probe}和公式\eqref{eq:probe}可得结论。
RHMathReferenceMarker \cite{knuth}.
\index{BetaRhmath}
""",
        "book/bib/refs.bib": REFS,
    })


def lua_font_fixture():
    return archive({"main.tex": r"""\documentclass[UTF8,fontset=fandol]{ctexart}
\usepackage{amsmath,fontspec,lmodern}
\begin{document}
中文数学字体验收 RHMathLuaFontMarker
\begin{equation}\label{eq:one}\int_0^1 x^2\,dx=\frac13\end{equation}
公式\eqref{eq:one}。
\end{document}
"""})


def minted_fixture(main="main.tex"):
    prefix = main.rpartition("/")[0]
    prefix = prefix + "/" if prefix else ""
    tex = r"""\documentclass{article}
\usepackage{minted}
\begin{document}
RHMathMintedMarker.
\begin{minted}{python}
print("RHMathCodeMarker")
\end{minted}
\inputminted{python}{sample.py}
\immediate\write18{kpsewhich article.cls}
\immediate\write18{echo RHMathForbiddenMarker}
\end{document}
"""
    return archive({main: tex, prefix + "sample.py": 'print("RHMathExternalCodeMarker")\n',
                    "rhmath-native-build.json": json.dumps({"schema": 1, "minted": True})})


def glossary_fixture(main="main.tex"):
    tex = r"""\documentclass{article}
\usepackage[acronym]{glossaries}
\makeglossaries
\newglossaryentry{probe}{name={RhmathTerm},description={RhmathGlossaryDefinition}}
\newacronym{rh}{RHM}{RhmathAcronymExpansion}
\begin{document}
RhmathGlossaryMarker. \gls{probe}. \gls{rh}.
\printglossaries
\end{document}
"""
    return archive({main: tex, "rhmath-native-build.json":
                    json.dumps({"schema": 1, "glossaries": True})})


def stress_fixture():
    entries = {}
    chapters = []
    for i in range(1, 101):
        name = f"chapters/chapter{i:03d}.tex"
        chapters.append(r"\input{" + name + "}")
        lines = [r"\chapter{数学教材压力验收 " + str(i) + "}"]
        for j in range(1, 11):
            lines += [f"RHMathPage{i:03d}-{j:02d}.",
                      r"\begin{equation} \int_0^1 x^2\,dx=\frac{1}{3} \end{equation}",
                      r"\clearpage"]
        entries[name] = "\n".join(lines)
    entries["main.tex"] = (r"\documentclass[UTF8,openany,fontset=fandol]{ctexbook}" + "\n"
                           + r"\usepackage{amsmath,lmodern}\begin{document}" + "\n"
                           + "\n".join(chapters) + "\n" + r"\end{document}")
    return archive(entries)


def compile_and_check(image, label, engine, data, tokens, pages=None, main="main.tex"):
    import secrets
    name = "rhmath-compat-" + secrets.token_hex(10)
    args = docker_args(image, name, engine, main)
    # Keep all original isolation flags, including the single-job memory limit.
    try:
        p = subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           timeout=780, check=False)
        if p.returncode:
            raise RuntimeError("Native worker exit " + str(p.returncode) + ": " +
                               p.stderr[-6000:].decode("utf-8", "replace"))
        with zipfile.ZipFile(io.BytesIO(p.stdout)) as z:
            result = json.loads(z.read("result.json"))
            if result["status"] != "compiled" or result["exitCode"] != 0 or result["engine"] != engine:
                log = z.read("build.log").decode("utf-8", "replace") if "build.log" in z.namelist() else ""
                raise RuntimeError(str(result) + "\n" + log[:6000] + "\n...\n" + log[-6000:])
            timing = result["timing"]
            assert timing["schema"] == 1, timing
            assert timing["elapsedMs"] == timing["prepareMs"] + timing["buildMs"] + timing["reviewMs"], timing
            assert all(type(timing[k]) is int and timing[k] >= 0 for k in
                       ("elapsedMs", "prepareMs", "buildMs", "reviewMs")), timing
            commands = timing["commands"]
            assert set(commands) == {"graphics", "latexmk", "glossary"}, timing
            assert sum(row["ms"] for row in commands.values()) <= timing["buildMs"], timing
            assert 1 <= commands["latexmk"]["runs"] <= 4, timing
            if label.startswith("prebuild-"):
                assert commands["graphics"]["runs"] == 1, timing
            if label.startswith("glossary-"):
                assert commands["glossary"]["runs"] == result["glossaryRuns"], timing
            print("TIMING", label, json.dumps(timing, sort_keys=True), flush=True)
            deps = json.loads(z.read("dependencies.json"))
            assert deps["recorder"] == "present", deps
            assert result["dependencyRecord"]["entries"] == len(deps["entries"]), result
            assert result["main"] == main, result
            assert {"kind": "project", "path": main} in deps["entries"], deps
            assert any(x["kind"] == "texlive" and x["path"].endswith(".cls") for x in deps["entries"]), deps
            assert all(not x["path"].startswith("/") for x in deps["entries"]), deps
            inventory = deps["packageInventory"]
            assert inventory["status"] == "available", inventory
            assert re.fullmatch(r"[a-f0-9]{64}", inventory["tlpdbSha256"]), inventory
            assert result["dependencyRecord"]["tlpdbSha256"] == inventory["tlpdbSha256"], result
            assert inventory["packages"], inventory
            assert all(x["revision"] > 0 for x in inventory["packages"]), inventory
            if label.startswith("graphics-bibtex-"):
                assert {"latex", "amsmath"} <= {x["name"] for x in inventory["packages"]}, inventory
            if label == "1000-page-book":
                assert {"kind": "project", "path": "chapters/chapter100.tex"} in deps["entries"], deps
            if label == "classic-pstricks-eps":
                assert result["classicPipelineVerified"] is True, result
            if label.startswith("prebuild-"):
                tool = label.removeprefix("prebuild-").removeprefix("nested-")
                assert [x["tool"] for x in result["graphicsPrebuild"]] == [tool], result
                if tool == "metapost":
                    assert not any(x["path"].rsplit("/", 1)[-1].lower() in ("mpost.mp", "plain.mp")
                                   and x["kind"] in ("project", "generated") for x in deps["entries"]), deps
                if label.startswith("prebuild-nested-"):
                    outputs = {"svg-pdf": "book/diagram.pdf", "eps-pdf": "book/curve.pdf", "asymptote": "book/curve.pdf", "metapost": "book/curve-1.mps"}
                    assert result["graphicsPrebuild"][0]["output"] == outputs[tool], result
                    assert {"kind": "generated", "path": outputs[tool]} in deps["entries"], deps
            if label == "combined-graphics":
                planned = [{"tool": "metapost", "output": "book/curve-1.mps"},
                           {"tool": "asymptote", "output": "book/fig.pdf"},
                           {"tool": "svg-pdf", "output": "book/diagram.pdf"},
                           {"tool": "eps-pdf", "output": "book/plot.pdf"}]
                assert result["graphicsPrebuild"] == planned, result
                assert commands["graphics"]["runs"] == 4, timing
                for row in planned:
                    assert {"kind": "generated", "path": row["output"]} in deps["entries"], deps
                assert not any(x["path"].rsplit("/", 1)[-1].lower() in ("mpost.mp", "plain.mp")
                               and x["kind"] in ("project", "generated") for x in deps["entries"]), deps
                assert "main.synctex.gz" in z.namelist()
            if label.startswith("private-texmf-"):
                assert result["privateTexmfFiles"] == 6, result
                log = z.read("main.log").decode("utf-8", "replace")
                assert "rhmath-private-probe.sty" in log and "rhmath-test" in log, log[-5000:]
            if label.startswith("index-"):
                assert result["indexMode"] == label.removeprefix("index-") and result["xindyVerified"], result
            if label.startswith("minted-"):
                assert result["mintedEnabled"] and result["mintedVerified"], result
                log = z.read("main.log").decode("utf-8", "replace")
                for cmd in ("kpsewhich article.cls", "echo RHMathForbiddenMarker"):
                    compact = re.sub(r"\s+", "", log)
                    command = re.sub(r"\s+", "", cmd)
                    assert ("runsystem(" + command + ")...disabled(restricted)" in compact or
                            "runsystem(" + command + ")...(Commandexecutiondisabledviashell_escape='p')" in compact), log[-8000:]
            if label.startswith("glossary-"):
                assert result["glossariesVerified"] and 1 <= result["glossaryRuns"] <= 3, result
            with zipfile.ZipFile(io.BytesIO(z.read("auxiliary.zip"))) as auxiliary:
                assert main[:-4]+".aux" in auxiliary.namelist(), auxiliary.namelist()
                assert result["auxiliaryRecord"]["files"] == len(auxiliary.namelist()), result
                assert not any(name.endswith(".tex") for name in auxiliary.namelist())
                if label.startswith("index-"):
                    assert "main.ind" in auxiliary.namelist()
                if label.startswith("glossary-"):
                    assert {main[:-4]+".gls", main[:-4]+".acr"} <= set(auxiliary.namelist())
                if label == "nested-biber-makeindex":
                    assert {main[:-4]+".bbl", main[:-4]+".ind"} <= set(auxiliary.namelist())
                    build = z.read("build.log").decode("utf-8", "replace")
                    assert re.search(r"Running ['\"]biber ", build), build[-6000:]
                    assert re.search(r"Running ['\"]makeindex ", build), build[-6000:]
            pdf = z.read("main.pdf")
            text = subprocess.check_output(["pdftotext", "-enc", "UTF-8", "-", "-"], input=pdf, timeout=90).decode("utf-8")
            compact = "".join(text.split())
            for token in tokens:
                if token not in compact:
                    raise AssertionError("PDF text missing: " + token)
            if label.startswith("index-") or label == "nested-biber-makeindex":
                assert compact.index("AlphaRhmath") < compact.index("BetaRhmath") < compact.index("ZetaRhmath"), compact
            info = subprocess.check_output(["pdfinfo", "-"], input=pdf, timeout=30).decode("utf-8", "replace")
            count = int(re.search(r"^Pages:\s+(\d+)", info, re.M).group(1))
            if pages is not None and count != pages:
                raise AssertionError(f"Expected {pages} pages, got {count}")
            automatic = result.get("publicationPreflight")
            assert automatic and automatic["schema"] == 1 and automatic["scope"] == "automatic-pdf-preflight", result
            assert automatic["pdfSha256"] == hashlib.sha256(pdf).hexdigest(), automatic
            if automatic["status"] == "checked":
                assert automatic["pages"] == count, automatic
                assert 0 <= automatic["embeddedFonts"] <= automatic["fontRecords"] <= 4096, automatic
                assert 0 <= automatic["fontsWithoutExplicitUnicodeMap"] <= automatic["fontRecords"], automatic
                assert automatic["embeddingPassed"] == (automatic["fontRecords"] > 0 and automatic["embeddedFonts"] == automatic["fontRecords"]), automatic
            else:
                assert automatic["status"] == "unavailable" and automatic["reason"] in ("timeout", "tool-unavailable", "invalid-output"), automatic
            if label.startswith("private-texmf-"):
                assert automatic["status"] == "checked" and automatic["embeddingPassed"], automatic
                assert automatic["embeddedFonts"] == 4, automatic
            if label in ("chinese-exam-questions", "chinese-exam-solutions"):
                solutions = label == "chinese-exam-solutions"
                check_exam_text(text, solutions)
                with zipfile.ZipFile(io.BytesIO(data)) as project:
                    paths = set(project.namelist())
                    expected_answers = {"exam/answers/one.tex", "exam/answers/two.tex"} if solutions else set()
                    assert {p for p in paths if p.startswith("exam/answers/")} == expected_answers
                recorded = {x["path"] for x in deps["entries"] if x["kind"] == "project"}
                assert {"exam/common.tex", "exam/sections/one.tex", "exam/sections/two.tex"} <= recorded, deps
                assert {p for p in recorded if p.startswith("exam/answers/")} == expected_answers, deps
                audit = publication_audit(pdf, expected_pages=2, markers=tokens)
                assert audit["passed"], audit
                assert automatic["status"] == "checked" and automatic["embeddingPassed"], automatic
                assert automatic["fontRecords"] == len(audit["fonts"]), automatic
                assert "main.synctex.gz" in z.namelist()
                print("EXAM PUBLICATION", label, json.dumps(audit, ensure_ascii=False), flush=True)
            if label == "chinese-publication":
                audit = publication_audit(pdf, expected_pages=6, markers=tokens)
                assert automatic["status"] == "checked", automatic
                assert automatic["fontRecords"] == len(audit["fonts"]), automatic
                assert automatic["embeddedFonts"] == sum(row["embedded"] for row in audit["fonts"]), automatic
                assert automatic["fontsWithoutExplicitUnicodeMap"] == audit["fontsWithoutExplicitUnicodeMap"], automatic
                assert automatic["embeddingPassed"], automatic
                assert audit["passed"], audit
                assert any("Fandol" in row["name"] for row in audit["fonts"]), audit
                assert any("Asana" in row["name"] for row in audit["fonts"]), audit
                assert compact.index("AlphaRhmath") < compact.index("BetaRhmath") < compact.index("ZetaRhmath"), compact
                for chapter in ("book/chapters/one.tex", "book/chapters/two.tex", "book/bib/refs.bib"):
                    # Biber input need not be visible in the last TeX recorder.
                    if chapter.endswith(".tex"):
                        assert {"kind": "project", "path": chapter} in deps["entries"], deps
                with zipfile.ZipFile(io.BytesIO(z.read("auxiliary.zip"))) as auxiliary:
                    assert {"book/main.toc", "book/main.bbl", "book/main.ind", "book/main.out",
                            "book/chapters/one.aux", "book/chapters/two.aux"} <= set(auxiliary.namelist())
                assert "main.synctex.gz" in z.namelist()
                print("PUBLICATION", json.dumps(audit, ensure_ascii=False), flush=True)
            if label == "1000-page-book":
                # Validate the entire book, not just three sampled markers.
                extracted_pages = text.split("\f")
                if extracted_pages[-1] == "":
                    extracted_pages.pop()
                if len(extracted_pages) != 1000:
                    raise AssertionError("PDF text extraction did not return 1000 pages")
                for page_number, page in enumerate(extracted_pages, 1):
                    chapter, within = divmod(page_number - 1, 10)
                    marker = f"RHMathPage{chapter + 1:03d}-{within + 1:02d}."
                    markers = re.findall(r"RHMathPage\d{3}-\d{2}\.", "".join(page.split()))
                    if markers != [marker]:
                        raise AssertionError(f"Page {page_number}: expected {marker}, got {markers}")
            print("PASS", label, "engine="+engine, "pages="+str(count), "pdfBytes="+str(len(pdf)), flush=True)
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def check_missing_dependency(image, label, source, expected):
    """Compile a genuinely broken project, not fabricated compiler output."""
    import secrets
    name = "rhmath-missing-" + secrets.token_hex(10)
    try:
        p = subprocess.run(docker_args(image, name, "pdflatex", "main.tex"),
                           input=archive({"main.tex": source}), stdout=subprocess.PIPE,
                           stderr=subprocess.PIPE, timeout=780, check=False)
        assert p.returncode == 0, p.stderr[-6000:]
        with zipfile.ZipFile(io.BytesIO(p.stdout)) as z:
            result = json.loads(z.read("result.json"))
            deps = json.loads(z.read("dependencies.json"))
            assert result["status"] == "failed" and result["exitCode"] != 0, result
            assert "main.pdf" not in z.namelist(), z.namelist()
            assert expected in deps["missing"], (deps["missing"], z.read("build.log")[-6000:])
            assert result["dependencyRecord"]["missing"] == len(deps["missing"]), result
        print("PASS", label, "missing="+expected, flush=True)
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", default="rhmath-native-2026")
    args = parser.parse_args()
    image = resolve_image(args.image)
    print("Acceptance immutable image:", image, flush=True)
    specs = json.loads(MANIFEST.read_text(encoding="utf-8"))["templates"]
    if {s["name"] for s in specs} != {"ElegantBook", "ElegantNote", "ElegantPaper"} or len(specs) != 3:
        raise ValueError("Incomplete template manifest")
    failures = []
    def attempt(label, fn):
        try:
            fn()
        except Exception as exc:
            failures.append(label)
            print("FAIL", label, str(exc)[:15000], flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for spec in specs:
            def test_elegant(spec=spec):
                cls = original_class(spec, root)
                compile_and_check(image, spec["name"], "xelatex", elegant_fixture(spec, cls),
                                  ("中文数学模板验收", "数学章节验收", "RHMathElegantMarker", "TheTeXbook"))
            attempt(spec["name"], test_elegant)
    for engine in ("pdflatex", "xelatex", "lualatex"):
        attempt("graphics-bibtex-"+engine, lambda engine=engine: compile_and_check(
            image, "graphics-bibtex-"+engine, engine, archive({"main.tex": GRAPHICS, "refs.bib": REFS}),
            ("RHMathGraphicsMarker", "TheTeXbook")))
    nested = archive({"book/main.tex": r"\documentclass{article}\begin{document}\input{chapters/one}\newpage\input{chapters/two}\end{document}",
                      "book/chapters/one.tex": "RHMathNestedFirstMarker.",
                      "book/chapters/two.tex": "RHMathNestedSecondMarker."})
    attempt("nested-main-xelatex", lambda: compile_and_check(
        image, "nested-main-xelatex", "xelatex", nested,
        ("RHMathNestedFirstMarker", "RHMathNestedSecondMarker"), pages=2, main="book/main.tex"))
    nested_bib_index = archive({
        "book/main.tex": r"""\documentclass{article}
\usepackage[backend=biber]{biblatex}
\addbibresource{bib/references.bib}
\usepackage{makeidx}
\makeindex
\begin{document}
RhmathCitationMarker \cite{knuth}.
\index{ZetaRhmath}\index{AlphaRhmath}\index{BetaRhmath}
\printbibliography
\printindex
\end{document}
""",
        "book/bib/references.bib": "@book{knuth, author={Donald E. Knuth}, title={The TeXbook}, year={1984}, publisher={Addison-Wesley}}"})
    attempt("nested-biber-makeindex", lambda: compile_and_check(
        image, "nested-biber-makeindex", "xelatex", nested_bib_index,
        ("RhmathCitationMarker[1]", "TheTeXbook", "AlphaRhmath", "BetaRhmath", "ZetaRhmath"),
        pages=2, main="book/main.tex"))
    attempt("chinese-publication", lambda: compile_and_check(
        image, "chinese-publication", "xelatex", chinese_publication_fixture(),
        ("数学出版验收", "目录", "数学分析", "线性代数", "中文数学正文甲",
         "中文数学正文乙", "定理1.1", "公式(1.1)", "RHMathReferenceMarker[1]",
         "TheTeXbook", "AlphaRhmath", "BetaRhmath", "ZetaRhmath"),
        pages=6, main="book/main.tex"))
    for solutions in (False, True):
        label = "chinese-exam-solutions" if solutions else "chinese-exam-questions"
        tokens = ("数学模拟试卷", "第一部分微积分", "第二部分线性代数", "第1题", "第2题", "第3题")
        tokens += ("解析版", "微积分参考解析", "线性代数参考解析") if solutions else ("试题版",)
        attempt(label, lambda label=label, solutions=solutions, tokens=tokens: compile_and_check(
            image, label, "xelatex", exam_fixture(solutions), tokens, pages=2, main="exam/main.tex"))
    attempt("classic-pstricks-eps", lambda: compile_and_check(image, "classic-pstricks-eps", "latex-dvips",
            archive({"main.tex": CLASSIC_TEX, "curve.eps": CLASSIC_EPS}),
            ("RHMathPSTricksMarker", "RHMathEPSMarker"), pages=1))
    for tool in ("metapost", "asymptote", "svg-pdf", "eps-pdf"):
        tokens = ("RHMathPrebuildMarker",) + {
            "svg-pdf": ("RHMathSVGMarker",), "eps-pdf": ("RHMathEPSMarker",)
        }.get(tool, ())
        attempt("prebuild-"+tool, lambda tool=tool, tokens=tokens: compile_and_check(
            image, "prebuild-"+tool, "pdflatex", prebuild_fixture(tool), tokens, pages=1))
    for tool in ("svg-pdf", "eps-pdf", "asymptote", "metapost"):
        tokens = ("RHMathPrebuildMarker",) + {
            "svg-pdf": ("RHMathSVGMarker",), "eps-pdf": ("RHMathEPSMarker",)
        }.get(tool, ())
        attempt("prebuild-nested-"+tool, lambda tool=tool, tokens=tokens: compile_and_check(
            image, "prebuild-nested-"+tool, "xelatex", prebuild_fixture(tool, "book/main.tex"),
            tokens, pages=1, main="book/main.tex"))
    attempt("combined-graphics", lambda: compile_and_check(
        image, "combined-graphics", "xelatex", combined_graphics_fixture(),
        ("RHMathCombinedGraphicsMarker", "RHMathSVGMarker", "RHMathEPSMarker"),
        pages=1, main="book/main.tex"))
    for engine in ("xelatex", "lualatex"):
        attempt("private-texmf-"+engine, lambda engine=engine: compile_and_check(
            image, "private-texmf-"+engine, engine, private_texmf_fixture(image),
            ("RHMathPrivatePackageFontMarker", "RHMathPrivateBoldItalicMarker", "TheTeXbook"), pages=1))
    for mode, engine in (("xindy-english", "xelatex"), ("xindy-german-duden", "lualatex")):
        attempt("index-"+mode, lambda mode=mode, engine=engine: compile_and_check(
            image, "index-"+mode, engine, xindy_fixture(mode),
            ("RHMathXindyMarker", "AlphaRhmath", "BetaRhmath", "ZetaRhmath")))
    for engine in ("xelatex", "lualatex"):
        attempt("glossary-"+engine, lambda engine=engine: compile_and_check(
            image, "glossary-"+engine, engine, glossary_fixture(),
            ("RhmathGlossaryMarker", "RhmathGlossaryDefinition", "RhmathAcronymExpansion")))
    for engine in ("pdflatex", "xelatex", "lualatex"):
        attempt("glossary-nested-"+engine, lambda engine=engine: compile_and_check(
            image, "glossary-nested-"+engine, engine, glossary_fixture("book/main.tex"),
            ("RhmathGlossaryMarker", "RhmathGlossaryDefinition", "RhmathAcronymExpansion"), main="book/main.tex"))
    for engine in ("pdflatex", "xelatex", "lualatex"):
        attempt("minted-"+engine, lambda engine=engine: compile_and_check(
            image, "minted-"+engine, engine, minted_fixture(),
            ("RHMathMintedMarker", "RHMathCodeMarker", "RHMathExternalCodeMarker"), pages=1))
    for engine in ("pdflatex", "xelatex", "lualatex"):
        attempt("minted-nested-"+engine, lambda engine=engine: compile_and_check(
            image, "minted-nested-"+engine, engine, minted_fixture("book/main.tex"),
            ("RHMathMintedMarker", "RHMathCodeMarker", "RHMathExternalCodeMarker"),
            pages=1, main="book/main.tex"))
    attempt("lua-font-cold-cache", lambda: compile_and_check(image, "lua-font-cold-cache", "lualatex",
            lua_font_fixture(), ("中文数学字体验收", "RHMathLuaFontMarker"), pages=1))
    def test_environment_lock():
        import hashlib
        db = subprocess.check_output(["docker", "run", "--rm", "--network", "none",
              "--entrypoint", "cat", image, "/usr/local/texlive/2026/tlpkg/texlive.tlpdb"], timeout=45)
        lock = hashlib.sha256(db).hexdigest()
        tex = r"\documentclass{article}\begin{document}RHMathLockedEnvironment\end{document}"
        def fixture(value):
            return archive({"main.tex": tex, "rhmath-native-build.json":
                            json.dumps({"schema": 1, "tlpdbSha256": value})})
        compile_and_check(image, "environment-lock-match", "pdflatex", fixture(lock),
                          ("RHMathLockedEnvironment",), pages=1)
        import secrets
        name = "rhmath-lock-" + secrets.token_hex(8)
        wrong = ("0" if lock[0] != "0" else "1") + lock[1:]
        try:
            p = subprocess.run(docker_args(image, name, "pdflatex", "main.tex"),
                               input=fixture(wrong), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                               timeout=240, check=False)
            assert p.returncode != 0 and not p.stdout and b"environment lock mismatch" in p.stderr, p.stderr[-4000:]
            print("PASS environment-lock-mismatch rejected before TeX", flush=True)
        finally:
            subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, timeout=20, check=False)
    attempt("environment-lock", test_environment_lock)
    def test_installed_candidates():
        # Query the actual immutable image database with no project mounted.
        code = """
import sys, json
from pathlib import Path
sys.path.insert(0, '/opt/rhmath')
from native_job import installed_tlpdb, package_inventory
import os
db = installed_tlpdb(Path('/work'), dict(os.environ))
print(json.dumps(package_inventory(db, [], ['article.cls', 'amsmath.sty',
    'rhmath-absent-probe.cls', 'chapters/article.cls'])))
"""
        output = subprocess.check_output(["docker", "run", "--rm", "--network", "none",
            "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
            "--entrypoint", "python3", image, "-B", "-c", code], timeout=90)
        inv = json.loads(output)
        assert inv["status"] == "available", inv
        rows = {row["file"]: row for row in inv["missingCandidates"]}
        assert set(rows) == {"article.cls", "amsmath.sty", "rhmath-absent-probe.cls"}, rows
        assert "latex" in {p["name"] for p in rows["article.cls"]["packages"]}, rows
        assert "amsmath" in {p["name"] for p in rows["amsmath.sty"]["packages"]}, rows
        assert not rows["rhmath-absent-probe.cls"]["packages"], rows
        print("PASS actual installed TLPDB candidate lookup", flush=True)
    attempt("installed-package-candidates", test_installed_candidates)

    for label, source, expected in (
        ("missing-class", r"\documentclass{rhmath-absent-probe}\begin{document}x\end{document}",
         "rhmath-absent-probe.cls"),
        ("missing-chapter", r"\documentclass{article}\begin{document}\input{chapters/rhmath-absent.tex}\end{document}",
         "chapters/rhmath-absent.tex"),
        ("missing-graphic", r"\documentclass{article}\usepackage{graphicx}\begin{document}\includegraphics{figures/rhmath-absent.pdf}\end{document}",
         "figures/rhmath-absent.pdf"),
    ):
        attempt(label, lambda label=label, source=source, expected=expected:
                check_missing_dependency(image, label, source, expected))
    def test_font_diagnostic(label, source, expected_status, field, example):
        import secrets
        name = "rhmath-font-" + secrets.token_hex(10)
        try:
            p = subprocess.run(docker_args(image, name, "xelatex", "main.tex"),
                               input=archive({"main.tex": source}), stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, timeout=780, check=False)
            assert p.returncode == 0, p.stderr[-6000:]
            with zipfile.ZipFile(io.BytesIO(p.stdout)) as z:
                result = json.loads(z.read("result.json"))
                d = json.loads(z.read("dependencies.json"))["fontDiagnostics"]
                assert result["status"] == expected_status, result
                assert d["status"] == "present" and example in d[field], (d, z.read("build.log")[-6000:])
                assert ("main.pdf" in z.namelist()) == (expected_status == "review")
            print("PASS", label, example, flush=True)
        finally:
            subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, timeout=20, check=False)
    attempt("font-missing-glyph", lambda: test_font_diagnostic(
        "font-missing-glyph",
        r'\documentclass{article}\usepackage{fontspec}\setmainfont{Latin Modern Roman}\tracinglostchars=2\begin{document}RHMathGlyphMarker \char"1F984\end{document}',
        "review", "codepoints", "U+1F984"))
    attempt("font-missing-family", lambda: test_font_diagnostic(
        "font-missing-family",
        r'\documentclass{article}\usepackage{fontspec}\setmainfont{RHMath Absent Font Probe}\begin{document}x\end{document}',
        "failed", "fontNames", "RHMath Absent Font Probe"))
    attempt("1000-page-book", lambda: compile_and_check(image, "1000-page-book", "xelatex", stress_fixture(),
            ("RHMathPage001-01", "RHMathPage050-05", "RHMathPage100-10"), pages=1000))
    if failures:
        raise SystemExit("Native compatibility failures: " + ", ".join(failures))


if __name__ == "__main__":
    main()
