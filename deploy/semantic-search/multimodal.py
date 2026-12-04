"""Fixed local AWQ model boundary, bounded image input and truthful visual probes."""
import base64
import io
import json
import math
import os
import re
import urllib.error
import urllib.request
from PIL import Image, ImageDraw
from repository import PUBLIC_ROOT

MODEL = 'Qwen2.5-VL-7B-Instruct-AWQ'
# The deployment pins both weight hashes and each processor file revision in deployment.json.
REVISION = 'awq-4f75e3de7265-dae4128bbfd2'
ENDPOINT = PUBLIC_ROOT + '/multimodal'
LOCAL_ROOT = 'http://127.0.0.1:8769'
MAX_BODY = 6 * 1024 * 1024


def multimodal_defaults():
    """Stay disabled until installation and a real visual probe have completed."""
    return {'enabled': False, 'endpoint': ENDPOINT, 'model': MODEL}


def validate_config(config):
    """Only the deployed bridge is configurable; disabled drafts may be incomplete."""
    if not isinstance(config, dict) or type(config.get('enabled')) is not bool:
        raise ValueError('多模态大模型配置无效')
    if not all(isinstance(config.get(key, ''), str) for key in ('endpoint', 'model')):
        raise ValueError('多模态大模型地址和名称必须为文字')
    if config['enabled'] and not config.get('model'):
        config = {**config, 'model': MODEL}
    if config['enabled'] and (config.get('endpoint', '').rstrip('/') != ENDPOINT or config.get('model') != MODEL):
        raise ValueError('请输入本项目已部署的多模态大模型地址和名称')
    result = {key: config.get(key, '') for key in ('enabled', 'endpoint', 'model')}
    if 'scenePrompts' in config:
        prompts = config['scenePrompts']
        if not isinstance(prompts, dict) or any(not isinstance(key, str) or not re.fullmatch(r'[1-9][0-9]{0,14}', key) or not isinstance(text, str) or not 1 <= len(text.strip()) <= 3800 or len(text) > 3800 for key, text in prompts.items()):
            raise ValueError('场景提示词须为有效场景ID对应的1至3800字非空文字')
        result['scenePrompts'] = dict(prompts)
    return result


def validate_request(value):
    """Accept one user prompt, with an inline image or separate text-only analysis instructions."""
    if not isinstance(value, dict) or value.get('model') != MODEL or value.get('stream', False) is not False:
        raise ValueError('多模态模型或请求模式无效')
    messages = value.get('messages')
    if not isinstance(messages, list) or len(messages) not in (1, 2) or not all(isinstance(message, dict) for message in messages) or messages[-1].get('role') != 'user':
        raise ValueError('需要一条用户消息')
    content = messages[-1].get('content')
    system = []
    if len(messages) == 2:
        instruction = messages[0].get('content')
        # Keep the new message shape bounded and restricted to text analysis.
        if messages[0].get('role') != 'system' or not isinstance(instruction, str) or not instruction.strip() or len(instruction) > 1024 or not isinstance(content, str):
            raise ValueError('结构分析仅接受一条不超过1024字的系统指令及一条纯文本用户消息')
        system.append({'role': 'system', 'content': instruction})
    if isinstance(content, str): content = [{'type': 'text', 'text': content}]
    if not isinstance(content, list) or not 1 <= len(content) <= 2:
        raise ValueError('仅接受文字及最多一张图片')
    output = []
    for item in content:
        if not isinstance(item, dict): raise ValueError('图文内容格式无效')
        if item.get('type') == 'text':
            text = item.get('text')
            if not isinstance(text, str) or not text.strip() or len(text) > 4000:
                raise ValueError('请输入1至4000字的提示')
            output.append({'type': 'text', 'text': text})
        elif item.get('type') == 'image_url':
            source = item.get('image_url')
            url = source.get('url') if isinstance(source, dict) else None
            if not isinstance(url, str) or not url.startswith(('data:image/jpeg;base64,', 'data:image/png;base64,')) or len(url) > 4_000_000:
                raise ValueError('仅接受有限大小的内联JPEG或PNG图片')
            try:
                raw = base64.b64decode(url.split(',', 1)[1], validate=True)
                with Image.open(io.BytesIO(raw)) as image:
                    if image.format not in ('JPEG', 'PNG') or image.width * image.height > 1_048_576:
                        raise ValueError('图片格式或像素超限')
                    image.verify()
            except (OSError, ValueError, Image.DecompressionBombError) as exc:
                raise ValueError('图片无效或超过1048576像素限制') from exc
            output.append({'type': 'image', 'image': url, 'min_pixels': 56 * 56, 'max_pixels': 768 * 768})
        else:
            raise ValueError('不支持的多模态内容')
    if sum(item['type'] == 'text' for item in output) != 1 or sum(item['type'] == 'image' for item in output) > 1:
        raise ValueError('需要一段文字及最多一张图片')
    tokens, temperature = value.get('max_tokens', 512), value.get('temperature', 0)
    if type(tokens) is not int or not 1 <= tokens <= 4096 or type(temperature) not in (int, float) or not math.isfinite(temperature) or not 0 <= temperature <= 1:
        raise ValueError('多模态生成参数无效')
    return [*system, {'role': 'user', 'content': output}], tokens, temperature


