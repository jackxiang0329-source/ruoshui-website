#!/usr/bin/env python3
"""Inspect an ElegantBook ZIP without extraction or executing its contents."""
import argparse
import hashlib
import json
import os
import re
import stat
import subprocess
import zipfile
from pathlib import Path, PurePosixPath

MAX_ZIP = 16 * 1024 * 1024
MAX_TOTAL = 32 * 1024 * 1024
MAX_MEMBER = 8 * 1024 * 1024
REQUIRED = {'elegantbook.cls', 'elegantbook-cn.tex', 'elegantbook-en.tex', 'reference.bib', 'README.md'}


def inspect_archive(path, manifest):
    path = Path(path)
    # Limit the actual read even if the file changes between stat and open.
    with path.open('rb') as handle:
        if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
            raise ValueError('Expected regular archive file')
        raw = handle.read(MAX_ZIP + 1)
    if not 0 < len(raw) <= MAX_ZIP:
        raise ValueError('Archive exceeds size limit')
    import io
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        if not 1 <= len(entries) <= 128 or sum(i.file_size for i in entries) > MAX_TOTAL:
            raise ValueError('Archive exceeds entry or expansion limit')
        seen, files, directories = set(), {}, set()
        for info in entries:
            name = info.orig_filename
            parts = PurePosixPath(name).parts
            mode = info.external_attr >> 16
            if (not parts or name.startswith('/') or '\\' in name or '\x00' in name
                    or any(p in ('.', '..') for p in name.rstrip('/').split('/'))
                    or ':' in name or name.rstrip('/') != '/'.join(parts)
                    or name.rstrip('/').casefold() in seen
                    or stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR)
                    or info.flag_bits & 1 or info.file_size > MAX_MEMBER):
                raise ValueError('Unsafe or duplicate archive member')
            seen.add(name.rstrip('/').casefold())
            if info.is_dir():
                if info.file_size or stat.S_IFMT(mode) not in (0, stat.S_IFDIR):
                    raise ValueError('Invalid directory member')
                directories.add(name.rstrip('/').casefold())
            else:
                if stat.S_IFMT(mode) == stat.S_IFDIR:
                    raise ValueError('Directory disguised as file')
                files[name] = archive.read(info)
        file_names = {n.casefold() for n in files}
        for name in file_names | directories:
            if any(str(p) in file_names for p in PurePosixPath(name).parents if str(p) != '.'):
                raise ValueError('File/directory hierarchy collision')
        classes = [n for n in files if PurePosixPath(n).name == 'elegantbook.cls']
        if len(classes) != 1:
            raise ValueError('Expected exactly one ElegantBook class')
        prefix = classes[0][:-len('elegantbook.cls')]
        if any(not n.startswith(prefix) for n in files):
            raise ValueError('Archive contains files outside template root')
        missing = sorted(n for n in REQUIRED if prefix + n not in files)
        if missing:
            raise ValueError('Missing template files: ' + ', '.join(missing))
        licenses = [n for n in files if n.startswith(prefix) and n[len(prefix):].lower() == 'license']
        if len(licenses) != 1 or b'LPPL Version 1.3c' not in files[licenses[0]]:
            raise ValueError('Expected LPPL 1.3c license document')
        cls = files[classes[0]]
        match = re.search(rb'\\ProvidesClass\{elegantbook\}\[([^\]\r\n]{1,120})\]', cls)
        if not match:
            raise ValueError('Missing ElegantBook class version declaration')
        pin = next(p for p in manifest['templates'] if p['name'] == 'ElegantBook')
        blob = hashlib.sha1(b'blob ' + str(len(cls)).encode() + b'\0' + cls).hexdigest()
        return {'schema': 1, 'archiveSha256': hashlib.sha256(raw).hexdigest(),
                'archiveBytes': len(raw), 'members': len(files), 'classDeclaration': match[1].decode('ascii'),
                'classSha256': hashlib.sha256(cls).hexdigest(), 'classBlob': blob,
                'pinnedClassBlob': pin['classBlob'], 'matchesPinnedClass': blob == pin['classBlob'],
                'requiredXeResources': ['ctexbook.cls', 'FandolSong-Regular.otf', *pin['requiredXeFonts']],
                'resourceBasis': 'Pinned ElegantBook reference requirements; not a complete dependency audit of the uploaded variant.',
                'scope': 'Archive integrity and pinned identity only; not a compilation or source safety certification.'}


def native_resources(names):
    missing = []
    for name in names:
        result = subprocess.run(['kpsewhich', name], capture_output=True, text=True, timeout=10)
        if result.returncode or not result.stdout.strip():
            missing.append(name)
    return {'missingKpsewhichResources': missing, 'scope': 'Lookup only; not a native or WASM font load test.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive')
    parser.add_argument('--manifest', type=Path, default=Path(__file__).with_name('elegant-versions.json'))
    parser.add_argument('--native', action='store_true')
    args = parser.parse_args()
    report = inspect_archive(args.archive, json.loads(args.manifest.read_text(encoding='utf-8')))
    if args.native:
        report['nativeLookup'] = native_resources(report['requiredXeResources'])
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
