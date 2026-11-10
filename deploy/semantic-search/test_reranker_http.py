"""Additive HTTP contracts leave current retrieval, recommendations and stored histories intact."""
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from fastapi.testclient import TestClient
from app import create_app
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder
from reranker import MODEL, REVISION, RerankerClient, reranker_defaults
from reranker_server import create_app as create_worker


class RerankerHttpTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.bucket = Bucket()
        self.bucket.bucket = 'annotation-images'
        self.svc = PlatformService(Repository(Path(self.tmp.name)), self.bucket, Encoder(), dimension=3)
        self.client = TestClient(create_app(self.svc))

    def tearDown(self):
        self.client.close()
        self.svc.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def upload(self, color):
        """Use real stored pixels so the gateway's image preparation is exercised."""
        out = io.BytesIO()
        Image.new('RGB', (48, 32), color).save(out, 'PNG')
        return self.svc.store_image(color + '.png', out.getvalue(), 'road-images/')['id']

    def test_score_images_and_report_missing_objects_without_mutating_state(self):
        red, blue = self.upload('red'), self.upload('blue')
        before = self.svc.repo.state()
        del self.bucket.items[self.svc.image(blue)['objectKey']]
        def infer(client, config, query, documents):
            return {'model': MODEL, 'revision': REVISION, 'results': [{'id': documents[0]['id'], 'score': 0.9}], 'failures': []}
        with patch.object(RerankerClient, 'score', infer):
            response = self.client.post('/api/platform/reranker/score', json={'query': '红色图片', 'sampleIds': [red, blue]})
        self.assertEqual(response.status_code, 200)
        data = response.json()['data']
        self.assertEqual((data['requested'], data['succeeded'], data['failed']), (2, 1, 1))
        self.assertEqual(data['results'], [{'sampleId': red, 'rerankScore': 0.9}])
        self.assertEqual(data['failures'][0]['sampleId'], blue)
        self.assertEqual(self.svc.repo.state(), before)

    def test_rejects_unknown_sample_and_invalid_queries(self):
        for payload in ({'query': 'car', 'sampleIds': ['file:///etc/passwd']},
                        {'query': '', 'sampleIds': []}, {'query': 'car', 'sampleIds': 'http://example.com/a.jpg'}):
            response = self.client.post('/api/platform/reranker/score', json=payload)
            self.assertEqual(response.status_code, 400)

    def test_old_settings_save_preserves_reranker_and_invalid_endpoints_fail(self):
        settings = self.svc.repo.state()['settings']
        settings.pop('reranker', None)
        response = self.client.put('/api/platform/settings', json=settings)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.svc.repo.state()['settings']['reranker'], reranker_defaults())
        settings['reranker'] = {**reranker_defaults(), 'endpoint': 'http://169.254.169.254'}
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 400)
        self.assertEqual(self.svc.repo.state()['settings']['reranker'], reranker_defaults())

    def test_default_threshold_settings_round_trip_and_legacy_save(self):
        """The required 0.50 default is durable and retained when an older page omits reranker."""
        self.assertEqual(self.client.get('/api/platform/state').json()['data']['settings']['reranker']['threshold'], 0.5)
        settings = self.svc.repo.state()['settings']
        for threshold in (0, 0.65, 1):
            with self.subTest(threshold=threshold):
                settings['reranker']['threshold'] = threshold
                self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
                restored = Repository(Path(self.tmp.name)).state()['settings']['reranker']
                self.assertEqual(restored['threshold'], threshold)
        settings['reranker']['threshold'] = 0.65
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        settings.pop('reranker')
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        self.assertEqual(self.svc.repo.state()['settings']['reranker']['threshold'], 0.65)
        settings['reranker'] = {key: value for key, value in reranker_defaults().items() if key != 'threshold'}
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        self.assertEqual(self.svc.repo.state()['settings']['reranker']['threshold'], 0.5)

    def test_invalid_default_threshold_saves_leave_settings_unchanged(self):
        """Invalid preferences fail before persistence, including non-finite raw JSON numbers."""
        before = self.svc.repo.state()['settings']
        for threshold in (None, -0.1, 1.1, True, False, '0.5', [], {}, float('nan'), float('inf'), -float('inf')):
            settings = {**before, 'reranker': {**before['reranker'], 'threshold': threshold}}
            with self.subTest(threshold=threshold):
                response = self.client.put('/api/platform/settings', content=json.dumps(settings),
                                           headers={'Content-Type': 'application/json'})
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self.svc.repo.state()['settings'], before)

    def test_probe_performs_inference_and_disabled_config_rejects_scoring(self):
        """Connection probes work for old clients and do not apply the optional score preference."""
        def infer(client, config, query, documents):
            return {'model': MODEL, 'revision': REVISION, 'results': [{'id': documents[0]['id'], 'score': 0.7}], 'failures': []}
        legacy = {key: value for key, value in reranker_defaults().items() if key != 'threshold'}
        for config in (legacy, {**reranker_defaults(), 'threshold': 0.9}):
            with self.subTest(config=config), patch.object(RerankerClient, 'score', infer):
                response = self.client.post('/api/platform/test/reranker', json=config)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['data']['score'], 0.7)
        self.svc.repo.change(lambda state: state['settings']['reranker'].update(enabled=False))
        response = self.client.post('/api/platform/reranker/score', json={'query': 'car', 'sampleIds': [self.upload('red')]})
        self.assertEqual(response.status_code, 400)
        self.assertIn('未启用', response.json()['message'])

    def test_worker_rejects_remote_images_and_returns_real_engine_output(self):
        from test_reranker import image_data
        class Engine:
            def score(self, query, image):
                return 0.8 if image.getpixel((0, 0))[0] > 200 else 0.1
        with TestClient(create_worker(Engine())) as client:
            payload = {'model': MODEL, 'query': 'red', 'documents': [{'id': 'one', 'image': image_data()}]}
            response = client.post('/v1/rerank', json=payload)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['results'], [{'id': 'one', 'score': 0.8}])
            payload['documents'][0]['image'] = 'file:///etc/passwd'
            self.assertEqual(client.post('/v1/rerank', json=payload).status_code, 400)


if __name__ == '__main__':
    unittest.main()
