"""Optional independent LibreOffice rendering compatibility test (not RHMath generation).
Requires LibreOffice, PyMuPDF, Pillow, python-docx, openpyxl, python-pptx and Node.
Uses only temporary synthetic office fixtures; no credentials, uploads or original files.
"""
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import fitz
from PIL import Image
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches

ROOT = Path(__file__).resolve().parents[1]
NODE = r"""
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectOfficeRaster} from './cloudflare-rh/src/latex-ai-office-visual.js';
import {importOfficeVisualReceipt,officeManifestWithReceipt} from './cloudflare-rh/src/latex-ai-office-visual-receipt.js';
const input=JSON.parse(readFileSync(process.argv[1],'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync(input.office);
const source={target:input.target,bytes:bytes.length,sha256:sha(bytes)};
const pages=input.pages.map(p=>inspectOfficeRaster({width:p.width,height:p.height,rgba:readFileSync(p.path)}));
assert.ok(pages.length>0&&pages.length<=60);
assert.ok(pages.every(p=>!p.blank),'reference fixture must have visible content');
const manifest={schema:'rhmath-office-delivery-v1',artifacts:[source],verification:{visual:'not-verified'},review:{required:true}};
const report={schema:'rhmath-office-visual-v1',source,baseline:{complete:true,totalPages:pages.length,pages,textSha256:input.textSha256},trial:{accepted:false,reason:'not-attempted'}};
const receipt=importOfficeVisualReceipt(JSON.stringify(report),manifest);
assert.deepEqual(receipt.baseline.pages,pages);
assert.equal(receipt.trust,'user-supplied-unverified');
assert.equal(officeManifestWithReceipt(manifest,receipt).verification.visual,'not-verified');
assert.throws(()=>importOfficeVisualReceipt(JSON.stringify({...report,source:{...source,sha256:'0'.repeat(64)}}),manifest));
console.log(JSON.stringify({target:source.target,pages:pages.length,sha256:source.sha256,coverage:pages.map(p=>p.coverage)}));
"""


def create_fixtures(folder):
    doc = Document()
    doc.add_heading('Independent render check', 0)
    doc.add_paragraph('Research data: 12 + 30 = 42')
    doc.save(folder / 'sample.docx')
    book = Workbook()
    sheet = book.active
    sheet.append(['Research data', 'Value'])
    sheet.append(['First', 12])
    sheet.append(['Second', 30])
    sheet.append(['Total', '=SUM(B2:B3)'])
    book.save(folder / 'sample.xlsx')
    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[6])
    box = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(2))
    box.text_frame.text = 'Research data: 12 + 30 = 42'
    presentation.save(folder / 'sample.pptx')


def main():
    office = shutil.which('libreoffice') or shutil.which('soffice')
    node = shutil.which('node')
    if not office or not node:
        raise RuntimeError('LibreOffice and Node are required; no skipped success.')
    with tempfile.TemporaryDirectory(prefix='rhmath-office-render-') as tmp:
        folder = Path(tmp)
        create_fixtures(folder)
        profile = (folder / 'lo-profile').as_uri()
        output = folder / 'pdf'
        output.mkdir()
        for target in ('docx', 'xlsx', 'pptx'):
            source = folder / ('sample.' + target)
            subprocess.run([office, '-env:UserInstallation=' + profile, '--headless', '--convert-to', 'pdf', '--outdir', str(output), str(source)], check=True, timeout=60, capture_output=True)
            pdf_path = output / 'sample.pdf'
            if not pdf_path.is_file():
                raise RuntimeError('PDF conversion did not produce an output: ' + target)
            pages, texts = [], []
            with fitz.open(pdf_path) as pdf:
                if not 1 <= len(pdf) <= 60:
                    raise RuntimeError('Unexpected fixture page count')
                for number, page in enumerate(pdf):
                    pixels = page.get_pixmap(alpha=False)
                    if pixels.width * pixels.height > 16_000_000:
                        raise RuntimeError('Fixture raster exceeds limit')
                    image = Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples).convert('RGBA')
                    raw = folder / f'{target}-{number}.rgba'
                    raw.write_bytes(image.tobytes())
                    pages.append({'width': pixels.width, 'height': pixels.height, 'path': str(raw)})
                    texts.append(page.get_text())
            if not any(t.strip() for t in texts) or '42' not in '\n'.join(texts):
                raise RuntimeError('Fixture rendered without expected extractable result 42: ' + target)
            payload = folder / f'{target}.json'
            payload.write_text(json.dumps({'target': target, 'office': str(source), 'pages': pages, 'textSha256': hashlib.sha256('\n'.join(texts).encode()).hexdigest()}), encoding='utf-8')
            subprocess.run([node, '--input-type=module', '-e', NODE, str(payload)], cwd=ROOT, check=True, timeout=30)
            pdf_path.unlink()
    print('Three independent Office format rendering and receipt checks passed; RHMath generation not tested.')


if __name__ == '__main__':
    main()
