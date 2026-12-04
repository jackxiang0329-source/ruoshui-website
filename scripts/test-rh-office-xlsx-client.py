"""Independent XLSX client round-trip diagnostics. Requires Node (native mode), openpyxl and LibreOffice.
Default generates RHMath files using locked dependencies; --input-dir checks existing fixtures only.
Nonzero exit on observed client drift, even if original caches are correct. Never rewrite originals.
"""
import argparse
import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
A, U, H = 2**39, 2**-15, 2**-13
NODE = r"""
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {generateLocalOffice} from './cloudflare-rh/src/latex-ai-office-local.js';
const a=2**39,u=2**-15,h=2**-13;
const formula=(values,stress)=>[['metric','value'],...values,
 ['sum',{formula:'SUM(B2:B4)'}],['avg',{formula:'AVERAGE(B2:B4)'}],
 ...(stress?[['first',a],['second',a+h]]:[]),
 ['var',{formula:stress?'VAR(B7:B8)':'VAR(B2:B4)'}],['sd',{formula:stress?'STDEV(B7:B8)':'STDEV(B2:B4)'}]];
for(const stress of [false,true]){
 const sheets=[{name:'Formula',rows:formula(stress?[['large',a],['tiny',u],['minus',-a]]:[['first',2],['second',4],['third',6]],stress)},
 {name:'Data',rows:[['Group','Value'],...(stress?[['A',a],['A',u],['A',-a],['B',12],['B',30]]:[['A',2],['A',4],['B',6]])]}];
 const result=generateLocalOffice('xlsx',{sheets,pivots:[{source:'Data',name:'Pivot',row:1,value:2,aggregation:'sum'}]});
 if(result.evidence?.roundTrip!==true)throw Error('Native ZIP round-trip evidence missing');
 writeFileSync(join(process.argv[1],(stress?'stress':'ordinary')+'.xlsx'),result.bytes);
}
"""


def expected(stress):
    return ({'Formula': {'B2': A, 'B3': U, 'B4': -A, 'B5': U, 'B6': U/3, 'B7': A, 'B8': A+H, 'B9': H*H/2, 'B10': math.sqrt(H*H/2)},
             'Data': {'B2': A, 'B3': U, 'B4': -A, 'B5': 12, 'B6': 30},
             'Pivot': {'B2': U, 'B3': 42, 'B4': 42+U}} if stress else
            {'Formula': {'B2': 2, 'B3': 4, 'B4': 6, 'B5': 12, 'B6': 4, 'B7': 4, 'B8': 2},
             'Data': {'B2': 2, 'B3': 4, 'B4': 6},
             'Pivot': {'B2': 6, 'B3': 6, 'B4': 12}})


def inspect(path, stress):
    problems = []
    with path.open('rb') as f:
        cached = load_workbook(f, data_only=True)
        try:
            if cached.sheetnames != ['Formula', 'Data', 'Pivot']:
                raise ValueError('Unexpected worksheet inventory')
            pivots = cached['Pivot']._pivots
            if len(pivots) != 1 or pivots[0].cache.recordCount != (5 if stress else 3):
                problems.append('Native pivot/cache record count mismatch')
            for sheet, cells in expected(stress).items():
                for address, want in cells.items():
                    got = cached[sheet][address].value
                    # Raw input values and pivot totals must be exact; calculated formula
                    # caches may differ by normal floating-point serialization rounding.
                    formula_cache = sheet == 'Formula' and address in (['B5', 'B6', 'B9', 'B10'] if stress else ['B5', 'B6', 'B7', 'B8'])
                    equal = isinstance(got, (int, float)) and not isinstance(got, bool) and (math.isclose(got, want, rel_tol=1e-12, abs_tol=0) if formula_cache else got == want)
                    if not equal:
                        problems.append(f'{sheet}!{address}: {got!r} != {want!r}')
        finally:
            cached.close()
    with path.open('rb') as f:
        formulas = load_workbook(f, data_only=False)
        try:
            for address, want in {'B5': '=SUM(B2:B4)', 'B6': '=AVERAGE(B2:B4)', ('B9' if stress else 'B7'): '=VAR(B7:B8)' if stress else '=VAR(B2:B4)', ('B10' if stress else 'B8'): '=STDEV(B7:B8)' if stress else '=STDEV(B2:B4)'}.items():
                if formulas['Formula'][address].value != want:
                    problems.append(f'Formula!{address}: formula changed')
        finally:
            formulas.close()
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input-dir', type=Path, help='Read existing ordinary.xlsx and stress.xlsx instead of native generation; not native-generator validation')
    args = parser.parse_args()
    office = shutil.which('libreoffice') or shutil.which('soffice')
    if not office:
        raise RuntimeError('LibreOffice is required')
    report = {'mode': 'existing-fixtures' if args.input_dir else 'native-generator', 'cases': []}
    with tempfile.TemporaryDirectory(prefix='rhmath-xlsx-client-') as folder:
        root = Path(folder)
        inputs = args.input_dir.resolve() if args.input_dir else root
        if not args.input_dir:
            subprocess.run(['node', '--input-type=module', '-e', NODE, str(inputs)], cwd=ROOT, check=True, timeout=60)
        out = root / 'resaved'
        out.mkdir()
        for stress in [False, True]:
            source = inputs / ('stress.xlsx' if stress else 'ordinary.xlsx')
            before = hashlib.sha256(source.read_bytes()).hexdigest()
            original = inspect(source, stress)
            subprocess.run([office, '-env:UserInstallation='+(root/'profile').as_uri(), '--headless', '--convert-to', 'xlsx', '--outdir', str(out), str(source)], check=True, timeout=60, capture_output=True)
            client = inspect(out / source.name, stress)
            if hashlib.sha256(source.read_bytes()).hexdigest() != before:
                raise RuntimeError('Original workbook changed')
            report['cases'].append({'fixture': source.name, 'original_issues': original, 'client_roundtrip_issues': client, 'original_sha256': before})
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return int(any(r['original_issues'] or r['client_roundtrip_issues'] for r in report['cases']))


if __name__ == '__main__':
    raise SystemExit(main())
