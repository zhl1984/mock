"""Additive config and visual API contracts without changing retrieval or recommendations."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from app import create_app
from multimodal import MODEL, REVISION, MultimodalClient, multimodal_defaults
from multimodal_server import create_app as create_worker
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder
from test_multimodal import payload


class MultimodalHttpTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        bucket = Bucket()
        bucket.bucket = 'annotation-images'
        self.service = PlatformService(Repository(Path(self.tmp.name)), bucket, Encoder(), dimension=3)
        self.context = TestClient(create_app(self.service))
        self.client = self.context.__enter__()

    def tearDown(self):
        self.context.__exit__(None, None, None)
        self.service.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def test_old_config_preserves_multimodal_and_invalid_targets_never_save(self):
        settings = self.service.repo.state()['settings']
        self.assertEqual(settings['multimodal'], multimodal_defaults())
        settings['multimodal']['enabled'] = True
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        settings.pop('multimodal')
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        self.assertTrue(Repository(Path(self.tmp.name)).state()['settings']['multimodal']['enabled'])
        before = self.service.repo.state()
        settings['multimodal'] = {**multimodal_defaults(), 'enabled': True, 'endpoint': 'http://example.com'}
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 400)
        self.assertEqual(self.service.repo.state(), before)

    def test_probe_checks_visual_inference_but_does_not_save_draft(self):
        config = {**multimodal_defaults(), 'enabled': True}
        result = {'ok': True, 'model': MODEL, 'revision': REVISION}
        with patch.object(MultimodalClient, 'test', return_value=result) as probe:
            response = self.client.post('/api/platform/test/multimodal', json=config)
            probe.assert_called_once_with(config)
            self.assertEqual(response.json()['data']['model'], MODEL)
            self.assertGreaterEqual(response.json()['data']['elapsedMs'], 0)
        self.assertFalse(self.service.repo.state()['settings']['multimodal']['enabled'])

    def test_prompt_template_and_scene_prompts_save_without_erasing_older_client_values(self):
        default = self.client.get('/api/platform/multimodal/prompt-template')
        self.assertEqual(default.status_code, 200)
        self.assertIn('{image_width}', default.json()['data']['prompt'])
        before = self.service.repo.state()
        settings = before['settings']
        settings['multimodal']['scenePrompts'] = {'1': '道路提示词', '2': '第二场景提示词'}
        self.assertEqual(self.client.put('/api/platform/settings', json=settings).status_code, 200)
        old_client = self.service.repo.state()['settings']
        old_client['multimodal'].pop('scenePrompts')
        self.assertEqual(self.client.put('/api/platform/settings', json=old_client).status_code, 200)
        self.assertEqual(self.service.repo.state()['settings']['multimodal']['scenePrompts'], {'1': '道路提示词', '2': '第二场景提示词'})
        invalid = self.service.repo.state()['settings']
        invalid['multimodal']['scenePrompts']['2'] = '  '
        before = self.service.repo.state()
        self.assertEqual(self.client.put('/api/platform/settings', json=invalid).status_code, 400)
        self.assertEqual(self.service.repo.state(), before)
        restored = Repository(Path(self.tmp.name)).state()
        self.assertEqual(restored['settings']['multimodal']['scenePrompts'], {'1': '道路提示词', '2': '第二场景提示词'})

    def test_worker_validates_pixels_and_returns_model_identity(self):
        class Engine:
            def complete_batch(self, messages, tokens, temperature):
                return ['红色图片'] * len(messages)
        with TestClient(create_worker(Engine())) as worker:
            response = worker.post('/v1/chat/completions', json=payload())
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['revision'], REVISION)
            self.assertEqual(response.json()['choices'][0]['message']['content'], '红色图片')
            invalid = payload(); invalid['messages'][0]['content'][1]['image_url']['url'] = 'http://example.com/a.png'
            self.assertEqual(worker.post('/v1/chat/completions', json=invalid).status_code, 400)
            self.assertEqual(worker.post('/v1/chat/completions', content='not json').status_code, 400)


if __name__ == '__main__': unittest.main()
