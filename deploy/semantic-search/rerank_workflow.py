"""Opt-in WF-1002 registry and immutable releases for a private test service."""
import hmac
import json
import os
import re
from pathlib import Path

from reranker import MODEL, REVISION, LOCAL_ROOT, RerankerClient
from workflow_graph import candidate_ids, compile_rerank_graph

LEGACY_WORKFLOW = 'WF-1002'


class RerankWorkflow:
    """Use server-owned model, caption and trial scope configuration."""

    def __init__(self, repo):
        self.repo = repo
        self.token = os.environ.get('ANNOTATION_WF1002_TOKEN', '')
        path = os.environ.get('ANNOTATION_WF1002_CONFIG')
        # Existing pilot settings must not activate workflow execution by themselves.
        enabled = os.environ.get('ANNOTATION_WORKFLOW_EXECUTION') == '1'
        self.scope = json.loads(Path(path).read_text()) if enabled and path and self.token else None
        self.models = {}
        if self.scope:
            if (not isinstance(self.scope, dict) or type(self.scope.get('sceneId')) is not int or
                    not self.scope.get('userIds') or not isinstance(self.scope['userIds'], list) or
                    not all(isinstance(user, str) and user for user in self.scope['userIds']) or
                    not self.scope.get('datasetIds') or not isinstance(self.scope['datasetIds'], list) or
                    not all(type(dataset) is int for dataset in self.scope['datasetIds']) or
                    not isinstance(self.scope.get('captions', {}), dict)):
                raise ValueError('请配置试点场景、账号及数据集范围')
            self.models[MODEL] = dict(model=MODEL, revision=REVISION, worker=LOCAL_ROOT, input='image', enabled=True)
            for model in self.scope.get('models', []):
                # Only registered loopback workers implementing the existing scoring protocol are allowed.
                if (model.get('input') not in ('image', 'text') or
                        not re.fullmatch(r'http://127\.0\.0\.1:[0-9]{1,5}', model.get('worker', '')) or
                        not model.get('model') or not model.get('revision') or
                        type(model.get('enabled')) is not bool):
                    raise ValueError('试点模型配置无效')
                self.models[model['model']] = model
            with repo.connect() as db:
                db.executescript('''
                    CREATE TABLE IF NOT EXISTS wf1002 (id INTEGER PRIMARY KEY, draft TEXT, active INTEGER, previous INTEGER);
                    INSERT OR IGNORE INTO wf1002(id) VALUES(1);
                    CREATE TABLE IF NOT EXISTS wf1002_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, draft TEXT NOT NULL);
                ''')

    def allowed(self, supplied):
        """Require the private operator credential for every draft and release operation."""
        return bool(self.scope and supplied and hmac.compare_digest(supplied.encode(), self.token.encode()))

    def view(self):
        """Expose model identities and serving state without worker URLs or credentials."""
        with self.repo.lock, self.repo.connect() as db:
            draft, active, previous = db.execute('SELECT draft,active,previous FROM wf1002 WHERE id=1').fetchone()
            row = db.execute('SELECT draft FROM wf1002_versions WHERE id=?', (active,)).fetchone()
        workflow_id = json.loads(row[0]).get('workflowId', LEGACY_WORKFLOW) if row else None
        return dict(draft=json.loads(draft) if draft else None, activeVersion=active,
                    activeWorkflowId=workflow_id,
                    canRollback=active is not None or previous is not None,
                    sceneId=self.scope['sceneId'],
                    models=[{key: model[key] for key in ('model', 'revision', 'input')}
                            for model in self.models.values() if model['enabled']])

    def save(self, draft):
        """Persist incomplete graphs as drafts, subject to the basic storage contract."""
        graph = draft.get('graph')
        if (not isinstance(draft.get('name'), str) or not draft['name'].strip() or
                not isinstance(draft.get('description'), str) or not isinstance(graph, dict) or
                not isinstance(graph.get('nodes'), list) or not isinstance(graph.get('links'), list) or
                len(json.dumps(draft)) > 64_000):
            raise ValueError('工作流草稿无效')
        draft = {key: draft[key] for key in ('name', 'description', 'graph')}
        for node in graph['nodes']:
            if (not isinstance(node, dict) or not isinstance(node.get('id'), str) or
                    not isinstance(node.get('type'), str) or not isinstance(node.get('params'), dict) or
                    any(type(node.get(axis)) not in (int, float) for axis in ('x', 'y'))):
                raise ValueError('工作流草稿节点无效')
        with self.repo.lock, self.repo.connect() as db:
            db.execute('UPDATE wf1002 SET draft=? WHERE id=1', (json.dumps(draft),))
        return self.view()

    def resolve(self, draft):
        """Only the declared three-node pipeline has an executable adapter."""
        nodes = draft['graph']['nodes']
        types = ('RerankValidationSource', 'RerankValidationModel', 'RerankValidationOutput')
        if (len(nodes) != 3 or any(not isinstance(n, dict) or not isinstance(n.get('id'), str) or
                                   not n['id'] or n.get('type') not in types for n in nodes) or
                len({n['id'] for n in nodes}) != 3 or len({n['type'] for n in nodes}) != 3):
            raise ValueError('试点仅支持读取候选、二次重排、返回结果三个节点')
        by_type = {n['type']: n for n in nodes}
        source, rank, output = [by_type[k] for k in types]
        expected = [{'from': source['id'], 'output': 'SAMPLES', 'to': rank['id'], 'input': 'SAMPLES'},
                    {'from': rank['id'], 'output': 'JSON', 'to': output['id'], 'input': 'JSON'}]
        links = draft['graph']['links']
        if len(links) != 2 or any(link not in links for link in expected):
            raise ValueError('试点工作流连线不完整或端口不匹配')
        params = rank.get('params')
        name = params.get('rerankValidationModel') if isinstance(params, dict) else None
        model = self.models.get(name) if isinstance(name, str) else None
        if not model or not model['enabled']:
            raise ValueError('所选重排模型未登记或已停用')
        return model

    def publish(self, draft=None):
        """Health-check the worker before atomically advancing the release pointer."""
        with self.repo.lock, self.repo.connect() as db:
            saved, active = db.execute('SELECT draft,active FROM wf1002 WHERE id=1').fetchone()
            workflow_id, rules = LEGACY_WORKFLOW, None
            if draft is None:
                if not saved:
                    raise ValueError('请先保存工作流草稿')
                draft = json.loads(saved)
                model = self.resolve(draft)
            else:
                workflow_id = draft.get('id') if isinstance(draft, dict) else None
                if (not isinstance(workflow_id, str) or workflow_id == LEGACY_WORKFLOW or
                        not re.fullmatch(r'WF-[a-zA-Z0-9-]{1,64}', workflow_id) or
                        not isinstance(draft.get('graph'), dict) or len(json.dumps(draft)) > 64_000):
                    raise ValueError('试点工作流草稿无效')
                model, rules = compile_rerank_graph(draft['graph'], self.models)
            RerankerClient().check_worker(model)
            release = db.execute('INSERT INTO wf1002_versions(draft) VALUES(?)',
                                 (json.dumps({'draft': draft, 'model': model,
                                              'workflowId': workflow_id, 'rules': rules}),)).lastrowid
            db.execute('UPDATE wf1002 SET active=?,previous=? WHERE id=1', (release, active))
        return self.view()

    def rollback(self, workflow_id=None):
        """Restore the previous pointer, including the original unbound state."""
        with self.repo.lock, self.repo.connect() as db:
            active, previous = db.execute('SELECT active,previous FROM wf1002 WHERE id=1').fetchone()
            if active is None and previous is None:
                raise ValueError('没有可回滚的工作流版本')
            if workflow_id is not None:
                row = db.execute('SELECT draft FROM wf1002_versions WHERE id=?', (active,)).fetchone()
                if not row or json.loads(row[0]).get('workflowId', LEGACY_WORKFLOW) != workflow_id:
                    raise ValueError('生效工作流已变化，请刷新后再回滚')
            db.execute('UPDATE wf1002 SET active=?,previous=? WHERE id=1', (previous, active))
        return self.view()

    def pin(self, snapshot, sample_ids, selection_mode):
        """Apply only to the configured scene, test accounts and complete dataset scope."""
        scope, query = self.scope, snapshot['query']
        datasets = query.get('datasetIds', [])
        if (not scope or snapshot['userId'] not in scope['userIds'] or
                query.get('sceneId') != scope['sceneId'] or not datasets or
                not set(datasets).issubset(scope['datasetIds'])):
            return None
        with self.repo.connect() as db:
            row = db.execute('SELECT v.id,v.draft FROM wf1002 p JOIN wf1002_versions v ON p.active=v.id').fetchone()
        if not row:
            return None
        release = json.loads(row[1])
        model = release['model']
        if self.models.get(model['model']) != model:
            raise ValueError('已发布重排模型配置已变化，请重新发布')
        rules = release.get('rules')
        selected = candidate_ids(snapshot, sample_ids, selection_mode, rules)
        captions = scope.get('captions', {})
        return dict(model, workflowVersionId=row[0],
                    workflowId=release.get('workflowId', LEGACY_WORKFLOW), rules=rules, sampleIds=selected,
                    captions={sid: captions[sid].strip() for sid in selected
                              if model['input'] == 'text' and isinstance(captions.get(sid), str)
                              and 0 < len(captions[sid].strip()) <= 8000})
