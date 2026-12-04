"""Verify publication changes only new scoped requests through the real task API."""
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image
from app import create_app
from repository import Repository
from reranker import MODEL, REVISION
from service import PlatformService
from test_service import Bucket, Encoder


class WorkflowPilotTest(unittest.TestCase):
    def test_publish_switch_and_rollback_from_search(self):
        """Capture both transport inputs and verify scope, skips, and pinned task retry."""
        with tempfile.TemporaryDirectory() as root:
            repo = Repository(root)
            service = PlatformService(repo, Bucket(), Encoder(), dimension=3)
            ids = []
            for color in ('red', 'blue'):
                buffer = io.BytesIO()
                Image.new('RGB', (16, 16), color).save(buffer, 'PNG')
                ids.append(service.store_image(f'{color}.png', buffer.getvalue(), 'images/')['id'])
            dataset = service.create_dataset({'name': 'images', 'sceneIds': [1, 2]}, ids)
            service.start_vectors(dataset['id'])
            service.worker.submit(lambda: None).result(timeout=5)
            config = Path(root) / 'pilot.json'
            config.write_text(json.dumps(dict(sceneId=1, userIds=['pilot'], datasetIds=[dataset['id']],
                captions={ids[0]: '红色汽车'},
                models=[dict(model='text', revision='text-v1', worker='http://127.0.0.1:8770',
                             input='text', enabled=True)])))
            calls = []
            def infer(settings, query, documents):
                """Record the request payload at the transport boundary."""
                calls.append((settings['model'], query, documents))
                return dict(model=settings['model'], revision=settings.get('revision', REVISION),
                            results=[dict(id=documents[0]['id'], score=.8)], failures=[])
            with patch.dict(os.environ, ANNOTATION_WORKFLOW_EXECUTION='1', ANNOTATION_WF1002_TOKEN='local-test',
                            ANNOTATION_WF1002_CONFIG=str(config)), patch(
                                'reranker.RerankerClient.check_worker'), patch(
                                'reranker.RerankerClient.score', side_effect=infer):
                app = create_app(service)
                with TestClient(app) as client:
                    root_url = '/api/platform'
                    admin = root_url + '/workflows/WF-1002'
                    headers = {'X-Workflow-Token': 'local-test'}
                    self.assertEqual(client.get(admin).status_code, 403)
                    def save(model, broken=False):
                        """Save the same graph structure used by the canvas."""
                        graph = dict(nodes=[
                            dict(id='src', type='RerankValidationSource', x=0, y=0, params={}),
                            dict(id='rank', type='RerankValidationModel', x=1, y=0, params={'rerankValidationModel': model}),
                            dict(id='out', type='RerankValidationOutput', x=2, y=0, params={}),
                        ], links=[
                            {'from': 'src', 'to': 'rank', 'input': 'SAMPLES', 'output': 'SAMPLES'},
                            {'from': 'rank', 'to': 'out', 'input': 'JSON', 'output': 'JSON'},
                        ][:1] if broken else [
                            {'from': 'src', 'to': 'rank', 'input': 'SAMPLES', 'output': 'SAMPLES'},
                            {'from': 'rank', 'to': 'out', 'input': 'JSON', 'output': 'JSON'},
                        ])
                        self.assertEqual(client.put(admin, headers=headers, json=dict(
                            name='WF-1002', description='', graph=graph)).status_code, 200)
                    def run(scene=1, user='pilot', selection=None, mode='selected'):
                        """Use the same search, start and poll paths as the business page."""
                        search = client.post(root_url+'/searches', json=dict(userId=user, query=dict(
                            text='car', sceneId=scene, datasetIds=[dataset['id']]))).json()['data']
                        task = client.post(root_url+f"/searches/{search['id']}/rerank", json=dict(
                            userId=user, sampleIds=ids if selection is None else selection,
                            selectionMode=mode, threshold=.5)).json()['data']
                        app.state.rerank_tasks.worker.submit(lambda: None).result(timeout=5)
                        return client.get(root_url+f"/rerank-tasks/{task['id']}", params={'userId': user}).json()['data']
                    save(MODEL)
                    first = client.post(admin, headers=headers, json={'action': 'publish'}).json()['data']['activeVersion']
                    save('text', broken=True)
                    self.assertEqual(client.post(admin, headers=headers, json={'action': 'publish'}).status_code, 400)
                    save('text')
                    old = run()
                    self.assertEqual((old['workflowVersionId'], old['inputType'], old['sent']), (first, 'image', 2))
                    self.assertIn('image', calls[-1][2][0])
                    second = client.post(admin, headers=headers, json={'action': 'publish'}).json()['data']['activeVersion']
                    new = run()
                    self.assertEqual((new['workflowVersionId'], new['inputType'], new['sent']), (second, 'text', 1))
                    self.assertEqual(calls[-1], ('text', 'car', [{'id': ids[0], 'text': '红色汽车'}]))
                    self.assertEqual(new['skipped'][0]['sampleId'], ids[1])
                    self.assertEqual(repo.rerank_task(old['id'])[0]['model'], MODEL)
                    self.assertNotIn('workflowVersionId', run(scene=2))
                    self.assertNotIn('workflowVersionId', run(user='other'))
                    client.post(admin, headers=headers, json={'action': 'rollback'}).raise_for_status()
                    self.assertEqual(run()['workflowVersionId'], first)

                    def public_draft(workflow_id, policy, relevance):
                        """Use the same node types and ports as the public canvas."""
                        nodes = [
                            dict(id='begin', type='WorkflowSearch', params={}),
                            dict(id='candidates', type='WorkflowCandidates',
                                 params=dict(candidatePolicy=policy, recall='20')),
                            dict(id='model', type='WorkflowRerank',
                                 params=dict(modelId=MODEL, inputType='image', relevance=relevance)),
                            dict(id='output', type='WorkflowOutput', params=dict(destination='search')),
                        ]
                        links = [{'from': a, 'to': b, 'output': port, 'input': port} for a, b, port in [
                            ('begin', 'candidates', 'SEARCH_CONTEXT'),
                            ('candidates', 'model', 'RERANK_CANDIDATES'),
                            ('model', 'output', 'WORKFLOW_RESULT'),
                        ]]
                        return dict(id=workflow_id, graph=dict(nodes=nodes, links=links))

                    graph_a = public_draft('WF-public-a', 'page', .25)
                    graph_b = public_draft('WF-public-b', 'top', .9)
                    self.assertEqual(client.post(admin, headers=headers, json={
                        'action': 'publish', 'workflow': {**graph_b, 'graph': {**graph_b['graph'], 'links': []}}
                    }).status_code, 400)
                    release_a = client.post(admin, headers=headers, json={'action':'publish', 'workflow': graph_a})
                    self.assertEqual(release_a.json()['data']['activeWorkflowId'], 'WF-public-a')
                    run_a = run(selection=ids[:1])
                    self.assertEqual((run_a['workflowId'], run_a['sampleIds'], run_a['threshold']),
                                     ('WF-public-a', ids[:1], .25))
                    release_b = client.post(admin, headers=headers, json={'action':'publish', 'workflow': graph_b})
                    self.assertEqual(release_b.json()['data']['activeWorkflowId'], 'WF-public-b')
                    run_b = run(selection=ids[:1])
                    self.assertEqual((run_b['workflowId'], run_b['total'], run_b['threshold']),
                                     ('WF-public-b', 2, .9))
                    self.assertEqual(repo.rerank_task(run_a['id'])[0]['threshold'], .25)
                    self.assertNotIn('workflowId', run(scene=2))
                    self.assertEqual(client.post(admin, headers=headers, json={
                        'action': 'rollback', 'workflowId': 'WF-public-a',
                    }).status_code, 400)
                    self.assertEqual(client.post(admin, headers=headers, json={
                        'action': 'rollback', 'workflowId': 'WF-public-b',
                    }).json()
                                     ['data']['activeWorkflowId'], 'WF-public-a')
                    self.assertEqual(run(selection=ids[:1])['sampleIds'], ids[:1])
            service.worker.shutdown(wait=True)
