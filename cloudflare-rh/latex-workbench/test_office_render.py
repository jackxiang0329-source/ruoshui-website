"""Independent LibreOffice acceptance of fixed generated Office fixtures only.
Run from repository root. Does not accept arbitrary user documents or enable a public conversion service.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from docx import Document
from openpyxl import load_workbook
from pptx import Presentation

ROOT = Path(__file__).resolve().parents[2]

def run(args, timeout=90):
    result = subprocess.run(args, cwd=ROOT, capture_output=True, text=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError(result.stderr or result.stdout)
    return result.stdout

def main():
    with tempfile.TemporaryDirectory(prefix="rhmath-office-qa-") as tmp:
        d = Path(tmp)
        fixtures = d / "fixtures"
        run(["node", "scripts/test-rh-office-local.mjs", "--fixtures-dir", str(fixtures)])
        run([sys.executable, "cloudflare-rh/latex-workbench/test_office_worker.py", "--fixtures-dir", str(fixtures)])
        doc = Document(fixtures / "sample.docx")
        assert len(doc._element.xpath(".//m:oMath")) == 2 and len(doc.tables) == 1
        book = load_workbook(fixtures / "sample.xlsx")
        assert len(book.active._charts) == 1
        book.close()
        prs = Presentation(fixtures / "sample.pptx")
        assert len(prs.slides) == 2 and sum(s.has_chart for slide in prs.slides for s in slide.shapes) == 2
        lo = ["libreoffice", "-env:UserInstallation=" + (d / "lo-profile").as_uri(), "--headless"]
        pages = {}
        for ext in ("docx", "xlsx", "pptx"):
            out = d / ext
            out.mkdir()
            run(lo + ["--convert-to", "pdf", "--outdir", str(out), str(fixtures / ("sample." + ext))])
            pdf = out / "sample.pdf"
            assert pdf.is_file() and pdf.stat().st_size > 100
            info = run(["pdfinfo", str(pdf)])
            m = re.search(r"^Pages:\s+(\d+)\s*$", info, re.M)
            assert m and int(m[1]) > 0
            pages[ext] = int(m[1])
        assert pages == {"docx": 1, "xlsx": 1, "pptx": 2}
        recalc = d / "recalc"
        recalc.mkdir()
        run(lo + ["--convert-to", "xlsx", "--outdir", str(recalc), str(fixtures / "sample.xlsx")])
        book = load_workbook(recalc / "sample.xlsx", data_only=True)
        assert [book.active[f"B{i}"].value for i in (5,6,7)] == [4,4,2]
        book.close()
        print("Office independent render page counts:", pages)
        print("Recalculated statistics: median=4, sample variance=4, sample std=2")
        print("Fixed fixtures rendered successfully. No general visual or mathematical certification.")
if __name__ == "__main__":
    main()
