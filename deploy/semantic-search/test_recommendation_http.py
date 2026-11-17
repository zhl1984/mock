"""HTTP contract for persisted generation settings and model recommendation failures."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from app import create_app
from generation import generation_defaults
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder
import test_service
from test_recommendations import Generator


class RecommendationHttpTest(unittest.TestCase):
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

    def indexed_request(self):
        """Exercise HTTP recommendations with a genuine uploaded image and persisted vector."""
        image = self.svc.store_image('red.png', test_service.ServiceTest.image(self), 'road-images/')
        dataset = self.svc.create_dataset({'name': '真实图片', 'sceneIds': [1]}, [image['id']])
        self.svc.start_vectors(dataset['id'])
        self.svc.worker.submit(lambda: None).result(timeout=5)
        self.svc.recommender.generator = Generator()
        return {'userId': 'u1', 'sceneName': '测试场景', 'refresh': False,
                'query': {'sceneId': 1, 'datasetIds': [dataset['id']], 'threshold': 0.6,
                          'text': '', 'suppress': False, 'candidate': 'all'}}

    def test_first_visit_restart_scope_reads_and_manual_refresh_contract(self):
        request = self.indexed_request()
        generator = self.svc.recommender.generator
        first = self.client.post('/api/platform/recommendations', json=request)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()['data'], {'phrases': ['红色图片', '没有命中'], 'cached': False})
        self.client.close()
        self.svc.worker.shutdown(wait=True)
        self.svc = PlatformService(Repository(Path(self.tmp.name)), self.bucket, Encoder(), dimension=3)
        self.svc.recommender.generator = generator
        self.client = TestClient(create_app(self.svc))
        saved = self.client.post('/api/platform/recommendations', json=request)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json()['data'], {'phrases': ['红色图片', '没有命中'], 'cached': True})
        request['query']['threshold'] = 0.7
        empty = self.client.post('/api/platform/recommendations', json=request)
        self.assertEqual(empty.status_code, 200)
        self.assertEqual(empty.json()['data']['phrases'], [])
        self.assertEqual(len(generator.calls), 1)
        generator.phrases = ['另一批图片']
        manual = self.client.post('/api/platform/recommendations', json={**request, 'refresh': True})
        self.assertEqual(manual.status_code, 200)
        self.assertEqual(manual.json()['data'], {'phrases': ['另一批图片'], 'cached': False})
        self.assertEqual(len(generator.calls), 2)
        self.assertEqual(self.svc.repo.state()['histories'], [])

    def test_failed_first_request_reports_error_and_does_not_automatically_retry(self):
        request = self.indexed_request()
        with patch.object(self.svc.recommender.generator, 'generate', side_effect=ValueError('生成不可用')) as generate:
            failed = self.client.post('/api/platform/recommendations', json=request)
            self.assertEqual(failed.status_code, 400)
            self.assertEqual(failed.json()['message'], '生成不可用')
            returning = self.client.post('/api/platform/recommendations', json=request)
            self.assertEqual(returning.status_code, 200)
            self.assertEqual(returning.json()['data']['phrases'], [])
            self.assertEqual(generate.call_count, 1)
        self.assertEqual(self.svc.repo.state()['histories'], [])

    def test_generation_config_validation_and_persistence(self):
        config = self.svc.repo.state()['settings']
        config['generation']['endpoint'] = 'http://169.254.169.254'
        self.assertEqual(self.client.put('/api/platform/settings', json=config).status_code, 400)
        config['generation'] = generation_defaults()
        self.assertEqual(self.client.put('/api/platform/settings', json=config).status_code, 200)
        self.assertEqual(Repository(Path(self.tmp.name)).state()['settings']['generation'], generation_defaults())

    def test_model_connection_probe_and_no_scope_response(self):
        self.svc.recommender.generator.test = lambda config: {'ok': True, 'model': config['model']}
        result = self.client.post('/api/platform/test/generation', json=generation_defaults())
        self.assertEqual(result.status_code, 200)
        self.assertTrue(result.json()['data']['ok'])
        result = self.client.post('/api/platform/recommendations', json={'userId': 'u', 'sceneName': '其他',
            'query': {'sceneId': 1, 'datasetIds': [], 'threshold': 0.6}})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()['data']['phrases'], [])
        self.assertEqual(self.client.post('/api/platform/recommendations', json={}).status_code, 400)


if __name__ == '__main__':
    unittest.main()
