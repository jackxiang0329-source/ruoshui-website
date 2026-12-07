#!/usr/bin/env python3
"""Dependency-free tests for the read-only ElegantBook ZIP audit."""
import hashlib
import importlib.util
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('audit_elegant', Path(__file__).with_name('audit-elegant-archive.py'))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
CLS = b'\\ProvidesClass{elegantbook}[2026/05/01 v4.7 ElegantBook document class]\n'
BLOB = hashlib.sha1(b'blob ' + str(len(CLS)).encode() + b'\0' + CLS).hexdigest()
MANIFEST = {'templates': [{'name': 'ElegantBook', 'classBlob': BLOB, 'requiredXeFonts': ['texgyreheros-regular.otf']}]}


class ArchiveAudit(unittest.TestCase):
    def build(self, root, cls=CLS, extra=()):
        path = Path(root) / 'fixture.zip'
        with zipfile.ZipFile(path, 'w') as z:
            for name in audit.REQUIRED:
                z.writestr('elegantbook/' + name, cls if name.endswith('.cls') else b'fixture')
            z.writestr('elegantbook/LICENSE', 'LPPL Version 1.3c')
            for name, data in extra:
                z.writestr(name, data)
        return path

    def test_identity(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.build(root)
            result = audit.inspect_archive(path, MANIFEST)
            self.assertTrue(result['matchesPinnedClass'])
            self.assertEqual(result['archiveSha256'], hashlib.sha256(path.read_bytes()).hexdigest())
            path = self.build(root, CLS + b'% different\n')
            self.assertFalse(audit.inspect_archive(path, MANIFEST)['matchesPinnedClass'])

    def test_paths_and_duplicates(self):
        with tempfile.TemporaryDirectory() as root, warnings.catch_warnings():
            warnings.simplefilter('ignore', UserWarning)
            for name in ['../evil', '/absolute', 'elegantbook/../evil', 'elegantbook\\evil', 'elegantbook/README.md', 'elegantbook/readme.MD', 'other/file', 'elegantbook/README.md/child', 'elegantbook/readme.md/child']:
                with self.subTest(name=name), self.assertRaises(ValueError):
                    audit.inspect_archive(self.build(root, extra=[(name, b'bad')]), MANIFEST)

    def test_limits_and_member_types(self):
        import stat
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as root:
            path = self.build(root)
            with patch.object(audit, 'MAX_ZIP', 1):
                with self.assertRaises(ValueError):
                    audit.inspect_archive(path, MANIFEST)
            with patch.object(audit, 'MAX_TOTAL', 1):
                with self.assertRaises(ValueError):
                    audit.inspect_archive(path, MANIFEST)
            with patch.object(audit, 'MAX_MEMBER', 1):
                with self.assertRaises(ValueError):
                    audit.inspect_archive(path, MANIFEST)
            link = zipfile.ZipInfo('elegantbook/link')
            link.create_system = 3
            link.external_attr = (stat.S_IFLNK | 0o777) << 16
            with self.assertRaises(ValueError):
                audit.inspect_archive(self.build(root, extra=[(link, b'target')]), MANIFEST)

    def test_missing_files(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / 'empty.zip'
            with zipfile.ZipFile(path, 'w') as z:
                z.writestr('elegantbook.cls', CLS)
            with self.assertRaises(ValueError):
                audit.inspect_archive(path, MANIFEST)


if __name__ == '__main__':
    unittest.main()
