"""Fixed model transport and bounded sample gateway for the shared demo environment."""
import base64
import io
import json
import math
import os
import time
import urllib.error
import urllib.request
from PIL import Image, ImageOps
from repository import PUBLIC_ROOT

MODEL = 'Qwen3-VL-Reranker-2B'
REVISION = '4bd860ac4f15ad1897a214615cccc700f8f71818'
WEIGHTS_SHA256 = '466ec01961061e9d7f804b4fb1625fb6f406106cd1567e026096d4736fa9d5b9'
ENDPOINT = PUBLIC_ROOT + '/reranker'
LOCAL_ROOT = 'http://127.0.0.1:8768'
MAX_BODY = 32 * 1024 * 1024


def reranker_defaults():
    """Enabling the service never starts inference without an explicit score request."""
    return {'enabled': True, 'endpoint': ENDPOINT, 'model': MODEL, 'threshold': 0.5}


def validate_threshold(value):
    """None disables filtering; booleans and non-finite scores are not probabilities."""
    if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= 1):
        raise ValueError('重排相关度门槛无效')
    return value


def validate_reranker(config):
    """Validate model settings and require a finite default threshold for saves and tests."""
    if not isinstance(config, dict) or type(config.get('enabled')) is not bool:
        raise ValueError('重排模型配置无效')
    if not all(isinstance(config.get(key, ''), str) for key in ('endpoint', 'model')):
        raise ValueError('重排服务地址和模型必须为文字')
    # An enabled bridge uses its installed model when the draft has no display name.
    if config['enabled'] and not config.get('model'):
        config = {**config, 'model': MODEL}
    # Disabled drafts may be empty; enabled destinations must match the installed bridge.
    if config['enabled'] and (config.get('endpoint', '').rstrip('/') != ENDPOINT or config.get('model') != MODEL):
        raise ValueError('请输入本项目已部署的重排服务地址和模型')
    threshold = config.get('threshold', 0.5)
    if threshold is None:
        raise ValueError('请填写默认重排相关度')
    return {**{key: config.get(key, '') for key in ('enabled', 'endpoint', 'model')},
            'threshold': validate_threshold(threshold)}


def validate_scores(result, ids, model=MODEL, revision=REVISION):
    """Every image must occur once as a finite score or an explicit failure, never silently vanish."""
    if not isinstance(result, dict) or result.get('model') != model or result.get('revision') != revision:
        raise ValueError('重排模型响应版本无效')
    scores, failures = result.get('results'), result.get('failures')
    if not isinstance(scores, list) or not isinstance(failures, list):
        raise ValueError('重排模型响应格式无效')
    # A batch is a strict partition of successes and failures, with no omitted images.
    seen = []
    for item in scores + failures:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str):
            raise ValueError('重排模型响应样本无效')
        seen.append(item['id'])
    if len(seen) != len(set(seen)) or set(seen) != set(ids):
        raise ValueError('重排模型响应样本范围不一致')
    for item in scores:
        # bool is numeric in Python but is not a model probability.
        value = item.get('score')
        if type(value) not in (float, int) or not math.isfinite(value) or not 0 <= value <= 1:
            raise ValueError('重排模型返回无效相关度')
    if any(not isinstance(item.get('reason'), str) or not item['reason'].strip() for item in failures):
        raise ValueError('重排失败项缺少原因')
    return result


