"""Loopback image-text scoring worker; public callers cannot load paths or remote URLs."""
import base64
import binascii
import io
import logging
import math
import os
import threading
import time
from pathlib import Path
from PIL import Image
from reranker import MODEL, REVISION, WEIGHTS_SHA256, MAX_BODY


def validate_request(payload):
    """Decode every image before inference and limit query, batch, image size and identity."""
    if not isinstance(payload, dict) or payload.get('model') != MODEL:
        raise ValueError('重排模型不匹配')
    query, documents = payload.get('query'), payload.get('documents')
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 1000:
        raise ValueError('重排查询长度无效')
    # Keep GPU work bounded independently from platform-side validation.
    if not isinstance(documents, list) or not 1 <= len(documents) <= 100:
        raise ValueError('重排批次必须为1至100张图片')
    output, seen = [], set()
    for item in documents:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not 1 <= len(item['id']) <= 100 or item['id'] in seen:
            raise ValueError('重排样本ID无效或重复')
        seen.add(item['id'])
        # Inline pixels prevent this worker from fetching caller URLs or opening local paths.
        data = item.get('image')
        if not isinstance(data, str) or not data.startswith(('data:image/jpeg;base64,', 'data:image/png;base64,')) or len(data) > 2_000_000:
            raise ValueError('仅接受有限大小的内联图片')
        try:
            raw = base64.b64decode(data.split(',', 1)[1], validate=True)
            with Image.open(io.BytesIO(raw)) as image:
                # Inspect dimensions before decompression to reject oversized compressed images.
                if image.width * image.height > 1024 * 1024:
                    raise ValueError('重排图片像素超限')
                image.load()
                output.append({'id': item['id'], 'image': image.convert('RGB')})
        except (OSError, ValueError, binascii.Error, Image.DecompressionBombError) as exc:
            raise ValueError('重排图片无效') from exc
    return query.strip(), output


def score_documents(engine, query, documents, model=MODEL, revision=REVISION, input_key='image'):
    """Keep independent failures explicit so successful images can still be sorted."""
    results, failures = [], []
    for item in documents:
        try:
            score = engine.score(query, item[input_key])
            # Invalid model output is a failure, never a synthetic zero relevance.
            if type(score) not in (float, int) or not math.isfinite(score) or not 0 <= score <= 1:
                raise ValueError('模型相关度无效')
            results.append({'id': item['id'], 'score': score})
        except Exception:
            logging.exception('reranker failed for sample %s', item['id'])
            failures.append({'id': item['id'], 'reason': '重排推理失败，请重试此样本'})
    return {'model': model, 'revision': revision, 'results': results, 'failures': failures}


class VisualReranker:
    """Use the pinned official adapter and its yes/no head; strict preprocessing never scores NULL."""
    def __init__(self):
        import hashlib
        import types
        import torch
        torch.set_num_threads(4)
        root = Path(os.environ.get('ANNOTATION_RERANK_MODEL', '/root/autodl-tmp/annotation-platform/models/Qwen3-VL-Reranker-2B'))
        script = root / 'scripts/qwen3_vl_reranker.py'
        expected = 'bd5d2f5d97fc4a738864d93f6b15d8850243e60da4484f3ea78867a46efdebd6'
        # Execute only the previously inspected adapter from the fixed model revision.
        if hashlib.sha256(script.read_bytes()).hexdigest() != expected:
            raise ValueError('官方重排适配代码校验失败')
        # The pinned script imports scipy.special without using it; omit that unused import only.
        module = types.ModuleType('qwen_official_reranker')
        source = script.read_text().replace('from scipy import special\n', '')
        exec(compile(source, str(script), 'exec'), module.__dict__)
        self.engine = module.Qwen3VLReranker(str(root), torch_dtype=torch.bfloat16, local_files_only=True,
                         attn_implementation='sdpa', max_pixels=int(os.environ.get('ANNOTATION_RERANK_MAX_PIXELS', '524288')))

    def score(self, query, image):
        """Preserve official prompt and binary head while propagating vision preprocessing errors."""
        import torch
        from qwen_vl_utils import process_vision_info
        pair = self.engine.format_mm_instruction(query, None, None, None, image, None,
                   instruction="Retrieve images or text relevant to the user's query.")
        text = self.engine.processor.apply_chat_template([pair], tokenize=False, add_generation_prompt=True)
        # Keep preprocessing strict; the official adapter otherwise substitutes NULL on errors.
        images, _ = process_vision_info([pair], image_patch_size=16)
        # Vision utilities already resized the image; avoid a second inconsistent resize.
        inputs = self.engine.processor(text=text, images=images, padding=True, do_resize=False, return_tensors='pt').to(self.engine.device)
        with torch.inference_mode():
            return float(self.engine.compute_scores(inputs)[0])


def create_app(engine, model=MODEL, revision=REVISION, input_key='image', validator=validate_request):
    """Run one inference batch at a time; reject saturation instead of hiding a growing queue."""
    import json
    from fastapi import FastAPI, Request
    from fastapi.responses import JSONResponse
    from starlette.concurrency import run_in_threadpool
    app = FastAPI(title='Annotation Visual Reranker')
    lock = threading.Lock()

    @app.exception_handler(ValueError)
    async def invalid(request, exc):
        return JSONResponse({'message': str(exc)}, status_code=400)

    @app.get('/health')
    def health():
        return {'ok': True, 'model': model, 'revision': revision,
                **({'weightsSha256': WEIGHTS_SHA256} if input_key == 'image' else {}),
                'busy': lock.locked(), 'maxBatch': 100}

    @app.post('/v1/rerank')
    async def rerank(request: Request):
        raw = bytearray()
        # Enforce the body cap while streaming, before JSON and image decoding allocate more memory.
        async for chunk in request.stream():
            raw.extend(chunk)
            if len(raw) > MAX_BODY:
                raise ValueError('重排请求过大')
        try:
            payload = json.loads(raw)
        except (ValueError, UnicodeDecodeError) as exc:
            raise ValueError('重排请求JSON无效') from exc
        query, documents = validator(payload)
        # Reject contention rather than letting retries create an unbounded inference queue.
        if not lock.acquire(blocking=False):
            return JSONResponse({'message': '重排服务繁忙，请稍后重试'}, status_code=503)
        try:
            start = time.monotonic()
            result = await run_in_threadpool(score_documents, engine, query, documents, model, revision, input_key)
            return {**result, 'elapsedMs': round((time.monotonic() - start) * 1000)}
        finally:
            lock.release()

    return app


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(create_app(VisualReranker()), host='127.0.0.1', port=8768, workers=1)
