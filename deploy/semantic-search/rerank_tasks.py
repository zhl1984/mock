"""Sequential, durable reranking bound to a user's immutable retrieval snapshot."""
import hashlib
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from reranker import MODEL, REVISION, RerankerGateway, validate_reranker, validate_threshold
from rerank_workflow import RerankWorkflow
from workflow_graph import candidate_ids


ACTIVE = ('queued', 'running', 'pausing')


class RerankTaskManager:
    """One executor runs actual images; SQLite commits task and snapshot progress together."""
    def __init__(self, service, gateway=None):
        """Recover interrupted work as paused without automatically repeating inference."""
        self.service = service
        self.repo = service.repo
        self.gateway = gateway or RerankerGateway(service)
        self.workflow = RerankWorkflow(self.repo)
        self.stopping = threading.Event()
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix='annotation-rerank')
        self.repo.recover_reranks()

    def close(self):
        """Lifecycle shutdown finishes the current image and pauses all queued work."""
        with self.repo.lock:
            self.stopping.set()
        self.worker.shutdown(wait=True)

    def _snapshot(self, state, search_id, user):
        """Reject unknown accounts and snapshots before accessing any source images."""
        if not isinstance(user, str) or not user.strip() or len(user) > 100:
            raise ValueError('当前用户无效')
        snapshot = next((item for item in state['histories'] if item['id'] == search_id and item['userId'] == user), None)
        if snapshot is None:
            raise ValueError('检索快照不存在或选择已失效')
        return snapshot

    def _owned(self, state, task, user, current=False):
        """Old tasks remain readable, but only the current snapshot stage can be modified."""
        if task is None or task['userId'] != user:
            raise ValueError('重排任务不存在或不属于当前用户')
        snapshot = self._snapshot(state, task['searchId'], user)
        if current and snapshot.get('rerank', {}).get('id') != task['id']:
            raise ValueError('重排任务已被新任务替代')
        return snapshot

    def _config(self, state, task=None, pinned=None):
        """Pin only transport/model identity; default filtering preferences never invalidate scores."""
        if task and task.get('workflowVersionId'):
            if not self.workflow.scope:
                raise ValueError('工作流试点已关闭，原试点任务不能继续执行')
            # A publish or rollback must never change a previously accepted task.
            if not pinned or any(pinned.get(key) != task[key] for key in ('workflowVersionId', 'model', 'revision')):
                raise ValueError('试点任务的模型快照不可用')
            return pinned
        settings = validate_reranker(state['settings']['reranker'])
        config = {key: settings[key] for key in ('enabled', 'endpoint', 'model')}
        config['endpoint'] = config['endpoint'].rstrip('/')
        if not config['enabled']:
            raise ValueError('重排服务未启用')
        # Ignore optional preferences in previously persisted pins as well as current settings.
        pinned = {key: pinned.get(key) for key in config} if isinstance(pinned, dict) else pinned
        if task and (task['model'] != MODEL or task['revision'] != REVISION or config != pinned):
            raise ValueError('重排模型版本或配置已变化，请恢复原配置或重新启动任务')
        return config

    def start(self, search_id, user, sample_ids, threshold=None, annotation_prompt=None, legacy_prompt=True, selection_mode='selected'):
        """Create exactly the selected subset of this user's original recall, never a wider scope."""
        validate_threshold(threshold)
        if selection_mode not in ('selected', 'default'):
            raise ValueError('重排选择方式无效')
        if not isinstance(sample_ids, list) or not 1 <= len(sample_ids) <= 100 or any(not isinstance(i, str) or not i for i in sample_ids) or len(set(sample_ids)) != len(sample_ids):
            raise ValueError('重排样本必须为1至100个不重复的样本ID')
        task_id = uuid.uuid4().hex
        def create(state, previous, config):
            """Validate and publish the new current stage atomically with its task record."""
            snapshot = self._snapshot(state, search_id, user)
            if any(i not in {hit['sampleId'] for hit in snapshot['hits']} for i in sample_ids):
                raise ValueError('重排选择不属于本次检索快照')
            if snapshot.get('rerank', {}).get('status') in ACTIVE:
                raise ValueError('重排任务正在运行，请先暂停')
            text = snapshot['query'].get('text')
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 1000:
                raise ValueError('请输入1至1000字的重排查询')
            pin = self.workflow.pin(snapshot, sample_ids, selection_mode)
            config = pin or self._config(state)
            selected = pin['sampleIds'] if pin else sample_ids
            rules = pin.get('rules') if pin else None
            # Pin the exact text privately; the task and history expose only a version marker.
            prompt = annotation_prompt
            if legacy_prompt:
                prompt = (state['settings'].get('multimodal') or {}).get('scenePrompts', {}).get(str(snapshot['query'].get('sceneId')))
            if prompt is not None and (not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 3800):
                raise ValueError('场景提示词须为1至3800字的非空内容')
            config['annotationPrompt'] = prompt
            task = {'id': task_id, 'searchId': search_id, 'userId': user, 'status': 'queued',
                    'sampleIds': selected.copy(), 'results': [], 'failures': [], 'activeSampleId': None,
                    'completed': 0, 'total': len(selected), 'model': MODEL, 'revision': REVISION,
                    'threshold': rules['relevance'] if rules else threshold,
                    'annotationPromptVersion': hashlib.sha256(prompt.encode()).hexdigest() if prompt else None}
            if pin:
                skipped = [{'sampleId': sid, 'reason': '缺少已保存的图片中文描述'}
                           for sid in selected if pin['input'] == 'text' and sid not in pin['captions']]
                task.update(workflowVersionId=pin['workflowVersionId'], model=pin['model'],
                            revision=pin['revision'], inputType=pin['input'], sent=0, skipped=skipped,
                            completed=len(skipped))
                if rules:
                    task['workflowId'] = pin['workflowId']
            snapshot['rerank'] = task
            return task, config
        with self.repo.lock:
            if self.stopping.is_set():
                raise ValueError('重排服务正在关闭')
            snapshot = self._snapshot(self.repo.state(), search_id, user)
            previous = snapshot.get('rerank')
            # A search owns one immutable processing scope; repeated POST reuses its cache.
            if previous:
                task, pinned = self.repo.rerank_task(previous['id'])
                if task is None:
                    raise ValueError('重排任务记录不存在，请重新检索')
                if any(i not in {hit['sampleId'] for hit in snapshot['hits']} for i in sample_ids):
                    raise ValueError('重排选择不属于本次检索快照')
                rules = pinned.get('rules') if pinned else None
                if set(previous['sampleIds']) != set(candidate_ids(snapshot, sample_ids, selection_mode, rules)):
                    raise ValueError('本次检索已固定重排范围，请重新检索后选择其他图片')
                self._config(self.repo.state(), task, pinned)
                if not rules and task['threshold'] != threshold:
                    return self.threshold(task['id'], user, threshold)
                return task
            task = self.repo.change_rerank(task_id, create)
            self.worker.submit(self._run, task_id)
        return task

    def get(self, task_id, user):
        """Read durable progress and validate ownership even after a process restart."""
        task, _ = self.repo.rerank_task(task_id)
        self._owned(self.repo.state(), task, user)
        return task

    def pause(self, task_id, user):
        """A running image is never interrupted; a queued job can pause immediately."""
        def change(state, task, config):
            """Persist pause intent before the worker can claim another image."""
            self._owned(state, task, user, current=True)
            if task['status'] in ACTIVE:
                task['status'] = 'pausing' if task['activeSampleId'] is not None else 'paused'
            return task, config
        return self.repo.change_rerank(task_id, change)

    def resume(self, task_id, user, retry_failed=False):
        """Reuse successes; optionally clear failures so only failed/pending images are eligible."""
        if type(retry_failed) is not bool:
            raise ValueError('失败重试参数无效')
        def change(state, task, config):
            """Lock scope/config before requeueing; a pausing call must finish first."""
            self._owned(state, task, user, current=True)
            if task['status'] in ACTIVE:
                raise ValueError('重排任务仍在运行或暂停中')
            self._config(state, task, config)
            if retry_failed:
                task['failures'] = []
            task.update(status='queued', activeSampleId=None,
                        completed=len(task['results']) + len(task['failures']) + len(task.get('skipped', [])))
            task.pop('error', None)
            return task, config
        with self.repo.lock:
            if self.stopping.is_set():
                raise ValueError('重排服务正在关闭')
            task = self.repo.change_rerank(task_id, change)
            self.worker.submit(self._run, task_id)
        return task

    def threshold(self, task_id, user, value):
        """Change only filtering metadata; successful scores are never recalculated."""
        validate_threshold(value)
        def change(state, task, config):
            """Keep active tasks immutable while the page locks related controls."""
            self._owned(state, task, user, current=True)
            if task['status'] in ACTIVE:
                raise ValueError('重排处理中不可调整相关度门槛')
            task['threshold'] = value
            return task, config
        return self.repo.change_rerank(task_id, change)

    def _prepare(self, state, task, config):
        """Commit the next active image before reading storage or calling the model."""
        if task['status'] not in ACTIVE:
            return task, config
        # Shutdown and cooperative pause preserve every completed result and failure.
        if self.stopping.is_set() or task['status'] == 'pausing':
            task.update(status='paused', activeSampleId=None)
            return task, config
        try:
            self._owned(state, task, task['userId'], current=True)
            self._config(state, task, config)
        except ValueError as exc:
            task.update(status='paused', activeSampleId=None, error=str(exc))
            return task, config
        finished = {item['sampleId'] for item in task['results'] + task['failures'] + task.get('skipped', [])}
        pending = next((sid for sid in task['sampleIds'] if sid not in finished), None)
        if pending is None:
            incomplete = task['failures'] or task.get('skipped')
            task.update(status='partial' if incomplete and task['results'] else
                        'failed' if task['failures'] else 'done', activeSampleId=None)
        else:
            task.update(status='running', activeSampleId=pending)
        return task, config

    def _run(self, task_id):
        """Perform one genuine gateway request per image and publish only compatible results."""
        while True:
            task = self.repo.change_rerank(task_id, self._prepare)
            sid = task['activeSampleId']
            if task['status'] != 'running' or sid is None:
                return
            _, config = self.repo.rerank_task(task_id)
            sent = 0
            try:
                snapshot = self._snapshot(self.repo.state(), task['searchId'], task['userId'])
                result = self.gateway.score({'query': snapshot['query']['text'], 'sampleIds': [sid]}, config=config)
                sent = result.get('sent', 1)
                if result['model'] != task['model'] or result['revision'] != task['revision']:
                    raise ValueError('重排模型响应版本无效')
                results, failures = result['results'], result['failures']
            except Exception as exc:
                # A failed model call is a completed failure, never an irrelevant score.
                results, failures = [], [{'sampleId': sid, 'reason': str(exc)[:400] or '重排处理失败'}]
            def finish(state, current, pinned):
                """Recheck configuration after inference to discard incompatible in-flight scores."""
                try:
                    self._owned(state, current, current['userId'], current=True)
                    self._config(state, current, pinned)
                except ValueError as exc:
                    current.update(status='paused', activeSampleId=None, error=str(exc))
                    return current, pinned
                current['results'].extend(results)
                current['failures'].extend(failures)
                current['completed'] = len(current['results']) + len(current['failures']) + len(current.get('skipped', []))
                if sent and current.get('workflowVersionId'):
                    sent_ids = pinned.setdefault('sentIds', [])
                    if sid not in sent_ids:
                        sent_ids.append(sid)
                    current['sent'] = len(sent_ids)
                current['activeSampleId'] = None
                if current['status'] == 'pausing' or self.stopping.is_set():
                    current['status'] = 'paused'
                return current, pinned
            self.repo.change_rerank(task_id, finish)
