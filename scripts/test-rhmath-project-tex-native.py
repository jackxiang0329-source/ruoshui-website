"""Compile only the actual, verified CI research fixture downloaded by the project browser."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def checked(root, name):
    p = root / name
    assert 0 < p.stat().st_size <= 2 * 1024 * 1024
    raw = p.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    assert digest == (root / (p.suffix[1:] + "-sha256.txt")).read_text(encoding="ascii").strip()
    return raw


def main():
    source = Path(os.environ["RHMATH_PUBLICATION_REFERENCE_INPUT"])
    assert source.is_absolute() and source.is_dir()
    reference_path = source / "rhmath-publication-reference-fixture.txt"
    raw = reference_path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    assert len(raw) <= 80 * 1024
    assert digest == (source / "sha256.txt").read_text(encoding="ascii").strip()
    reference = json.loads(raw)
    assert reference["schema"] == "rhmath-project-publication-reference/1"
    assert [r["module"] for r in reference["records"]] == ["math", "research"]
    integral = reference["records"][1]["result"]
    assert integral["kind"] == "experimental-trapezoid-integral" and integral["integral"] == 8
    standalone = checked(source, "research-report.tex")
    archive = checked(source, "research-report.zip")
    assert len(standalone) <= 1024 * 1024
    with zipfile.ZipFile(source / "research-report.zip") as z:
        assert len(z.infolist()) == 2 and set(z.namelist()) == {"main.tex", "rhmath-project.json"}
        assert z.getinfo("main.tex").file_size <= 1024 * 1024
        assert z.getinfo("rhmath-project.json").file_size <= 8192
        assert z.testzip() is None
        main_bytes = z.read("main.tex")
        assert main_bytes == standalone
        assert json.loads(z.read("rhmath-project.json")) == {
            "format": "rhmath-latex-project", "version": 1, "main": "main.tex",
            "mode": "tex", "engine": "xelatex", "template": "paper",
            "advanced": {"collection": "extra", "biber": False, "bibtex": False,
                         "index": False, "scope": "project"},
        }
    # Authenticate the source against the fixed application formatter before execution.
    # The formatter output is used only for comparison; compile the actual archive bytes.
    expected = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {readFileSync} from 'node:fs';"
         "import {formatProjectPublicationTex} from './cloudflare-rh/public/research-project-core.mjs';"
         "const r=await formatProjectPublicationTex(readFileSync(process.argv[1],'utf8'));"
         "process.stdout.write(r.tex);", str(reference_path)],
        cwd=ROOT, timeout=30,
    )
    assert expected == main_bytes, "Actual report differs from the fixed formatter"
    with tempfile.TemporaryDirectory(prefix="rhmath-project-native-tex-") as tmp:
        work = Path(tmp)
        (work / "main.tex").write_bytes(main_bytes)
        run = subprocess.run(
            ["xelatex", "-no-shell-escape", "-halt-on-error", "-interaction=nonstopmode", "main.tex"],
            cwd=work, capture_output=True, timeout=120,
        )
        if run.returncode:
            raise RuntimeError(run.stdout[-8000:].decode("utf-8", errors="replace"))
        pdf = (work / "main.pdf").read_bytes()
        assert pdf.startswith(b"%PDF-") and pdf.rstrip().endswith(b"%%EOF")
        log = (work / "main.log").read_text(encoding="utf-8", errors="replace")
        assert not re.search(r"Missing character:|Undefined control sequence|Overfull \\hbox", log)
        plain = subprocess.check_output(
            ["pdftotext", "-enc", "UTF-8", str(work / "main.pdf"), "-"], timeout=30
        ).decode("utf-8")
        compact = re.sub(r"\s+", "", plain)
        for marker in ("RHMath科研成果报告", "experimental-trapezoid-integral", '"integral":8',
                       "不独立认证来源", digest):
            assert marker in compact, "Missing PDF marker: " + marker
        assert (work / "main.tex").read_bytes() == main_bytes
        assert (source / "research-report.zip").read_bytes() == archive
        assert (source / "research-report.tex").read_bytes() == standalone
        print("PASS: actual research project native XeLaTeX PDF", len(pdf),
              hashlib.sha256(archive).hexdigest(), hashlib.sha256(pdf).hexdigest(), flush=True)


if __name__ == "__main__":
    main()
