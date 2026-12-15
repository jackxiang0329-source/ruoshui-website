"""受信发布环境使用的固定资源安装器；默认仅本地核验，不自动启用站点。"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

from botocore.exceptions import ClientError

ROOT = Path(__file__).resolve().parent.parent
CHUNK = 1024 * 1024


def verified_plan(directory):
    # 唯一资源清单由仓库现有固定版本校验器生成，不接受外部 JSON 计划。
    with tempfile.TemporaryDirectory() as tmp:
        plan = Path(tmp) / 'plan.json'
        subprocess.run(['node', str(ROOT / 'scripts/stage-rh-unified-assets.mjs'), str(directory), str(plan)],
                       check=True, timeout=180, stdout=subprocess.DEVNULL)
        return json.loads(plan.read_text(encoding='utf-8'))


def read_verified(client, bucket, row):
    try:
        result = client.get_object(Bucket=bucket, Key=row['key'])
    except ClientError as error:
        if error.response.get('ResponseMetadata', {}).get('HTTPStatusCode') == 404 and error.response.get('Error', {}).get('Code') in ('NoSuchKey', '404'):
            return False
        raise RuntimeError('对象读取失败') from None
    stream = result['Body']
    try:
        if (result.get('ContentLength') != row['bytes'] or result.get('ContentType') != row['contentType']
                or result.get('Metadata') != row['customMetadata'] or result.get('ContentEncoding') not in (None, 'identity')
                or result.get('ContentRange') is not None or result.get('ResponseMetadata', {}).get('HTTPStatusCode') != 200):
            raise RuntimeError('现有对象身份不符，拒绝覆盖')
        digest = hashlib.sha256()
        size = 0
        while chunk := stream.read(CHUNK):
            size += len(chunk)
            if size > row['bytes']:
                raise RuntimeError('对象读回超限')
            digest.update(chunk)
        if size != row['bytes'] or digest.hexdigest() != row['sha256']:
            raise RuntimeError('对象完整摘要不符，拒绝覆盖')
        return True
    finally:
        stream.close()


def install_object(client, bucket, directory, row):
    if read_verified(client, bucket, row):
        return 'existing-verified'
    # 同一文件句柄重新核对 SHA-256，Content-MD5 保护传输中实际字节。
    path = directory / row['name']
    if path.is_symlink() or path.resolve().parent != directory:
        raise RuntimeError('本地资源路径异常')
    with path.open('rb') as source:
        sha, md5, size = hashlib.sha256(), hashlib.md5(usedforsecurity=False), 0
        while chunk := source.read(CHUNK):
            size += len(chunk)
            if size > row['bytes']:
                raise RuntimeError('本地资源发生变化')
            sha.update(chunk)
            md5.update(chunk)
        if size != row['bytes'] or sha.hexdigest() != row['sha256']:
            raise RuntimeError('本地资源发生变化')
        source.seek(0)
        write_status = 'created-verified'
        try:
            client.put_object(Bucket=bucket, Key=row['key'], Body=source, ContentLength=size,
                              ContentType=row['contentType'], Metadata=row['customMetadata'],
                              ContentMD5=base64.b64encode(md5.digest()).decode('ascii'), IfNoneMatch='*')
        except Exception:
            # 包括并发创建冲突和传输结果不明确；不得重写，必须重新读取实际字节。
            write_status = 'write-unconfirmed-verified'
    if not read_verified(client, bucket, row):
        raise RuntimeError('写入后对象不可确认，停止安装')
    return write_status


def audit_objects(client, bucket, rows):
    """只读核验全部固定对象；缺失与损坏严格区分，不进行写入。"""
    verified = []
    missing = []
    for row in rows:
        if read_verified(client, bucket, row):
            verified.append(row['name'])
        else:
            missing.append(row['name'])
    return {'verified': verified, 'missing': missing}


def install_plan(client, bucket, directory, rows):
    # 在任何 PUT 前检查整个目标集合。已有损坏对象不得导致部分新写入。
    audit_objects(client, bucket, rows)
    for row in rows:
        # 再检查该对象，防止预检与写入间的并发变更。
        result = install_object(client, bucket, directory, row)
        print('PASS:', row['name'], row['bytes'], result, flush=True)
    # 独立完整读回，避免逐对象成功被误称为整批最终成功。
    final = audit_objects(client, bucket, rows)
    if final['missing']:
        raise RuntimeError('整批最终读回存在缺失对象')
    return final


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--apply', action='store_true')
    mode.add_argument('--audit', action='store_true', help='只读远程完整字节核验，不写入对象')
    args = parser.parse_args()
    directory = args.directory.resolve(strict=True)
    plan = verified_plan(directory)
    if not (args.apply or args.audit):
        print(json.dumps(plan, ensure_ascii=False))
        return
    account = os.environ.get('RHMATH_R2_ACCOUNT', '')
    bucket = os.environ.get('RHMATH_R2_BUCKET', '')
    access = os.environ.get('RHMATH_R2_ACCESS_KEY', '')
    secret = os.environ.get('RHMATH_R2_SECRET_KEY', '')
    if (not re.fullmatch('[0-9a-f]{32}', account) or not re.fullmatch('[a-z0-9][a-z0-9-]{1,61}[a-z0-9]', bucket)
            or not access or not secret or os.environ.get('RHMATH_R2_CONFIRM') != plan['release'] + ':' + bucket):
        raise RuntimeError('缺少明确账户、独立桶、受限凭据或版本确认')
    import boto3
    from botocore.config import Config
    client = boto3.client('s3', endpoint_url='https://' + account + '.r2.cloudflarestorage.com',
                          region_name='auto', aws_access_key_id=access, aws_secret_access_key=secret,
                          config=Config(signature_version='s3v4', connect_timeout=15, read_timeout=120,
                                        retries={'total_max_attempts': 1}, s3={'addressing_style': 'path'},
                                        request_checksum_calculation='when_required', response_checksum_validation='when_required'))
    try:
        if args.audit:
            report = audit_objects(client, bucket, plan['objects'])
            print(json.dumps({'scope': 'remote-read-only', 'release': plan['release'], **report}, ensure_ascii=False))
            if report['missing']:
                raise RuntimeError('只读审计发现缺失对象')
        else:
            install_plan(client, bucket, directory, plan['objects'])
    finally:
        client.close()
    print('全部固定对象读回通过；未修改绑定、默认引擎或站点。')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        raise SystemExit('安装未完成：检查本地固定资源、专用桶及凭据；禁止覆盖，已写对象保留。') from None
