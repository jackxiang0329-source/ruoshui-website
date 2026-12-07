"""Native LibreOffice verification of actual project browser downloads, not regenerated fixtures."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
MAX_BYTES = 8 * 1024 * 1024


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_results(path, target, digest):
    assert 0 < path.stat().st_size <= MAX_BYTES
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
        assert not any("vbaproject" in n.lower() for n in z.namelist())
        for name in z.namelist():
            if name.endswith(".rels"):
                assert all(x.get("TargetMode") != "External" for x in ET.fromstring(z.read(name)))
        if target == "docx":
            tree = ET.fromstring(z.read("word/document.xml"))
            paragraphs = ["".join(t.text or "" for t in p.iter(W + "t")) for p in tree.iter(W + "p")]
            assert digest in "".join(paragraphs), "Reference digest missing from Word"
            groups = []
            for line in paragraphs:
                if line.startswith("结果 "):
                    groups.append([])
                elif line.startswith("JSON "):
                    match = re.fullmatch(r"JSON ([0-9]+): (.*)", line, re.S)
                    assert match and groups and int(match[1]) == len(groups[-1]) + 1
                    groups[-1].append(match[2])
            return [json.loads("".join(g)) for g in groups]
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            strings = ["".join(t.text or "" for t in si.iter(S + "t"))
                       for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(S + "si")]
        def value(cell):
            if cell.get("t") == "s":
                return strings[int(cell.findtext(S + "v"))]
            if cell.get("t") == "inlineStr":
                return "".join(t.text or "" for t in cell.iter(S + "t"))
            return cell.findtext(S + "v", "")
        sheets = sorted((n for n in z.namelist() if re.fullmatch(r"xl/worksheets/sheet[0-9]+\.xml", n)),
                        key=lambda n: int(re.search(r"([0-9]+)\.xml$", n)[1]))
        assert 2 <= len(sheets) <= 6
        groups = {}
        for i, name in enumerate(sheets):
            tree = ET.fromstring(z.read(name))
            assert not list(tree.iter(S + "f")), "Unexpected Excel formula"
            rows = [{re.match(r"[A-Z]+", c.get("r"))[0]: value(c) for c in row.findall(S + "c")}
                    for row in tree.iter(S + "row")]
            if i == 0:
                assert any(digest == v for row in rows for v in row.values()), "Reference digest missing from Excel"
                continue
            for row in rows[1:]:
                # Office clients may serialize empty styled rows.
                if not any(row.values()):
                    continue
                task, seq, chunk = row["A"], row["B"], row["C"]
                group = groups.setdefault(task, [])
                assert int(seq) == len(group) + 1 and chunk.startswith("JSON: ")
                group.append(chunk[6:])
        return [(task, json.loads("".join(g))) for task, g in groups.items()]


def main():
    source = Path(os.environ["RHMATH_PUBLICATION_REFERENCE_INPUT"])
    assert source.is_absolute() and source.is_dir()
    reference = source / "rhmath-publication-reference-fixture.txt"
    digest = sha(reference)
    assert digest == (source / "sha256.txt").read_text(encoding="ascii").strip()
    data = json.loads(reference.read_bytes())
    assert data["schema"] == "rhmath-project-publication-reference/1"
    expected = data["records"]
    assert len(expected) == 2
    office = shutil.which("libreoffice") or shutil.which("soffice")
    assert office, "LibreOffice is required"
    with tempfile.TemporaryDirectory(prefix="rhmath-project-native-office-") as tmp:
        root = Path(tmp)
        profile = (root / "profile").as_uri()
        for target, filter_name in (("docx", "Office Open XML Text"), ("xlsx", "Calc MS Excel 2007 XML")):
            original = source / ("research-report." + target)
            original_digest = sha(original)
            assert original_digest == (source / (target + "-sha256.txt")).read_text(encoding="ascii").strip()
            wanted = [r["result"] for r in expected] if target == "docx" else [(r["taskId"], r["result"]) for r in expected]
            assert read_results(original, target, digest) == wanted
            output = root / target
            output.mkdir()
            def convert(fmt):
                subprocess.run([office, "-env:UserInstallation=" + profile, "--headless", "--convert-to", fmt,
                                "--outdir", str(output), str(original)], check=True, timeout=60, capture_output=True)
            convert(target + ":" + filter_name)
            reopened = output / original.name
            assert reopened.is_file(), "Native Office roundtrip output missing"
            assert read_results(reopened, target, digest) == wanted, "Native Office roundtrip changed results"
            convert("pdf")
            pdf = output / "research-report.pdf"
            raw = pdf.read_bytes()
            assert raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
            # This verifies extractable visible content, not complete layout or glyph fidelity.
            visible = subprocess.check_output(["pdftotext", str(pdf), "-"], timeout=30).decode("utf-8")
            assert visible.strip(), "Native Office render contains no extractable text"
            assert sha(original) == original_digest, "Native Office modified original download"
            print("PASS: actual browser", target, "native reopen/resave, complete results and PDF text",
                  original_digest, len(raw), flush=True)


if __name__ == "__main__":
    main()
