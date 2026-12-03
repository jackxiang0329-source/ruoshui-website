"""Opt-in real LibreOffice render and native pivot acceptance on fixed fixtures."""
import hashlib
import subprocess
import tempfile
from pathlib import Path

from openpyxl import load_workbook
from pptx import Presentation
from pptx.util import Inches, Pt
from office_visual_audit import inspect

ROOT = Path(__file__).resolve().parents[2]

def run(args):
    subprocess.run(args, cwd=ROOT, check=True, timeout=120)

def check_pivot(path):
    wb = load_workbook(path)
    try:
        assert len(wb["Pivot"]._pivots) == 1
        pivot = wb["Pivot"]._pivots[0]
        assert pivot.cache.recordCount == 3
        assert pivot.cache.cacheSource.worksheetSource.ref == "A1:B4"
        assert wb["Pivot"]["B4"].value == 8
    finally:
        wb.close()

def main():
    with tempfile.TemporaryDirectory(prefix="rh-office-advanced-qa-") as d:
        tmp = Path(d)
        run(["node", "scripts/test-rh-office-research.mjs", "--fixtures-dir", d])
        pivot = tmp / "sample-pivot.xlsx"
        check_pivot(pivot)
        recalc = tmp / "recalc"
        recalc.mkdir()
        run(["libreoffice", "-env:UserInstallation=" + (tmp / "lo-profile").as_uri(),
             "--headless", "--convert-to", "xlsx", "--outdir", str(recalc), str(pivot)])
        check_pivot(recalc / pivot.name)
        book = load_workbook(tmp / "sample-research.xlsx")
        try:
            values = dict(book["回归"].values)
            assert values["OLS 斜率"] == 2 and values["截距"] == 1 and values["决定系数 R²"] == 1
        finally:
            book.close()
        deck = Presentation()
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        shape = slide.shapes.add_textbox(0, Inches(1), Inches(4), Inches(4))
        tf = shape.text_frame
        tf.margin_left = tf.margin_top = 0
        for i in range(5):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.text = "IIIIII"
            p.font.name = "Arial"
            p.font.size = Pt(30)
        source = tmp / "edge.pptx"
        deck.save(source)
        digest = hashlib.sha256(source.read_bytes()).digest()
        report = inspect(source, tmp / "candidate")
        # Font substitution may change detection; acceptance must remain fail-closed.
        assert report["baseline"]["complete"]
        assert hashlib.sha256(source.read_bytes()).digest() == digest
        if report["trial"]["accepted"]:
            assert report["baseline"]["pages"][0]["edgeRisk"]
            assert not report["trial"]["after"]["pages"][0]["edgeRisk"]
            assert report["baseline"]["textSha256"] == report["trial"]["after"]["textSha256"]
            assert Path(report["trial"]["candidate"]).is_file()
        print("Native pivot and research workbook accepted; edge trial:", report["trial"]["reason"])
        print("A rejected or untriggered edge trial is not evidence of successful correction.")
if __name__ == "__main__":
    main()
