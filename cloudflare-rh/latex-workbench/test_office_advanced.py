"""Opt-in real LibreOffice render and native pivot acceptance on fixed fixtures."""
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

from openpyxl import load_workbook
from pptx import Presentation
from pptx.util import Inches, Pt
from office_visual_audit import inspect, inset_positions, make_inset_trial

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

def test_inset_geometry(tmp):
    assert inset_positions([(0,20,30,50)], [0], 200, 100, 10) == [(10,20,40,50)]
    blocked = [(0,20,30,50), (31,20,50,50)]
    assert inset_positions(blocked, [0], 200, 100, 10) == blocked
    assert inset_positions([(0,0,195,95)], [0], 200, 100, 10) == [(0,0,195,95)]
    deck = Presentation()
    slide = deck.slides.add_slide(deck.slide_layouts[6])
    slide.shapes.add_textbox(0, Inches(1), Inches(2), Inches(1)).text = "edge"
    slide.shapes.add_textbox(Inches(2.1), Inches(1), Inches(2), Inches(1)).text = "neighbor"
    original = tmp / "collision.pptx"
    target = tmp / "collision-candidate.pptx"
    deck.save(original)
    assert make_inset_trial(original, target) == 0 and not target.exists()

def main():
    with tempfile.TemporaryDirectory(prefix="rh-office-advanced-qa-") as d:
        tmp = Path(d)
        test_inset_geometry(tmp)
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
        assert report["schema"] == "rhmath-office-visual-v1"
        assert report["source"] == {"target": "pptx", "bytes": source.stat().st_size, "sha256": digest.hex()}
        # The browser's import code checks the same real report, not only synthetic fixtures.
        bridge = """
import fs from 'node:fs';
import {importOfficeVisualReceipt,officeManifestWithReceipt,matchOfficeVisualCandidate} from './cloudflare-rh/src/latex-ai-office-visual-receipt.js';
const r=JSON.parse(fs.readFileSync(0,'utf8'));
const m={schema:'rhmath-office-delivery-v1',artifacts:[r.source],verification:{visual:'not-verified'},review:{required:true}};
const receipt=importOfficeVisualReceipt(JSON.stringify(r),m);
const merged=officeManifestWithReceipt(m,receipt);
if(merged.verification.visual!=='not-verified'||receipt.trial.accepted!==r.trial.accepted||receipt.trial.candidateFileVerified!==false)throw Error('unexpected receipt');
if(r.trial.accepted){
 const file=new File([fs.readFileSync(r.trial.candidate)],'layout-candidate.pptx');
 const matched=await matchOfficeVisualCandidate(file,receipt);
 if(matched.trial.candidateVerification!=='byte-identity-only'||matched.trial.candidateContent!=='not-verified'||officeManifestWithReceipt(m,matched).verification.visual!=='not-verified')throw Error('candidate identity mismatch');
}
"""
        subprocess.run(["node", "--input-type=module", "-e", bridge], cwd=ROOT,
                       input=json.dumps(report).encode(), check=True, timeout=15)
        if report["trial"]["accepted"]:
            assert report["baseline"]["pages"][0]["edgeRisk"]
            assert not report["trial"]["after"]["pages"][0]["edgeRisk"]
            assert report["baseline"]["textSha256"] == report["trial"]["after"]["textSha256"]
            candidate = Path(report["trial"]["candidate"])
            assert candidate.is_file()
            assert report["trial"]["candidateIdentity"] == {
                "target": "pptx", "bytes": candidate.stat().st_size,
                "sha256": hashlib.sha256(candidate.read_bytes()).hexdigest()
            }
        print("Native pivot and research workbook accepted; edge trial:", report["trial"]["reason"])
        print("A rejected or untriggered edge trial is not evidence of successful correction.")
if __name__ == "__main__":
    main()
