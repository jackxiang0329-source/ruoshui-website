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

    def test_bad_encoding(self):
        stream = self.existing(ContentEncoding='gzip')
        with self.assertRaisesRegex(RuntimeError, '身份不符'):
            self.install()
        self.assertTrue(stream.closed)

    def test_audit_distinguishes_missing_and_verified(self):
        self.missing()
        other = {**ROW, 'name': 'busytex.js', 'key': 'fixture-release/' + SHA + '/busytex.js'}
        stream = io.BytesIO(DATA)
        self.stub.add_response('get_object', dict(Body=stream, ContentLength=len(DATA),
            ContentType=other['contentType'], Metadata=other['customMetadata'],
            ResponseMetadata={'HTTPStatusCode': 200}), dict(Bucket=BUCKET, Key=other['key']))
        self.assertEqual(m.audit_objects(self.client, BUCKET, {'objects': [ROW, other]}),
                         {'verified': [other['name']], 'missing': [ROW['name']]})
        self.assertTrue(stream.closed)

    def test_preflight_corrupt_later_key_blocks_all_writes(self):
        self.missing()
        other = {**ROW, 'name': 'busytex.js', 'key': 'fixture-release/' + SHA + '/busytex.js'}
        stream = io.BytesIO(b'x' * len(DATA))
        self.stub.add_response('get_object', dict(Body=stream, ContentLength=len(DATA),
            ContentType=other['contentType'], Metadata=other['customMetadata'],
            ResponseMetadata={'HTTPStatusCode': 200}), dict(Bucket=BUCKET, Key=other['key']))
        with self.assertRaisesRegex(RuntimeError, '摘要不符'):
            m.install_plan(self.client, BUCKET, self.directory, {'objects': [ROW, other]})
        self.assertTrue(stream.closed)

    def test_batch_final_missing_after_immediate_readback(self):
        self.missing()
        self.missing()
        self.stub.add_response('put_object', {}, PUT)
        self.existing()
        self.missing()
        with self.assertRaisesRegex(RuntimeError, '资源缺失'):
            m.install_plan(self.client, BUCKET, self.directory, {'objects': [ROW]})

    def test_batch_existing_rechecked_before_and_after(self):
        for _ in range(3):
            self.existing()
        self.assertEqual(m.install_plan(self.client, BUCKET, self.directory, {'objects': [ROW]}), 1)

    def test_batch_duplicate_name_or_key_prevents_io(self):
        for rows in ([], [ROW, ROW], [ROW, {**ROW, 'key': 'other'}],
                     [ROW, {**ROW, 'name': 'other'}]):
            with self.assertRaisesRegex(RuntimeError, '为空或重复'):
                m.install_plan(self.client, BUCKET, self.directory, {'objects': rows})

    def test_complete_read_only_pass(self):
        first = self.existing()
        other = {**ROW, 'name': 'busytex.js', 'key': 'fixture-release/' + SHA + '/busytex.js'}
        second = io.BytesIO(DATA)
        self.stub.add_response('get_object', dict(Body=second, ContentLength=len(DATA),
            ContentType=other['contentType'], Metadata=other['customMetadata'],
            ResponseMetadata={'HTTPStatusCode': 200}), dict(Bucket=BUCKET, Key=other['key']))
        self.assertEqual(m.verify_remote_plan(self.client, BUCKET, {'objects': [ROW, other]}), 2)
        self.assertTrue(first.closed and second.closed)

    def test_complete_read_only_missing(self):
        self.missing()
        with self.assertRaisesRegex(RuntimeError, '资源缺失'):
            m.verify_remote_plan(self.client, BUCKET, {'objects': [ROW]})

    def test_complete_read_only_corrupt(self):
        stream = self.existing(b'x' * len(DATA))
        with self.assertRaisesRegex(RuntimeError, '摘要不符'):
            m.verify_remote_plan(self.client, BUCKET, {'objects': [ROW]})
        self.assertTrue(stream.closed)

    def test_complete_read_only_invalid_plan(self):
        for rows in ([], [ROW, ROW]):
            with self.assertRaisesRegex(RuntimeError, '为空或重复'):
                m.verify_remote_plan(self.client, BUCKET, {'objects': rows})


if __name__ == '__main__':
    unittest.main(verbosity=2)
