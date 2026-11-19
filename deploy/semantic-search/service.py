"""Real annotation demo workflows; one model worker, persistent S3 images and vectors."""
import hashlib
import io
import math
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import PurePosixPath
import numpy as np
from PIL import Image, ImageOps
from repository import PUBLIC_ROOT

def now(): return datetime.now(timezone.utc).isoformat()
def valid_prefix(prefix):
    """Prevent storage traversal and namespace ambiguity before using any object key."""
    if prefix.startswith('/') or '..' in PurePosixPath(prefix).parts or '\\' in prefix:
        raise ValueError('目录必须为桶内相对路径')
    return prefix.rstrip('/')+'/' if prefix else ''

class PlatformService:
    """All images are genuine uploads; no sample data or synthetic scores are produced."""
    def __init__(self, repo, storage, encoder, dimension=2048):
        self.repo,self.storage,self.encoder,self.dimension=repo,storage,encoder,dimension
        self.worker=ThreadPoolExecutor(max_workers=1,thread_name_prefix='annotation-vector')
        self.model_lock=threading.Lock()
        from recommendations import Recommender
        self.recommender=Recommender(self)
    def image(self, sample_id):
        item=next((i for i in self.repo.state()['images'] if i['id']==sample_id),None)
        if not item: raise ValueError('样本不存在')
        return item
    def store_image(self,name,content,prefix):
        """Decode content before uploading; identical content shares one object and identity."""
        prefix=valid_prefix(prefix)
        if PurePosixPath(name).name!=name or not name: raise ValueError('文件名无效')
        try:
            with Image.open(io.BytesIO(content)) as image:
                if image.format not in ('JPEG','PNG'): raise ValueError('仅支持JPG/JPEG/PNG图片')
                image.verify()
            with Image.open(io.BytesIO(content)) as image:
                image.load(); width,height=image.size
                extension='jpg' if image.format=='JPEG' else 'png'
        except (OSError,Image.DecompressionBombError) as exc: raise ValueError('图片损坏或无法解码') from exc
        digest=hashlib.sha256(content).hexdigest(); sample_id='sha-'+digest
        existing=next((i for i in self.repo.state()['images'] if i['id']==sample_id),None)
        if existing: return existing
        key=prefix+digest+'.'+extension; mime='image/jpeg' if extension=='jpg' else 'image/png'
        self.storage.put(key,content,mime)
        item={'id':sample_id,'hash':digest,'name':name,'width':width,'height':height,
              'url':PUBLIC_ROOT+'/files/'+sample_id,'keywords':[],'nearGroup':sample_id,'objectKey':key,'mime':mime}
        def insert(state):
            if not any(i['id']==sample_id for i in state['images']): state['images'].append(item)
        self.repo.change(insert)
        return item
    def create_dataset(self,form,ids,failures=None):
        """A dataset is independent membership; image bytes and compatible vectors are reused."""
        if not form.get('name','').strip() or not ids: raise ValueError('请填写名称并导入至少一张有效图片')
        ids=list(dict.fromkeys(ids))
        def create(state):
            if any(i not in {x['id'] for x in state['images']} for i in ids): raise ValueError('导入图片不存在')
            vectors=[i for i in ids if self.repo.vector(i,state['settings']['model'])]
            item={'id':max([920000]+[d['id'] for d in state['datasets']])+1,'name':form['name'].strip(),
                  'description':form.get('description',''),'sceneIds':form.get('sceneIds',[]),
                  'autoVector':form.get('autoVector',False),'sampleIds':ids,'vectorIds':vectors,
                  'vectorState':'ready' if len(vectors)==len(ids) else 'partial' if vectors else 'none',
                  'source':form.get('source','browser'),'createdAt':now(),'imported':len(ids),
                  'failed':len(failures or []),'inherited':{},'errors':failures or []}
            state['datasets'].append(item)
            return item
        item=self.repo.change(create)
        if item['autoVector']: self.start_vectors(item['id'], automatic=True)
        return item
    def update_dataset(self,dataset_id,patch):
        """Changing the automatic policy does not cancel queued or running model work."""
        def update(state):
            item=next((d for d in state['datasets'] if d['id']==dataset_id),None)
            if not item: raise ValueError('数据集不存在')
            for key in ['autoVector','sceneIds']:
                if key in patch: item[key]=patch[key]
        self.repo.change(update)
    def start_vectors(self,dataset_id,automatic=False):
        """Queue one real job per dataset; retry only encodes missing compatible vectors."""
        job_id=uuid.uuid4().hex
        def start(state):
            # Imports still complete when the global switch pauses automatic vector jobs.
            if not state['settings'].get('vectorEnabled', True):
                if automatic: return False
                raise ValueError('图文向量已关闭')
            item=next((d for d in state['datasets'] if d['id']==dataset_id),None)
            if not item: raise ValueError('数据集不存在')
            if item['vectorState']=='running': raise ValueError('向量任务正在运行')
            item['vectorState']='running'
            state['jobs'].append({'id':job_id,'datasetId':dataset_id,'status':'queued','completed':0,
                                  'total':len(item['sampleIds']),'errors':[],'createdAt':now()})
            return True
        if not self.repo.change(start): return
        self.worker.submit(self.build_vectors,dataset_id,job_id)
        return {'id':job_id}
    def build_vectors(self,dataset_id,job_id):
        """Publish successful membership after the whole job; errors remain visible for retry."""
        state=self.repo.state(); item=next(d for d in state['datasets'] if d['id']==dataset_id)
        model=state['settings']['model']; ready=[]; errors=[]
        for index,sample_id in enumerate(item['sampleIds']):
            try:
                if not self.repo.vector(sample_id,model):
                    image=self.image(sample_id)
                    with Image.open(io.BytesIO(self.storage.get(image['objectKey']))) as raw:
                        rgb=ImageOps.exif_transpose(raw).convert('RGB')
                        with self.model_lock: vector=self.encoder.encode_images([rgb])[0]
                    values=np.asarray(vector,dtype=np.float32)
                    if values.shape!=(self.dimension,) or not np.all(np.isfinite(values)) or np.linalg.norm(values)==0:
                        raise ValueError('编码服务返回的向量无效')
                    self.repo.put_vector(sample_id,model,(values/np.linalg.norm(values)).tobytes())
                ready.append(sample_id)
            except Exception as exc: errors.append({'sampleId':sample_id,'reason':str(exc)[:400]})
            def progress(s):
                job=next(j for j in s['jobs'] if j['id']==job_id)
                job.update(status='running',completed=index+1,errors=errors.copy())
            self.repo.change(progress)
        def finish(s):
            ds=next(d for d in s['datasets'] if d['id']==dataset_id)
            ds.update(vectorIds=ready,vectorState='ready' if len(ready)==len(item['sampleIds']) else 'partial',failed=len(errors),errors=errors)
            next(j for j in s['jobs'] if j['id']==job_id).update(status='done' if not errors else 'partial',completed=len(item['sampleIds']),errors=errors)
        self.repo.change(finish)
    def connection_test(self):
        """Run actual text inference, rather than returning a simulated success toast."""
        with self.model_lock: vector=self.encoder.encode_queries(['connection test'])[0]
        if len(vector)!=self.dimension or not all(math.isfinite(v) for v in vector): raise ValueError('模型向量维度或数值无效')
        return {'ok':True,'dimension':self.dimension,'model':self.repo.state()['settings']['model']}
    def recommend(self,user,query,scene,refresh=False):
        """Delegate recommendation context and caching without changing the user search path."""
        return self.recommender.recommend(user,query,scene,refresh)
    def search(self,user,query,record=True):
        """Filter by vector threshold before suppression; obsolete limit never caps recall."""
        threshold=query.get('threshold',0.6)
        if not query.get('text','').strip() or not 0<=threshold<=1 or not query.get('datasetIds'):
            raise ValueError('检索文字、范围或门槛无效')
        state=self.repo.state()
        if not state['settings'].get('vectorEnabled', True): raise ValueError('图文向量已关闭')
        datasets=[d for d in state['datasets'] if d['id'] in query['datasetIds']]
        if len(datasets)!=len(set(query['datasetIds'])) or any(query['sceneId'] not in d['sceneIds'] for d in datasets):
            raise ValueError('所选数据集不属于当前场景')
        with self.model_lock: q=np.asarray(self.encoder.encode_queries([query['text']])[0],dtype=np.float32)
        q=q/np.linalg.norm(q); hits=[]; pool={c['sampleId'] for c in state['candidates']}; kept=[]
        for sample in sorted({i for d in datasets for i in d['vectorIds']}):
            if query.get('candidate')=='in' and sample not in pool: continue
            if query.get('candidate')=='out' and sample in pool: continue
            encoded=self.repo.vector(sample,state['settings']['model'])
            if not encoded: continue
            vector=np.frombuffer(encoded,dtype=np.float32)
            score=float(vector@q)
            if score>=threshold: hits.append({'sampleId':sample,'score':score,'datasetIds':[d['id'] for d in datasets if sample in d['vectorIds']],'vector':vector})
        hits.sort(key=lambda h:(-h['score'],h['sampleId']))
        for hit in hits: hit.pop('vector')
        visible=[]; kept=[]
        # Similarity suppression uses image vectors and preserves the highest ranked representative.
        for hit in hits:
            vector=np.frombuffer(self.repo.vector(hit['sampleId'],state['settings']['model']),dtype=np.float32)
            if query.get('suppress') and any(float(vector@v)>=0.985 for v in kept): continue
            kept.append(vector); visible.append(hit)
        suppressed=len(hits)-len(visible)
        snapshot={'id':uuid.uuid4().hex,'userId':user,'createdAt':now(),'query':query,'hits':visible,
                  'matched':len(hits),'suppressed':suppressed,'modelVersion':state['settings']['model']}
        # Recommendation validation must not create user history or persistent snapshots.
        if record: self.repo.change(lambda s:s['histories'].insert(0,snapshot))
        return snapshot
    def add_candidates(self,user,search_id,ids):
        """Validate current-stage selections and append provenance without destroying older sources."""
        if not isinstance(ids,list) or not ids or any(not isinstance(i,str) for i in ids):
            raise ValueError('候选选择无效')
        def change(state):
            """Only successful, above-threshold task members may enter the pool after reranking."""
            snap=next((h for h in state['histories'] if h['id']==search_id and h['userId']==user),None)
            if not snap or any(i not in {h['sampleId'] for h in snap['hits']} for i in ids): raise ValueError('选择已失效')
            task=snap.get('rerank')
            scores={item['sampleId']:item['rerankScore'] for item in task['results']} if task else {}
            if task:
                if task['status'] in ('queued','running','pausing'): raise ValueError('重排处理中不可加入候选')
                if any(i not in scores or (task['threshold'] is not None and scores[i]<task['threshold']) for i in ids):
                    raise ValueError('选择不属于当前重排成功且过门槛的结果')
            for sample in set(ids):
                hit=next(h for h in snap['hits'] if h['sampleId']==sample)
                entry=next((c for c in state['candidates'] if c['sampleId']==sample),None)
                if not entry:
                    entry={'sampleId':sample,'addedAt':now(),'contexts':[],'generatedIds':[]}; state['candidates'].append(entry)
                context={'searchId':search_id,'query':snap['query']['text'],'sceneId':snap['query']['sceneId'],
                         'score':hit['score'],'datasetIds':hit['datasetIds'],'threshold':snap['query'].get('threshold',0.6)}
                # Keep the original embedding source and the threshold used at each rerank addition.
                if task:
                    context.update(rerankScore=scores[sample],rerankModel=task['model'],
                                   rerankRevision=task['revision'],rerankThreshold=task['threshold'])
                if context not in entry['contexts']: entry['contexts'].append(context)
        self.repo.change(change)
    def generate(self,form):
        """Selection datasets reference the same immutable images; no file copies are made."""
        state=self.repo.state(); ids=form['sampleIds']
        # 场景可后补；成员仍须有效，不能把空选择扩大为整个候选池。
        scenes=form.get('sceneIds',[])
        if not ids or not isinstance(ids,list) or any(i not in {c['sampleId'] for c in state['candidates']} for i in ids): raise ValueError('候选无效')
        if not isinstance(scenes,list) or any(type(i) is not int or i<=0 for i in scenes): raise ValueError('目标场景无效')
        if form.get('enabled'): raise ValueError('真实测试数据暂无审核通过的标注来源，请关闭继承标注')
        dataset=self.create_dataset({**form,'source':'selection','autoVector':False},ids)
        def mark(s):
            for c in s['candidates']:
                if c['sampleId'] in ids: c['generatedIds'].append(dataset['id'])
        self.repo.change(mark)
        return dataset

    def append_candidates(self, dataset_id, form):
        """Append validated image members and remove their candidates in one database transaction."""
        ids = form.get('sampleIds') if isinstance(form, dict) else None
        if type(dataset_id) is not int or dataset_id <= 0 or not isinstance(ids, list) or not ids or any(not isinstance(sample, str) or not sample.strip() for sample in ids):
            raise ValueError('请选择有效数据集及候选图片')
        ids = list(dict.fromkeys(ids))
        def append(state):
            dataset = next((item for item in state['datasets'] if item['id'] == dataset_id), None)
            if not dataset or dataset.get('dataType', 'IMAGE') != 'IMAGE' or dataset.get('isDeleted'):
                raise ValueError('目标数据集不存在或不支持追加图像')
            # Running vector jobs freeze their member scope, so appending must wait until completion.
            if dataset['vectorState'] == 'running' or any(job['datasetId'] == dataset_id and job['status'] in ('queued', 'running') for job in state['jobs']):
                raise ValueError('目标数据集正在生成向量，请完成后重试')
            candidates = {item['sampleId'] for item in state['candidates']}
            images = {item['id'] for item in state['images']}
            if any(sample not in candidates or sample not in images for sample in ids):
                raise ValueError('候选已变更，请刷新后重新选择')
            existing = set(dataset['sampleIds'])
            added = [sample for sample in ids if sample not in existing]
            members = list(dict.fromkeys(dataset['sampleIds'] + added))
            vectors = [sample for sample in members if self.repo.vector(sample, state['settings']['model'])]
            dataset.update(sampleIds=members, imported=len(members), vectorIds=vectors,
                           vectorState='ready' if len(vectors) == len(members) else 'partial' if vectors else 'none')
            state['candidates'] = [item for item in state['candidates'] if item['sampleId'] not in ids]
            return {'datasetId': dataset_id, 'added': len(added), 'skipped': len(ids) - len(added), 'removed': len(ids)}
        return self.repo.change(append)
