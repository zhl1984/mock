"""HTTP job contract, ownership, snapshot publication and cooperative lifecycle shutdown."""
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from app import create_app
from repository import Repository
from service import PlatformService
from reranker import MODEL, REVISION, RerankerClient
from test_service import Bucket, Encoder
import test_service


class TaskHttpTest(unittest.TestCase):
    def setUp(self):
        """Construct the app exactly like production; no test-only task manager bootstrap."""
        self.tmp = tempfile.TemporaryDirectory()
        self.svc = PlatformService(Repository(Path(self.tmp.name)), Bucket(), Encoder(), dimension=3)
        self.sid = self.svc.store_image('red.png', test_service.ServiceTest.image(self), 'images/')['id']
        snapshot = {'id': 'search', 'userId': 'u', 'query': {'text': 'red', 'threshold': 0.6, 'sceneId': 1},
                    'hits': [{'sampleId': self.sid, 'score': 0.7, 'datasetIds': [1]}]}
        self.svc.repo.change(lambda state: state['histories'].append(snapshot))
        self.started, self.release = threading.Event(), threading.Event()
        self.calls = []
        self.transport = patch.object(RerankerClient, 'score', self.infer)
        self.transport.start()
        self.app = create_app(self.svc)
        self.context = TestClient(self.app)
        self.client = self.context.__enter__()

    def tearDown(self):
        """ASGI lifespan joins the job worker before temporary storage is removed."""
        self.release.set()
        self.context.__exit__(None, None, None)
        self.transport.stop()
        self.svc.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def infer(self, config, query, documents):
        """Only external inference waits; HTTP requests and durable progress remain real."""
        self.calls.extend(item['id'] for item in documents)
        self.started.set()
        if not self.release.wait(5):
            raise TimeoutError('test did not release inference')
        return {'model': MODEL, 'revision': REVISION, 'results': [{'id': documents[0]['id'], 'score': 0.8}], 'failures': []}

    def post(self, path, **payload):
        """Exercise the public JSON boundary and its platform success/error wrapper."""
        return self.client.post('/api/platform'+path, json=payload)

    def wait_job(self):
        """A worker barrier observes finished writes without depending on poll timing."""
        self.app.state.rerank_tasks.worker.submit(lambda: None).result(timeout=5)

    def test_all_task_endpoints_and_state_snapshot(self):
        response = self.post('/searches/search/rerank', userId='u', sampleIds=[self.sid])
        self.assertEqual(response.status_code, 200)
        task = response.json()['data']
        self.assertEqual((task['sampleIds'], task['threshold'], task['activeSampleId']), ([self.sid], None, None))
        path = '/rerank-tasks/'+task['id']
        self.assertTrue(self.started.wait(5))
        active = self.client.get('/api/platform'+path, params={'userId': 'u'}).json()['data']
        self.assertEqual((active['completed'], active['activeSampleId']), (0, self.sid))
        self.assertEqual(self.post(path+'/pause', userId='u').json()['data']['status'], 'pausing')
        self.release.set()
        self.wait_job()
        paused = self.client.get('/api/platform'+path, params={'userId': 'u'}).json()['data']
        self.assertEqual((paused['status'], paused['completed'], paused['activeSampleId']), ('paused', 1, None))
        response = self.client.put('/api/platform'+path+'/threshold', json={'userId': 'u', 'threshold': 0.7})
        self.assertEqual(response.json()['data']['threshold'], 0.7)
        self.assertEqual(self.post(path+'/resume', userId='u', retryFailed=True).status_code, 200)
        self.wait_job()
        done = self.client.get('/api/platform'+path, params={'userId': 'u'}).json()['data']
        self.assertEqual((done['status'], done['completed'], done['total']), ('done', 1, 1))
        self.assertEqual(self.calls, [self.sid])
        saved = self.client.get('/api/platform/state').json()['data']['histories'][0]
        self.assertEqual(saved['rerank'], done)
        self.assertEqual(saved['hits'][0]['score'], 0.7)
        self.assertEqual(self.post('/candidates', userId='u', searchId='search', ids=[self.sid]).status_code, 200)

    def test_unknown_scope_owner_and_invalid_parameters_fail_in_business_wrapper(self):
        for payload in ({'userId': 'other', 'sampleIds': [self.sid]},
                        {'userId': 'u', 'sampleIds': ['missing']},
                        {'userId': 'u', 'sampleIds': [self.sid], 'threshold': True}):
            response = self.post('/searches/search/rerank', **payload)
            self.assertEqual((response.status_code, response.json()['code']), (400, 'INVALID_REQUEST'))
        self.release.set()
        task = self.post('/searches/search/rerank', userId='u', sampleIds=[self.sid]).json()['data']
        self.wait_job()
        path = '/rerank-tasks/'+task['id']
        response = self.client.get('/api/platform'+path, params={'userId': 'other'})
        self.assertEqual(response.status_code, 400)
        for action in ('pause', 'resume'):
            self.assertEqual(self.post(path+'/'+action, userId='other').status_code, 400)
        self.assertEqual(self.post(path+'/resume', userId='u', retryFailed='yes').status_code, 400)
        response = self.client.put('/api/platform'+path+'/threshold', json={'userId': 'u', 'threshold': -1})
        self.assertEqual(response.status_code, 400)


if __name__ == '__main__':
    unittest.main()
