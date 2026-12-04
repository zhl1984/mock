"""HTTP boundary for the platform's shared, non-production search environment."""
import io
import json
import os
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from repository import Repository, PUBLIC_ROOT
from service import PlatformService, valid_prefix
from storage import S3Storage
from image_import import import_zip_images, is_import_image, is_macos_metadata
from generation import validate_generation, generation_defaults
from reranker import RerankerGateway, validate_reranker, reranker_defaults
from rerank_tasks import RerankTaskManager
from multimodal import MultimodalClient, multimodal_defaults, validate_config as validate_multimodal, MAX_BODY as MULTIMODAL_MAX_BODY

MAX_FILE=100*1024*1024
MAX_ARCHIVE=512*1024*1024
MAX_IMAGES=2000
PREFIX='/api/platform'

def create_app(service):
    """Reuse installed FastAPI; fixed destinations prevent arbitrary-URL connection tests."""
    reranker=RerankerGateway(service)
    tasks=RerankTaskManager(service,reranker)
    multimodal=MultimodalClient()
    @asynccontextmanager
    async def lifespan(app):
        """Cooperatively pause and join in-flight reranking before closing the API process."""
        try:
            yield
        finally:
            from starlette.concurrency import run_in_threadpool
            await run_in_threadpool(tasks.close)
    app=FastAPI(title='Annotation Platform Test API',lifespan=lifespan)
    app.state.rerank_tasks=tasks
    origins=['http://127.0.0.1:3000','http://localhost:3000','http://ui.sc.test.whdei.com:8191',
             'http://sc.test.whdei.com:8191','http://sc.dev.whdei.com:8190',
             'https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443']
    app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=['GET','POST','PUT','DELETE','OPTIONS'],
                       allow_headers=['Content-Type'],expose_headers=['Upload-Offset'])
    @app.exception_handler(ValueError)
    async def invalid(request,exc): return JSONResponse({'code':'INVALID_REQUEST','message':str(exc)},status_code=400)
    @app.exception_handler(Exception)
    async def failure(request,exc):
        import logging
        logging.exception('platform request failed')
        return JSONResponse({'code':'SERVICE_ERROR','message':'测试服务处理失败，请检查服务日志或连接状态'},status_code=503)
    def ok(data=None): return {'code':'0','data':data,'message':''}
    async def body(request):
        payload=await request.json()
        if not isinstance(payload,dict): raise ValueError('请求必须为JSON对象')
        return payload
    @app.api_route(PREFIX+'/workflows/WF-1002', methods=['GET', 'PUT', 'POST'])
    async def workflow_pilot(request: Request):
        """The local operator can publish registered workflows into the configured trial scope."""
        from starlette.concurrency import run_in_threadpool
        workflow = tasks.workflow
        if not workflow.scope:
            return JSONResponse({'code': 'UNAVAILABLE', 'message': '工作流试点未启用'}, status_code=404)
        if not workflow.allowed(request.headers.get('X-Workflow-Token')):
            return JSONResponse({'code': 'FORBIDDEN', 'message': '试点管理权限不足'}, status_code=403)
        if request.method == 'GET':
            return ok(await run_in_threadpool(workflow.view))
        value = await body(request)
        if request.method == 'PUT':
            return ok(await run_in_threadpool(workflow.save, value))
        action = value.get('action')
        if action == 'publish':
            return ok(await run_in_threadpool(workflow.publish, value.get('workflow')))
        if action == 'rollback':
            return ok(await run_in_threadpool(workflow.rollback, value.get('workflowId')))
        raise ValueError('工作流操作无效')
    def check_storage(connection):
        """The demo serves one configured S3 bucket, not arbitrary internet endpoints."""
        if connection.get('endpoint','').rstrip('/')!=PUBLIC_ROOT.split('/api/')[0] or connection.get('bucket')!=service.storage.bucket:
            raise ValueError('请输入本项目已部署的存储地址和桶名称')
        valid_prefix(connection.get('prefix',''))
    @app.get(PREFIX+'/state')
    def state(): return ok({**service.repo.state(), 'capabilities': {'storageSettingsManaged': True}})
    @app.get(PREFIX+'/health')
    def health(): return ok({'ok':service.encoder.state=='ready','modelState':service.encoder.state,'dimension':service.dimension,'service':'annotation-platform'})
    @app.post(PREFIX+'/test/vector')
    async def test_vector(request:Request):
        payload=await body(request)
        if payload.get('endpoint','').rstrip('/')!=PUBLIC_ROOT: raise ValueError('请输入本项目已部署的检索服务地址')
        start=time.monotonic()
        from starlette.concurrency import run_in_threadpool
        result=await run_in_threadpool(service.connection_test)
        return ok({**result,'elapsedMs':round((time.monotonic()-start)*1000)})
    @app.post(PREFIX+'/test/storage')
    async def test_storage(request:Request):
        connection=await body(request); check_storage(connection)
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(service.storage.test))
    @app.post(PREFIX+'/test/generation')
    async def test_generation(request:Request):
        """Probe only the installed model and return its actual generation result status."""
        config=validate_generation({**(await body(request)), 'enabled':True, 'model':''})
        from starlette.concurrency import run_in_threadpool
        start=time.monotonic()
        result=await run_in_threadpool(service.recommender.generator.test,config)
        return ok({**result,'elapsedMs':round((time.monotonic()-start)*1000)})
    @app.get(PREFIX+'/generation')
    def generation_info():
        """Expose the bridge identity without publishing its internal unauthenticated port."""
        return ok({'model':generation_defaults()['model'],'protocol':'platform-recommendations'})
    @app.post(PREFIX+'/generation/v1/chat/completions')
    async def generation_complete(request:Request):
        """Proxy bounded VLM completions to the local Qwen3-VL-2B-Instruct worker."""
        raw=bytearray()
        async for chunk in request.stream():
            if len(raw)+len(chunk)>MULTIMODAL_MAX_BODY: raise ValueError('生成请求过大')
            raw.extend(chunk)
        try: value=json.loads(raw)
        except (ValueError,UnicodeDecodeError) as exc: raise ValueError('生成请求必须为有效JSON') from exc
        config=service.repo.state()['settings'].get('generation',generation_defaults())
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(service.recommender.generator.chat_complete,config,value))
    @app.get(PREFIX+'/reranker')
    def reranker_info():
        """Report real worker readiness; no model call is made by merely opening a page."""
        return ok(reranker.client.health())
    @app.post(PREFIX+'/test/reranker')
    async def test_reranker(request:Request):
        """A real image-text probe validates scoring instead of only checking connectivity."""
        config=validate_reranker({**(await body(request)), 'enabled':True, 'model':''})
        from starlette.concurrency import run_in_threadpool
        start=time.monotonic()
        result=await run_in_threadpool(reranker.client.test,config)
        return ok({**result,'elapsedMs':round((time.monotonic()-start)*1000)})
    @app.post(PREFIX+'/reranker/score')
    async def reranker_score(request:Request):
        """Explicit scoring is independent from existing search snapshots and recommendations."""
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(reranker.score,await body(request)))
    @app.put(PREFIX+'/settings')
    async def settings(request:Request):
        value=await body(request)
        if value.get('endpoint','').rstrip('/')!=PUBLIC_ROOT: raise ValueError('服务地址与已部署服务不一致')
        installed_model = service.repo.state()['settings']['model']
        if value.get('model', '') not in ('', installed_model): raise ValueError('模型版本由已部署服务确定，不能通过修改名称升级')
        value['model'] = installed_model
        if 'vectorEnabled' in value and type(value['vectorEnabled']) is not bool:
            raise ValueError('图文向量开关无效')
        if 'suppress' in value and type(value['suppress']) is not bool:
            raise ValueError('相似度去重开关无效')
        if 'rerankLimit' in value and (type(value['rerankLimit']) is not int or value['rerankLimit'] not in (20, 50, 100)):
            raise ValueError('重排召回数量无效')
        if not isinstance(value.get('historyDays'),int) or not 1<=value['historyDays']<=3650 or not 0<=value.get('threshold',-1)<=1:
            raise ValueError('门槛或历史保留期无效')
        # Older clients preserve the installed generation config instead of erasing it.
        value['generation']=validate_generation(value.get('generation',service.repo.state()['settings'].get('generation',generation_defaults())))
        # An older page must not erase backend-only reranker configuration when saving.
        value['reranker']=validate_reranker(value.get('reranker',service.repo.state()['settings'].get('reranker',reranker_defaults())))
        # Older clients must preserve the independently deployed multimodal service.
        existing = service.repo.state()['settings'].get('multimodal', multimodal_defaults())
        submitted = value.get('multimodal', existing)
        if isinstance(submitted, dict) and 'scenePrompts' not in submitted and 'scenePrompts' in existing:
            submitted = {**submitted, 'scenePrompts': existing['scenePrompts']}
        value['multimodal'] = validate_multimodal(submitted)
        def save_model_settings(state):
            """Preserve backend storage atomically, including edits made while validation ran."""
            value['connections'] = state['settings'].get('connections', [])
            # Older clients omit this field; keep the current toggle in that case.
            value.setdefault('vectorEnabled', state['settings'].get('vectorEnabled', True))
            value.setdefault('suppress', state['settings'].get('suppress', False))
            value.setdefault('rerankLimit', state['settings'].get('rerankLimit', 50))
            state['settings'] = value
        service.repo.change(save_model_settings)
        return ok()
    @app.get(PREFIX+'/multimodal')
    def multimodal_info():
        """Report actual worker identity without inference or internal port exposure."""
        return ok(multimodal.health())
    @app.get(PREFIX+'/multimodal/prompt-template')
    def multimodal_prompt_template():
        """Read the installed default only; no inference or mutation is performed."""
        from annotation import default_annotation_prompt
        return ok({'prompt': default_annotation_prompt(), 'maxLength': 3800})
    @app.post(PREFIX+'/multimodal/annotate')
    async def temporary_annotation(request:Request):
        """Analyze an owned accepted image without persisting any annotation result."""
        from annotation import annotate_image
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(annotate_image,service,await body(request)))
    @app.post(PREFIX+'/test/multimodal')
    async def test_multimodal(request:Request):
        """Test the submitted draft with a real image; it need not be saved first."""
        config=validate_multimodal({**(await body(request)), 'enabled':True, 'model':''})
        from starlette.concurrency import run_in_threadpool
        start=time.monotonic()
        result=await run_in_threadpool(multimodal.test,config)
        return ok({**result,'elapsedMs':round((time.monotonic()-start)*1000)})
    @app.post(PREFIX+'/multimodal/v1/chat/completions')
    async def multimodal_complete(request:Request):
        """Bound the public request before buffering; the configured worker owns inference."""
        raw=bytearray()
        async for chunk in request.stream():
            if len(raw)+len(chunk)>MULTIMODAL_MAX_BODY: raise ValueError('多模态请求过大')
            raw.extend(chunk)
        try: value=json.loads(raw)
        except (ValueError,UnicodeDecodeError) as exc: raise ValueError('多模态请求必须为有效JSON') from exc
        config=service.repo.state()['settings']['multimodal']
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(multimodal.complete,config,value))
    @app.get(PREFIX+'/uploads/{upload_id}')
    def upload_status(upload_id:str): return ok({'offset':service.repo.upload_offset(upload_id)})
    @app.put(PREFIX+'/uploads/{upload_id}')
    async def upload(upload_id:str,request:Request, name:str, offset:int=0, last:bool=False):
        """Append one bounded chunk; acknowledgement advances only after disk flush."""
        path=service.repo.upload_path(upload_id)
        if PurePosixPath(name).name!=name or '\\' in name: raise ValueError('文件名无效')
        limit=MAX_ARCHIVE if name.lower().endswith('.zip') else MAX_FILE
        length=int(request.headers.get('content-length','0'))
        if length>4*1024*1024 or offset<0 or offset+length>limit: raise ValueError('上传分块或文件大小超出限制')
        content=await request.body()
        if len(content)>4*1024*1024 or offset+len(content)>limit: raise ValueError('上传内容超出限制')
        with service.repo.lock:
            current=service.repo.upload_offset(upload_id)
            if current!=offset: raise ValueError(f'上传偏移不匹配，已接收{current}字节')
            with path.open('ab') as f: f.write(content); f.flush(); os.fsync(f.fileno())
            if last: path.with_suffix('.json').write_text(json.dumps({'name':name,'size':offset+len(content)}))
        return ok({'offset':offset+len(content),'complete':last})
    @app.post(PREFIX+'/storage/scan')
    async def scan(request:Request):
        connection=await body(request); check_storage(connection)
        from starlette.concurrency import run_in_threadpool
        keys=await run_in_threadpool(service.storage.list,valid_prefix(connection.get('prefix','')))
        keys=[key for key in keys if not is_macos_metadata(key)]
        images=[key for key in keys if is_import_image(key)]
        if len(images)>MAX_IMAGES: raise ValueError('本轮单次导入上限2000张，请缩小目录范围')
        scan_id=uuid.uuid4().hex
        service.repo.change(lambda s:s.setdefault('scans',{}).update({scan_id:images}))
        return ok({'id':scan_id,'count':len(images),'failed':len(keys)-len(images)})
    def import_files(payload):
        """Decode successful files independently; one damaged image never fabricates a sample."""
        ids,errors=[],[]
        prefix='road-images/'
        if payload.get('source')=='storage':
            keys=service.repo.state().get('scans',{}).get(payload.get('scanId'))
            if keys is None: raise ValueError('请先扫描存储目录')
            for key in keys:
                try:
                    content=service.storage.get(key)
                    if len(content)>MAX_FILE: raise ValueError('图片超过100MiB')
                    ids.append(service.store_image(PurePosixPath(key).name,content,prefix)['id'])
                except Exception as exc: errors.append({'name':key,'reason':str(exc)[:300]})
        else:
            uploads=payload.get('uploads',[])
            if not uploads or len(uploads)>MAX_IMAGES: raise ValueError('请选择1至2000个文件')
            total=0
            for upload_id in uploads:
                path=service.repo.upload_path(upload_id); meta=path.with_suffix('.json')
                if not meta.exists(): raise ValueError('文件尚未上传完成')
                name=json.loads(meta.read_text())['name']
                try:
                    if name.lower().endswith('.zip'):
                        added, failures, total=import_zip_images(path,service,prefix,max_file=MAX_FILE,max_archive=MAX_ARCHIVE,max_images=MAX_IMAGES-len(ids),unpacked_bytes=total)
                        ids.extend(added); errors.extend(failures)
                    else: ids.append(service.store_image(name,path.read_bytes(),prefix)['id'])
                except Exception as exc: errors.append({'name':name,'reason':str(exc)[:300]})
            # Completed chunks are removed only after a dataset has been created successfully.
        item=service.create_dataset(payload,ids,errors)
        for upload_id in payload.get('uploads',[]):
            path=service.repo.upload_path(upload_id)
            path.unlink(missing_ok=True); path.with_suffix('.json').unlink(missing_ok=True)
        return item
    @app.post(PREFIX+'/imports')
    async def imports(request:Request):
        from starlette.concurrency import run_in_threadpool
        return ok(await run_in_threadpool(import_files,await body(request)))
    @app.put(PREFIX+'/datasets/{dataset_id}')
    async def update(dataset_id:int,request:Request):
        service.update_dataset(dataset_id,await body(request)); return ok()
    @app.post(PREFIX+'/datasets/{dataset_id}/vectors')
    def vectors(dataset_id:int): return ok(service.start_vectors(dataset_id))
    @app.post(PREFIX+'/searches')
    async def search(request:Request):
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        return ok(await run_in_threadpool(service.search,value['userId'],value['query']))
    @app.post(PREFIX+'/searches/{search_id}/rerank')
    async def start_rerank(search_id:str,request:Request):
        """Start only this user's selected original hits; no model inference blocks the request."""
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        return ok(await run_in_threadpool(tasks.start, search_id, value.get('userId'),
                                         value.get('sampleIds'), value.get('threshold'),
                                         value.get('annotationPrompt'), 'annotationPrompt' not in value,
                                         value.get('selectionMode', 'selected')))
    @app.get(PREFIX+'/rerank-tasks/{task_id}')
    def rerank_task(task_id:str,userId:str):
        """Poll durable, genuine per-image progress after ownership validation."""
        return ok(tasks.get(task_id,userId))
    @app.post(PREFIX+'/rerank-tasks/{task_id}/pause')
    async def pause_rerank(task_id:str,request:Request):
        """Request cooperative pause after the active image completes."""
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        return ok(await run_in_threadpool(tasks.pause,task_id,value.get('userId')))
    @app.post(PREFIX+'/rerank-tasks/{task_id}/resume')
    async def resume_rerank(task_id:str,request:Request):
        """Reuse successful scores and optionally make failed images eligible again."""
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        return ok(await run_in_threadpool(tasks.resume,task_id,value.get('userId'),value.get('retryFailed',False)))
    @app.put(PREFIX+'/rerank-tasks/{task_id}/threshold')
    async def threshold_rerank(task_id:str,request:Request):
        """Persist filtering metadata without calling the inference worker."""
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        if 'threshold' not in value: raise ValueError('请提供重排相关度门槛或null')
        return ok(await run_in_threadpool(tasks.threshold,task_id,value.get('userId'),value['threshold']))
    @app.post(PREFIX+'/recommendations')
    async def recommendations(request:Request):
        """Model generation and dry retrieval run off the event loop; failures remain visible."""
        from starlette.concurrency import run_in_threadpool
        value=await body(request)
        if type(value.get('refresh',False)) is not bool: raise ValueError('推荐刷新参数无效')
        return ok(await run_in_threadpool(service.recommend,value.get('userId'),value.get('query'),
                                          value.get('sceneName',''),value.get('refresh',False)))
    @app.delete(PREFIX+'/histories/{history_id}')
    def remove_history(history_id:str,userId:str):
        service.repo.change(lambda s:s.update(histories=[h for h in s['histories'] if not(h['id']==history_id and h['userId']==userId)])); return ok()
    @app.post(PREFIX+'/candidates')
    async def add_candidate(request:Request):
        value=await body(request); service.add_candidates(value['userId'],value['searchId'],value['ids']); return ok()
    @app.post(PREFIX+'/candidates/remove')
    async def remove_candidate(request:Request):
        value=await body(request)
        service.repo.change(lambda s:s.update(candidates=[c for c in s['candidates'] if c['sampleId'] not in value['ids']])); return ok()
    @app.post(PREFIX+'/datasets/{dataset_id}/candidates')
    async def append_candidates(dataset_id: int, request: Request):
        """Candidate membership and target changes commit together; failures never remove selections."""
        from starlette.concurrency import run_in_threadpool
        payload = await body(request)
        return ok(await run_in_threadpool(service.append_candidates, dataset_id, payload))
    @app.post(PREFIX+'/datasets/generate')
    async def generate(request:Request): return ok(service.generate(await body(request)))
    @app.get(PREFIX+'/files/{sample_id}')
    def files(sample_id:str):
        image=service.image(sample_id)
        return Response(service.storage.get(image['objectKey']),media_type=image['mime'],headers={'Cache-Control':'private, max-age=3600'})
    return app