class RerankerClient:
    """Use existing urllib and a backend-only timeout instead of adding an SDK."""
    def score(self, config, query, documents):
        """Return verified pair scores; service failures are never replaced with embedding scores."""
        if 'worker' not in config:
            config = {**validate_reranker(config), 'worker': LOCAL_ROOT, 'revision': REVISION}
        if not config['enabled']:
            raise ValueError('重排服务未启用')
        payload = json.dumps({'model': config['model'], 'query': query, 'documents': documents}).encode()
        # Bound the internal transport before buffering or sending a large image batch.
        if len(payload) > MAX_BODY:
            raise ValueError('重排图片批次过大，请减少图片数量')
        request = urllib.request.Request(config['worker'] + '/v1/rerank', payload, {'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(request, timeout=float(os.environ.get('ANNOTATION_RERANK_TIMEOUT', '180'))) as response:
                raw = response.read(1024 * 1024 + 1)
            if len(raw) > 1024 * 1024:
                raise ValueError('重排响应过大')
            return validate_scores(json.loads(raw), [item['id'] for item in documents], config['model'], config['revision'])
        except (urllib.error.URLError, TimeoutError) as exc:
            raise ValueError('重排服务不可用、繁忙或超时，请稍后重试') from exc
        except (KeyError, TypeError, json.JSONDecodeError) as exc:
            raise ValueError('重排模型响应格式无效') from exc

    def check_worker(self, config):
        """Verify the worker reports the exact identity registered for publication."""
        try:
            with urllib.request.urlopen(config['worker'] + '/health', timeout=3) as response:
                data = json.loads(response.read(8192))
            if not isinstance(data, dict) or data.get('ok') is not True or any(
                    data.get(key) != config[key] for key in ('model', 'revision')):
                raise ValueError('重排服务身份不匹配')
            return data
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise ValueError('所选模型服务不可用') from exc

    def health(self):
        """Read worker identity without inference; unavailable workers are explicitly not ready."""
        try:
            with urllib.request.urlopen(LOCAL_ROOT + '/health', timeout=3) as response:
                data = json.loads(response.read(8192))
            if data.get('model') != MODEL or data.get('revision') != REVISION or data.get('ok') is not True:
                raise ValueError('重排服务身份不匹配')
            return {**data, 'ready': True, 'endpoint': ENDPOINT, 'protocol': 'platform-reranker-v1'}
        except (urllib.error.URLError, TimeoutError, ValueError, AttributeError):
            return {'ready': False, 'model': MODEL, 'revision': REVISION, 'endpoint': ENDPOINT,
                    'protocol': 'platform-reranker-v1', 'message': '重排服务尚未就绪'}

    def test(self, config):
        """Perform real image-text inference, independent from the model's health endpoint."""
        image = io.BytesIO()
        Image.new('RGB', (64, 64), 'red').save(image, 'JPEG')
        document = {'id': 'connection-probe', 'image': 'data:image/jpeg;base64,' + base64.b64encode(image.getvalue()).decode()}
        result = self.score({**config, 'enabled': True}, '一张纯红色图片', [document])
        if not result['results']:
            raise ValueError('重排模型未完成真实图文评分')
        return {'ok': True, 'model': MODEL, 'revision': REVISION, 'score': result['results'][0]['score']}


class RerankerGateway:
    """Read only registered sample objects; this phase does not mutate search history or rankings."""
    def __init__(self, service):
        """Persist missing defaults without replacing an existing connection or threshold."""
        self.service = service
        self.client = RerankerClient()
        # Existing installations gain the required default without overwriting a saved value.
        if service.repo.state()['settings'].get('reranker', {}).get('threshold') is None:
            service.repo.change(lambda state: state['settings'].setdefault('reranker', reranker_defaults()).update(threshold=0.5))

    def score(self, value, config=None):
        """Prepare bounded JPEGs, score available images and preserve per-image storage failures."""
        query, ids = value.get('query'), value.get('sampleIds')
        if not isinstance(query, str) or not 1 <= len(query.strip()) <= 1000:
            raise ValueError('请输入1至1000字的重排查询')
        if not isinstance(ids, list) or not 1 <= len(ids) <= 100 or any(not isinstance(i, str) for i in ids) or len(set(ids)) != len(ids):
            raise ValueError('重排样本必须为1至100个不重复的样本ID')
        config = config if config is not None else self.service.repo.state()['settings']['reranker']
        if 'worker' not in config:
            config = validate_reranker(config)
        if not config['enabled']:
            raise ValueError('重排服务未启用')
        # Validate the complete sample set before reading any storage object.
        images = [self.service.image(sample_id) for sample_id in ids]
        documents, failures = [], []
        start = time.monotonic()
        for image in images:
            if config.get('input') == 'text':
                documents.append({'id': image['id'], 'text': config['captions'][image['id']]})
                continue
            try:
                raw = self.service.storage.get(image['objectKey'])
                if len(raw) > 100 * 1024 * 1024:
                    raise ValueError('原图超过100MiB')
                with Image.open(io.BytesIO(raw)) as source:
                    if source.width * source.height > 16_000_000:
                        raise ValueError('原图像素超出本轮限制')
                    # Match displayed orientation and shrink transport without rewriting original files.
                    prepared = ImageOps.exif_transpose(source).convert('RGB')
                    prepared.thumbnail((1024, 1024))
                    output = io.BytesIO()
                    prepared.save(output, 'JPEG', quality=90)
                documents.append({'id': image['id'], 'image': 'data:image/jpeg;base64,' + base64.b64encode(output.getvalue()).decode()})
            except (OSError, ValueError, KeyError, Image.DecompressionBombError):
                failures.append({'sampleId': image['id'], 'reason': '原图不可用或超出处理限制'})
        # Storage failures remain explicit; an empty usable batch must not invoke the GPU.
        try:
            result = self.client.score(config, query.strip(), documents) if documents else {'results': [], 'failures': []}
        except ValueError as exc:
            if 'workflowVersionId' not in config:
                raise
            # Distinguish model request failures from samples skipped before transport.
            result = {'results': [], 'failures': [{'id': item['id'], 'reason': str(exc)} for item in documents],
                      'model': config['model'], 'revision': config['revision']}
        if documents:
            validate_scores(result, [item['id'] for item in documents], config['model'], config.get('revision', REVISION))
        scores = [{'sampleId': item['id'], 'rerankScore': item['score']} for item in result['results']]
        failures.extend({'sampleId': item['id'], 'reason': item['reason']} for item in result['failures'])
        scores.sort(key=lambda item: (-item['rerankScore'], item['sampleId']))
        return {'model': config.get('model') or MODEL, 'revision': config.get('revision', REVISION),
                'sent': len(documents), 'requested': len(ids), 'succeeded': len(scores),
                'failed': len(failures), 'results': scores, 'failures': failures,
                'elapsedMs': round((time.monotonic() - start) * 1000)}
