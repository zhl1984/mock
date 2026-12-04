"""Loopback-only visual generation worker using the deployment's existing CUDA libraries."""
import base64
import io
import json
import os
import threading
from pathlib import Path
from PIL import Image
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from generation import MODEL

REVISION = '89644892e4d85e24eaac8bacfd4f463576704203'


def validate_request(payload):
    """Only bounded inline images/text are accepted; the model never downloads caller URLs."""
    if not isinstance(payload, dict) or payload.get('model') != MODEL:
        raise ValueError('生成模型不匹配')
    messages = payload.get('messages')
    if not isinstance(messages, list) or len(messages) != 1 or not isinstance(messages[0], dict) or messages[0].get('role') != 'user':
        raise ValueError('仅接受一条用户请求')
    content = messages[0].get('content')
    if not isinstance(content, list) or not 1 <= len(content) <= 9:
        raise ValueError('图文内容数量无效')
    output = []
    for item in content:
        if not isinstance(item, dict):
            raise ValueError('图文内容格式无效')
        if item.get('type') == 'text':
            text = item.get('text')
            if not isinstance(text, str) or not 1 <= len(text) <= 8000:
                raise ValueError('生成提示长度无效')
            output.append({'type': 'text', 'text': text})
        elif item.get('type') == 'image_url':
            image_url = item.get('image_url')
            url = image_url.get('url', '') if isinstance(image_url, dict) else ''
            if not isinstance(url, str) or not url.startswith(('data:image/jpeg;base64,', 'data:image/png;base64,')) or len(url) > 4_000_000:
                raise ValueError('仅接受有限大小的内联图片')
            try:
                raw = base64.b64decode(url.split(',', 1)[1], validate=True)
                with Image.open(io.BytesIO(raw)) as source:
                    if source.width * source.height > 1_048_576:
                        raise ValueError('图片尺寸超过1048576像素限制')
                    source.verify()
            except (OSError, ValueError) as exc:
                raise ValueError('图片无效或尺寸超限') from exc
            output.append({'type': 'image', 'image': url, 'min_pixels': 56 * 56, 'max_pixels': 768 * 768})
        else:
            raise ValueError('不支持的生成内容')
    if not any(item['type'] == 'text' for item in output):
        raise ValueError('生成请求缺少文字提示')
    tokens = payload.get('max_tokens', 384)
    temperature = payload.get('temperature', 0.7)
    if type(tokens) is not int or not 1 <= tokens <= 1024 or type(temperature) not in (int, float) or not 0 <= temperature <= 1:
        raise ValueError('生成参数无效')
    return [{'role': 'user', 'content': output}], tokens, temperature


class VisualGenerator:
    """A distinct checkpoint/lock keeps generative inference out of the retrieval model."""
    def __init__(self):
        import torch
        from transformers import AutoProcessor, Qwen3VLForConditionalGeneration
        torch.set_num_threads(4)
        root = Path(os.environ.get('ANNOTATION_GENERATION_MODEL',
                    '/root/autodl-tmp/annotation-platform/models/Qwen3-VL-2B-Instruct'))
        self.model = Qwen3VLForConditionalGeneration.from_pretrained(
            str(root), local_files_only=True, torch_dtype=torch.bfloat16,
            attn_implementation='sdpa').to('cuda').eval()
        self.processor = AutoProcessor.from_pretrained(str(root), local_files_only=True)
        self.lock = threading.Lock()

    def complete(self, messages, tokens, temperature):
        """The vision processor handles inline JPEGs; inference never persists source images."""
        import torch
        from qwen_vl_utils import process_vision_info
        text = self.processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        images, videos = process_vision_info(messages)
        inputs = self.processor(text=[text], images=images, videos=videos, padding=True, return_tensors='pt').to('cuda')
        with self.lock, torch.inference_mode():
            output = self.model.generate(**inputs, max_new_tokens=tokens, do_sample=temperature > 0,
                       **({'temperature': temperature, 'top_p': 0.9} if temperature > 0 else {}))
        return self.processor.batch_decode(output[:, inputs.input_ids.shape[1]:], skip_special_tokens=True)[0]


def create_app(generator):
    """Keep health independent from model calls and return bounded, explicit errors."""
    app = FastAPI(title='Annotation Visual Generation')

    @app.exception_handler(ValueError)
    async def invalid(request, exc):
        return JSONResponse({'message': str(exc)}, status_code=400)

    @app.get('/health')
    def health():
        return {'ok': True, 'model': MODEL, 'revision': REVISION}

    @app.post('/v1/chat/completions')
    async def completions(request: Request):
        raw = await request.body()
        if len(raw) > 8_000_000:
            raise ValueError('生成请求过大')
        messages, tokens, temperature = validate_request(json.loads(raw))
        from starlette.concurrency import run_in_threadpool
        text = await run_in_threadpool(generator.complete, messages, tokens, temperature)
        return {'model': MODEL, 'choices': [{'message': {'role': 'assistant', 'content': text}}]}

    return app


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(create_app(VisualGenerator()), host='127.0.0.1', port=8767, workers=1)
