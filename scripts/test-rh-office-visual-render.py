"""LibreOffice rendering and visual receipt integration tests.
Default: independent Python-generated fixtures. --native: RHMath browser-local generator.
Both modes use only temporary fixtures; native mode requires locked JS dependencies.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import fitz
from PIL import Image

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


NATIVE = r"""
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {generateOfficeArtifacts} from './cloudflare-rh/src/latex-ai-office-generate.js';
import {createOfficeDeliveryManifest} from './cloudflare-rh/src/latex-ai-delivery.js';
const targets=['docx','xlsx','pptx'],marker='RHMath acceptance';
const spec={
 docx:{title:marker,blocks:[{kind:'paragraph',text:'Total: 12 + 30 = 42'}]},
 xlsx:{sheets:[{name:'Data',rows:[[marker,'Value'],['First',12],['Second',30],['Total',{formula:'SUM(B2:B3)'}]]}]},
 pptx:{title:marker,slides:[{title:marker,bullets:['Total: 12 + 30 = 42']}]}
};
const files=await generateOfficeArtifacts(JSON.stringify(spec),targets,{local:true,request:async()=>{throw Error('Unexpected external Office request')}});
assert.deepEqual(files.map(f=>f.target),targets);
assert.ok(files.every(f=>f.local===true));
const receipt=await createOfficeDeliveryManifest(files);
for(const f of files)writeFileSync(join(process.argv[1],'sample.'+f.target),f.bytes);
writeFileSync(join(process.argv[1],'native-delivery.json'),JSON.stringify(receipt));
"""


def create_fixtures(folder):
    from docx import Document
    from openpyxl import Workbook
    from pptx import Presentation
    from pptx.util import Inches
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


def check_native_identity(folder, target, source):
    report = json.loads((folder / 'native-delivery.json').read_text(encoding='utf-8'))
    artifacts = report['artifacts']
    if report['schema'] != 'rhmath-office-delivery-v1' or report['generation'] != 'browser':
        raise RuntimeError('Unexpected native delivery report')
    if sorted(a['target'] for a in artifacts) != ['docx', 'pptx', 'xlsx']:
        raise RuntimeError('Missing or duplicate native formats')
    artifact = next(a for a in artifacts if a['target'] == target)
    data = source.read_bytes()
    if artifact['path'] != 'document.' + target or artifact['bytes'] != len(data) or artifact['sha256'] != hashlib.sha256(data).hexdigest():
        raise RuntimeError('Native artifact identity mismatch: ' + target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--native', action='store_true', help='Require RHMath-generated native Office files')
    args = parser.parse_args()
    office = shutil.which('libreoffice') or shutil.which('soffice')
    node = shutil.which('node')
    if not office or not node:
        raise RuntimeError('LibreOffice and Node are required; no skipped success.')
    with tempfile.TemporaryDirectory(prefix='rhmath-office-render-') as tmp:
        folder = Path(tmp)
        if args.native:
            subprocess.run([node, '--input-type=module', '-e', NATIVE, str(folder)], cwd=ROOT, check=True, timeout=60)
        else:
            create_fixtures(folder)
        profile = (folder / 'lo-profile').as_uri()
        output = folder / 'pdf'
        output.mkdir()
        for target in ('docx', 'xlsx', 'pptx'):
            source = folder / ('sample.' + target)
            if args.native:
                check_native_identity(folder, target, source)
            original_hash = hashlib.sha256(source.read_bytes()).hexdigest()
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
            text = '\n'.join(texts)
            if not re.search(r'(?<![\d.])42(?![\d.])', text):
                raise RuntimeError('Fixture rendered without expected extractable result 42: ' + target)
            if args.native and not re.search(r'RHMath\s+acceptance', text):
                raise RuntimeError('Native fixture lost the common text marker: ' + target)
            if hashlib.sha256(source.read_bytes()).hexdigest() != original_hash:
                raise RuntimeError('Rendering modified the original source: ' + target)
            payload = folder / f'{target}.json'
            payload.write_text(json.dumps({'target': target, 'office': str(source), 'pages': pages, 'textSha256': hashlib.sha256('\n'.join(texts).encode()).hexdigest()}), encoding='utf-8')
            subprocess.run([node, '--input-type=module', '-e', NODE, str(payload)], cwd=ROOT, check=True, timeout=30)
            pdf_path.unlink()
    print('Three RHMath-native Office format rendering and receipt checks passed.' if args.native else 'Three independent Office format rendering and receipt checks passed; RHMath generation not tested.')


if __name__ == '__main__':
    main()
