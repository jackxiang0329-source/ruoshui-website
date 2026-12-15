"""真实 botocore 请求契约，模拟 R2 响应；不使用网络或真实凭据。"""
import base64
import hashlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest

import boto3
from botocore.config import Config
from botocore.stub import ANY, Stubber

spec = importlib.util.spec_from_file_location('installer', Path(__file__).with_name('install-rh-unified-r2.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
DATA = b'fixed test payload'
SHA = hashlib.sha256(DATA).hexdigest()
BUCKET = 'fixture-runtime'
ROW = dict(name='busytex.wasm', key='fixture-release/' + SHA + '/busytex.wasm', bytes=len(DATA), sha256=SHA,
           contentType='application/wasm', customMetadata={'sha256': SHA, 'release': 'fixture-release'})
GET = dict(Bucket=BUCKET, Key=ROW['key'])
PUT = dict(**GET, Body=ANY, ContentLength=len(DATA), ContentType=ROW['contentType'], Metadata=ROW['customMetadata'],
           ContentMD5=base64.b64encode(hashlib.md5(DATA, usedforsecurity=False).digest()).decode(), IfNoneMatch='*')


class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.client = boto3.client('s3', endpoint_url='https://example.invalid', region_name='auto',
                                   aws_access_key_id='fixture', aws_secret_access_key='fixture',
                                   config=Config(retries={'total_max_attempts': 1}))
        self.stub = Stubber(self.client)
        self.stub.activate()
        self.tmp = tempfile.TemporaryDirectory()
        self.directory = Path(self.tmp.name).resolve()
        (self.directory / ROW['name']).write_bytes(DATA)

    def tearDown(self):
        self.stub.assert_no_pending_responses()
        self.stub.deactivate()
        self.client.close()
        self.tmp.cleanup()

    def missing(self):
        self.stub.add_client_error('get_object', 'NoSuchKey', http_status_code=404, expected_params=GET)

    def existing(self, data=DATA, **kwargs):
        stream = io.BytesIO(data)
        result = dict(Body=stream, ContentLength=len(DATA), ContentType=ROW['contentType'],
                      Metadata=ROW['customMetadata'], ResponseMetadata={'HTTPStatusCode': 200})
        result.update(kwargs)
        self.stub.add_response('get_object', result, GET)
        return stream

    def install(self):
        return m.install_object(self.client, BUCKET, self.directory, ROW)

    def test_create_once(self):
        self.missing()
        self.stub.add_response('put_object', {}, PUT)
        stream = self.existing()
        self.assertEqual(self.install(), 'created-verified')
        self.assertTrue(stream.closed)

    def test_existing(self):
        stream = self.existing()
        self.assertEqual(self.install(), 'existing-verified')
        self.assertTrue(stream.closed)

    def test_concurrent_creation(self):
        self.missing()
        self.stub.add_client_error('put_object', 'PreconditionFailed', http_status_code=412, expected_params=PUT)
        self.existing()
        self.assertEqual(self.install(), 'write-unconfirmed-verified')

    def test_ambiguous_write(self):
        self.missing()
        self.stub.add_client_error('put_object', 'InternalError', http_status_code=500, expected_params=PUT)
        self.existing()
        self.assertEqual(self.install(), 'write-unconfirmed-verified')

    def test_missing_after_write(self):
        self.missing()
        self.stub.add_response('put_object', {}, PUT)
        self.missing()
        with self.assertRaisesRegex(RuntimeError, '不可确认'):
            self.install()

    def test_wrong_hash(self):
        stream = self.existing(b'x' * len(DATA))
        with self.assertRaisesRegex(RuntimeError, '摘要不符'):
            self.install()
        self.assertTrue(stream.closed)

    def test_wrong_metadata(self):
        stream = self.existing(Metadata={'release': 'other'})
        with self.assertRaisesRegex(RuntimeError, '身份不符'):
            self.install()
        self.assertTrue(stream.closed)

    def test_truncated(self):
        stream = self.existing(DATA[:-1])
        with self.assertRaisesRegex(RuntimeError, '摘要不符'):
            self.install()
        self.assertTrue(stream.closed)

    def test_oversize(self):
        stream = self.existing(DATA + b'x')
        with self.assertRaisesRegex(RuntimeError, '超限'):
            self.install()
        self.assertTrue(stream.closed)

    def test_forbidden(self):
        self.stub.add_client_error('get_object', 'AccessDenied', http_status_code=403, expected_params=GET)
        with self.assertRaisesRegex(RuntimeError, '读取失败'):
            self.install()

    def test_no_bucket(self):
        self.stub.add_client_error('get_object', 'NoSuchBucket', http_status_code=404, expected_params=GET)
        with self.assertRaisesRegex(RuntimeError, '读取失败'):
            self.install()

    def test_local_changed(self):
        self.missing()
        (self.directory / ROW['name']).write_bytes(b'x' * len(DATA))
        with self.assertRaisesRegex(RuntimeError, '发生变化'):
            self.install()

    def test_symlink(self):
        self.missing()
        path = self.directory / ROW['name']
        path.rename(self.directory / 'target')
        path.symlink_to(self.directory / 'target')
        with self.assertRaisesRegex(RuntimeError, '路径异常'):
            self.install()

    def test_read_only_audit_missing(self):
        self.missing()
        self.assertEqual(m.audit_objects(self.client, BUCKET, [ROW]),
                         {'verified': [], 'missing': [ROW['name']]})

    def test_read_only_audit_existing(self):
        stream = self.existing()
        self.assertEqual(m.audit_objects(self.client, BUCKET, [ROW]),
                         {'verified': [ROW['name']], 'missing': []})
        self.assertTrue(stream.closed)

    def test_preflight_blocks_all_writes(self):
        self.missing()
        other = dict(ROW, name='busytex.js', key='fixture-release/other/busytex.js')
        stream = io.BytesIO(b'x' * len(DATA))
        self.stub.add_response('get_object', dict(Body=stream, ContentLength=len(DATA),
            ContentType=ROW['contentType'], Metadata=ROW['customMetadata'],
            ResponseMetadata={'HTTPStatusCode': 200}), dict(Bucket=BUCKET, Key=other['key']))
        with self.assertRaisesRegex(RuntimeError, '摘要不符'):
            m.install_plan(self.client, BUCKET, self.directory, [ROW, other])
        self.assertTrue(stream.closed)

    def test_final_readback_required(self):
        self.missing()  # whole-plan preflight
        self.missing()  # immediate pre-PUT check
        self.stub.add_response('put_object', {}, PUT)
        self.existing()  # immediate readback
        self.missing()  # independent final audit
        with self.assertRaisesRegex(RuntimeError, '最终读回'):
            m.install_plan(self.client, BUCKET, self.directory, [ROW])

    def test_final_readback_pass(self):
        self.existing()
        self.existing()
        self.existing()
        self.assertEqual(m.install_plan(self.client, BUCKET, self.directory, [ROW]),
                         {'verified': [ROW['name']], 'missing': []})

    def test_bad_encoding(self):
        stream = self.existing(ContentEncoding='gzip')
        with self.assertRaisesRegex(RuntimeError, '身份不符'):
            self.install()
        self.assertTrue(stream.closed)


if __name__ == '__main__':
    unittest.main(verbosity=2)
