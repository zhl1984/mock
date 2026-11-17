"""Loopback-only bounded microbatch AWQ worker with a separate Python environment."""
import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from multimodal import MODEL, REVISION, MAX_BODY, validate_request
from inference_batcher import InferenceBatcher


class VisualModel:
    """Keep quantization dependencies and VRAM allocations outside existing services."""
    def __init__(self):
        import torch
        from transformers import AutoConfig, AutoProcessor, Qwen2_5_VLForConditionalGeneration
        root = Path(os.environ.get('ANNOTATION_MULTIMODAL_MODEL',
                    '/root/autodl-tmp/annotation-platform/models/' + MODEL))
        manifest = json.loads((root / 'deployment.json').read_text())
        if manifest.get('model') != MODEL or manifest.get('revision') != REVISION:
            raise ValueError('多模态部署清单不匹配，请先完成权重校验')
        torch.set_num_threads(4)
        config = AutoConfig.from_pretrained(str(root), local_files_only=True)
        # This AWQ checkpoint leaves visual and lm_head unquantized; converting lm_head loses its weights.
        config.quantization_config['modules_to_not_convert'] = ['visual', 'lm_head']
        self.model, loading = Qwen2_5_VLForConditionalGeneration.from_pretrained(
            str(root), local_files_only=True, torch_dtype=torch.float16,
            config=config, device_map={'': 0}, attn_implementation='sdpa', output_loading_info=True)
        if loading.get('missing_keys') or loading.get('unexpected_keys') or loading.get('mismatched_keys'):
            raise ValueError('多模态权重未完整匹配，拒绝启动服务')
        self.model.eval()
        self.processor = AutoProcessor.from_pretrained(str(root), local_files_only=True,
                                                      min_pixels=56 * 56, max_pixels=768 * 768)
        self.processor.tokenizer.padding_side = "left"

    def complete(self, messages, tokens, temperature):
        """The single-request path uses the same verified padded generation implementation."""
        return self.complete_batch([messages], tokens, temperature)[0]

    def complete_batch(self, conversations, tokens, temperature):
        """Run compatible requests together; only the batcher thread may mutate decoder state."""
        import torch
        from qwen_vl_utils import process_vision_info
        texts, images, videos = [], [], []
        for messages in conversations:
            texts.append(self.processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True))
            image_inputs, video_inputs = process_vision_info(messages)
            images.extend(image_inputs or [])
            videos.extend(video_inputs or [])
        inputs = self.processor(text=texts, images=images or None, videos=videos or None, padding=True,
                                return_tensors='pt').to('cuda')
        if inputs.input_ids.shape[1] > 4096:
            raise ValueError('input exceeds the 4096 token limit')
        with torch.inference_mode():
            output = self.model.generate(**inputs, max_new_tokens=tokens,
                        do_sample=temperature > 0,
                        **({'temperature': temperature, 'top_p': 0.9} if temperature > 0 else {}))
        return self.processor.batch_decode(output[:, inputs.input_ids.shape[1]:], skip_special_tokens=True)


def create_app(engine):
    """Concurrent callers share a bounded transient queue, never concurrent mutable decoders."""
    batcher = InferenceBatcher(engine, max_batch=int(os.environ.get('ANNOTATION_MULTIMODAL_BATCH_SIZE', '2')))
    @asynccontextmanager
    async def lifespan(app):
        batcher.start()
        try:
            yield
        finally:
            from starlette.concurrency import run_in_threadpool
            await run_in_threadpool(batcher.close)
    app = FastAPI(title='Annotation Multimodal AWQ', lifespan=lifespan)
    app.state.batcher = batcher

    @app.exception_handler(ValueError)
    async def invalid(request, exc):
        return JSONResponse({'message': str(exc)}, status_code=400)

    @app.get('/health')
    def health():
        return {'ok': True, 'model': MODEL, 'revision': REVISION, 'busy': batcher.active > 0, 'activeRequests': batcher.active,
                'queuedRequests': batcher.queue.qsize(), 'maxBatchSize': batcher.max_batch, 'maxPendingRequests': batcher.queue.maxsize,
                'maxImages': 1, 'maxPixels': 1_048_576, 'maxOutputTokens': 4096}

    @app.post('/v1/chat/completions')
    async def completions(request: Request):
        chunks = bytearray()
        async for chunk in request.stream():
            if len(chunks) + len(chunk) > MAX_BODY: raise ValueError('多模态请求过大')
            chunks.extend(chunk)
        try:
            payload = json.loads(chunks)
        except (ValueError, UnicodeDecodeError) as exc:
            raise ValueError('多模态请求必须为有效JSON') from exc
        messages, tokens, temperature = validate_request(payload)
        try:
            future = batcher.submit(messages, tokens, temperature)
        except ValueError:
            return JSONResponse({'message': '多模态模型繁忙，请稍后重试'}, status_code=503)
        try:
            text = await asyncio.wrap_future(future)
            if not isinstance(text, str) or not text.strip(): raise ValueError('多模态模型返回空内容')
            return {'model': MODEL, 'revision': REVISION, 'object': 'chat.completion',
                    'choices': [{'index': 0, 'message': {'role': 'assistant', 'content': text.strip()}, 'finish_reason': 'stop'}]}
        except RuntimeError:
            logging.exception('multimodal inference failed')
            return JSONResponse({'message': '多模态推理失败或显存不足，请减少图片尺寸和输出长度'}, status_code=503)

    return app


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(create_app(VisualModel()), host='127.0.0.1', port=8769, workers=1)