class MultimodalClient:
    """The API only proxies the owned loopback worker, independently of other models."""
    def health(self):
        """A metadata lookup never implies that visual inference has passed."""
        try:
            with urllib.request.urlopen(LOCAL_ROOT + '/health', timeout=3) as response:
                data = json.loads(response.read(8192))
            if data.get('ok') is not True or data.get('model') != MODEL or data.get('revision') != REVISION:
                raise ValueError('多模态模型身份不匹配')
            return {**data, 'ready': True, 'endpoint': ENDPOINT}
        except (urllib.error.URLError, TimeoutError, ValueError, AttributeError):
            return {'ready': False, 'model': MODEL, 'revision': REVISION, 'endpoint': ENDPOINT}

    def complete(self, config, value):
        """Validate both boundaries; missing text, wrong identity and busy workers fail explicitly."""
        config = validate_config(config)
        if not config['enabled']: raise ValueError('多模态大模型未启用')
        validate_request(value)
        payload = json.dumps(value).encode()
        if len(payload) > MAX_BODY: raise ValueError('多模态请求过大')
        request = urllib.request.Request(LOCAL_ROOT + '/v1/chat/completions', payload, {'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(request, timeout=float(os.environ.get('ANNOTATION_MULTIMODAL_TIMEOUT', '600'))) as response:
                raw = response.read(1024 * 1024 + 1)
            if len(raw) > 1024 * 1024: raise ValueError('多模态响应过大')
            data = json.loads(raw)
            text = data['choices'][0]['message']['content']
            if data.get('model') != MODEL or data.get('revision') != REVISION or not isinstance(text, str) or not text.strip():
                raise ValueError('多模态模型身份或返回内容无效')
            return data
        except urllib.error.HTTPError as exc:
            # HTTPError也是URLError，先读取受控worker的原因，避免校验错误冒充连接失败。
            detail = ''
            try:
                error = json.loads(exc.read(8192))
                if isinstance(error, dict) and isinstance(error.get('message'), str):
                    detail = error['message'].strip()
            except (ValueError, OSError):
                detail = ''
            if exc.code in (429, 503):
                raise ValueError('多模态模型繁忙或推理失败：' + (detail or '请稍后重试')) from exc
            raise ValueError(f'多模态请求失败（HTTP {exc.code}）：' + (detail or '模型服务未返回具体原因')) from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            # 连接拒绝和等待耗尽的处置不同，不能再合并为同一提示。
            if isinstance(exc, TimeoutError) or isinstance(getattr(exc, 'reason', None), TimeoutError):
                raise ValueError('多模态生成超时，请稍后重试；本次未返回完整结果') from exc
            raise ValueError('无法连接多模态模型服务，请联系管理员检查进程') from exc
        except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
            raise ValueError('多模态服务响应格式无效') from exc

    def test(self, config):
        """Swap the shapes so a constant text response cannot pass the visual probe."""
        config = validate_config({**config, 'enabled': True})
        for circle_on_left in (True, False):
            image = Image.new('RGB', (448, 224), 'white')
            draw = ImageDraw.Draw(image)
            circle_x, square_x = (48, 272) if circle_on_left else (272, 48)
            draw.ellipse((circle_x, 48, circle_x + 128, 176), fill='black')
            draw.rectangle((square_x, 48, square_x + 128, 176), fill='black')
            encoded = io.BytesIO()
            image.save(encoded, 'PNG')
            value = {'model': config['model'], 'messages': [{'role': 'user', 'content': [
                {'type': 'text', 'text': 'Which black shape is on the left? Answer with one word: circle or square.'},
                {'type': 'image_url', 'image_url': {'url': 'data:image/png;base64,' + base64.b64encode(encoded.getvalue()).decode()}}
            ]}], 'max_tokens': 32, 'temperature': 0}
            result = self.complete(config, value)
            answer = result['choices'][0]['message']['content'].strip().lower().strip(' .。!！')
            expected = ('circle', '圆形', '圆') if circle_on_left else ('square', '方形', '正方形')
            if answer not in expected:
                raise ValueError('多模态服务可连接，但视觉探针回答未通过')
        return {'ok': True, 'model': result['model'], 'revision': result['revision']}
