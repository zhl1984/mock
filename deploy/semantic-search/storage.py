"""Minimal S3 SigV4 client using the installed Python standard library."""
import hashlib
import hmac
import os
import uuid
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import quote, urlencode, urlsplit

class S3Storage:
    """Credentials stay server-side; callers cannot select arbitrary hosts."""
    def __init__(self):
        self.endpoint = os.environ['ANNOTATION_S3_ENDPOINT'].rstrip('/')
        self.bucket = os.environ.get('ANNOTATION_S3_BUCKET', 'annotation-images')
        self.access = os.environ['ANNOTATION_S3_ACCESS_KEY']
        self.secret = os.environ['ANNOTATION_S3_SECRET_KEY']
    def request(self, method, key='', content=b'', query=None, mime='application/octet-stream'):
        """Sign exactly the canonical request sent to the preconfigured MinIO."""
        now = datetime.now(timezone.utc)
        stamp, day = now.strftime('%Y%m%dT%H%M%SZ'), now.strftime('%Y%m%d')
        path = '/' + quote(self.bucket + ('/' + key if key else ''), safe='/~')
        params = urlencode(sorted((query or {}).items()), quote_via=quote)
        digest = hashlib.sha256(content).hexdigest()
        host = urlsplit(self.endpoint).netloc
        canonical_headers = f'host:{host}\nx-amz-content-sha256:{digest}\nx-amz-date:{stamp}\n'
        signed = 'host;x-amz-content-sha256;x-amz-date'
        canonical = '\n'.join([method, path, params, canonical_headers, signed, digest])
        scope = f'{day}/us-east-1/s3/aws4_request'
        to_sign = f'AWS4-HMAC-SHA256\n{stamp}\n{scope}\n{hashlib.sha256(canonical.encode()).hexdigest()}'
        key_bytes = ('AWS4' + self.secret).encode()
        for part in [day, 'us-east-1', 's3', 'aws4_request']:
            key_bytes = hmac.new(key_bytes, part.encode(), hashlib.sha256).digest()
        signature = hmac.new(key_bytes, to_sign.encode(), hashlib.sha256).hexdigest()
        headers = {'x-amz-date': stamp, 'x-amz-content-sha256': digest,
                   'Authorization': f'AWS4-HMAC-SHA256 Credential={self.access}/{scope}, SignedHeaders={signed}, Signature={signature}',
                   'Content-Type': mime}
        url = self.endpoint + path + ('?' + params if params else '')
        req = urllib.request.Request(url, data=content if method == 'PUT' else None, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=60) as response: return response.read()
    def ensure_bucket(self):
        """Only create this project's bucket; never modify other MinIO instances."""
        try: self.request('HEAD')
        except urllib.error.HTTPError as exc:
            if exc.code != 404: raise
            self.request('PUT')
    def put(self, key, content, mime): self.request('PUT', key, content, mime=mime)
    def get(self, key): return self.request('GET', key)
    def delete(self, key): self.request('DELETE', key)
    def list(self, prefix):
        """Follow S3 continuation tokens so import counts do not silently truncate."""
        result, token = [], None
        while True:
            params = {'list-type': '2', 'prefix': prefix}
            if token: params['continuation-token'] = token
            root = ET.fromstring(self.request('GET', query=params))
            ns = {'s': 'http://s3.amazonaws.com/doc/2006-03-01/'}
            result.extend(node.text for node in root.findall('s:Contents/s:Key', ns))
            token = root.findtext('s:NextContinuationToken', namespaces=ns)
            if not token: return result
    def test(self):
        """Verify write/read/delete, with an isolated probe that never touches samples."""
        key, payload = f'.connection-test/{uuid.uuid4().hex}', os.urandom(32)
        self.put(key, payload, 'application/octet-stream')
        try:
            if self.get(key) != payload: raise ValueError('存储回读内容不一致')
        finally: self.delete(key)
        return {'ok': True, 'provider': 'MinIO / S3', 'bucket': self.bucket, 'operations': ['put','get','delete']}
