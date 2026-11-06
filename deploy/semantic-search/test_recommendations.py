"""Recommendation regressions use genuine images/vectors, with only model inference replaced."""
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from repository import Repository, PUBLIC_ROOT
from service import PlatformService
import test_service
from test_service import Bucket, Encoder


class Generator:
    """Capture context crossing the model boundary without starting a GPU worker."""
    def __init__(self):
        self.calls = []
        self.phrases = ['红色图片', '红色图片', '没有命中']

    def generate(self, config, scene, histories, images, avoid):
        self.calls.append((scene, histories, images, avoid))
        return self.phrases


class RecommendationsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Repository(Path(self.tmp.name))
        self.svc = PlatformService(self.repo, Bucket(), Encoder(), dimension=3)
        self.generator = Generator()
        self.svc.recommender.generator = self.generator
        image = self.svc.store_image('red.png', test_service.ServiceTest.image(self), 'road-images/')
        self.image_id = image['id']
        self.ds = self.svc.create_dataset({'name': '真实图片', 'sceneIds': [1]}, [image['id']])
        self.svc.start_vectors(self.ds['id'])
        self.svc.worker.submit(lambda: None).result(timeout=5)
        self.query = {'sceneId': 1, 'datasetIds': [self.ds['id']], 'text': '',
                      'threshold': 0.6, 'suppress': False, 'candidate': 'all'}

    def tearDown(self):
        self.svc.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def recommend(self, user='u1', refresh=False):
        """Use the same public service contract as page entry and manual refresh."""
        return self.svc.recommend(user, self.query, '测试场景', refresh)

    def restart(self):
        """Reopen SQLite and the service while keeping the same real image bytes."""
        bucket = self.svc.storage
        self.svc.worker.shutdown(wait=True)
        self.repo = Repository(Path(self.tmp.name))
        self.svc = PlatformService(self.repo, bucket, Encoder(), dimension=3)
        self.generator = Generator()
        self.svc.recommender.generator = self.generator

    def test_dry_search_and_recommendations_never_write_history(self):
        result = self.svc.search('u1', {**self.query, 'text': '红色'}, record=False)
        self.assertEqual(len(result['hits']), 1)
        self.assertEqual(self.recommend()['phrases'], ['红色图片', '没有命中'])
        self.assertEqual(self.repo.state()['histories'], [])
        self.assertTrue(self.generator.calls[0][2][0].startswith(b'\xff\xd8'))

    def test_returning_visits_survive_time_and_service_restart(self):
        previous = self.recommend()['phrases']
        with patch('time.monotonic', return_value=time.monotonic() + 601):
            self.assertEqual(self.recommend(), {'phrases': previous, 'cached': True})
        self.assertEqual(len(self.generator.calls), 1)
        self.restart()
        with patch.object(self.generator, 'generate', side_effect=AssertionError('unexpected generation')), \
             patch.object(self.svc.encoder, 'encode_queries', side_effect=AssertionError('unexpected encoding')), \
             patch.object(self.svc.storage, 'get', side_effect=AssertionError('unexpected image read')):
            self.assertEqual(self.recommend(), {'phrases': previous, 'cached': True})
        self.assertTrue(self.recommend('u2')['phrases'])
        self.assertEqual(len(self.generator.calls), 1)

    def test_new_scope_is_empty_until_manual_refresh_and_keeps_prior_scope(self):
        previous = self.recommend()['phrases']
        self.query['threshold'] = 0.7
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(len(self.generator.calls), 1)
        self.generator.phrases = ['另一批图片']
        self.assertEqual(self.recommend(refresh=True)['phrases'], ['另一批图片'])
        self.assertEqual(self.generator.calls[-1][3], [])
        self.query['threshold'] = 0.6
        self.assertEqual(self.recommend()['phrases'], previous)
        self.recommend('u2')
        self.assertEqual(len(self.generator.calls), 3)

    def test_snapshot_scope_includes_filters_datasets_scene_and_models(self):
        self.recommend()
        second = self.svc.create_dataset({'name': '另一个数据集', 'sceneIds': [1]}, [self.image_id])
        self.repo.change(lambda s: s['datasets'][0].update(sceneIds=[1, 2]))
        for change in ({'datasetIds': [second['id']]}, {'sceneId': 2}, {'threshold': 0.8},
                       {'suppress': True}, {'candidate': 'out'}):
            with self.subTest(change=change):
                self.assertEqual(self.svc.recommend('u1', {**self.query, **change}, '场景')['phrases'], [])
        for key, value in (('model', '另一个检索模型'), ('endpoint', '另一个生成地址'),
                           ('generation-model', '另一个生成模型')):
            settings = self.repo.state()['settings']
            def change(state):
                """Change one actual model setting, preserving all other scope fields."""
                target = state['settings'] if key == 'model' else state['settings']['generation']
                target['model' if key == 'generation-model' else key] = value
            self.repo.change(change)
            self.assertEqual(self.recommend()['phrases'], [])
            self.repo.change(lambda s: s.update(settings=settings))
        self.assertEqual(len(self.generator.calls), 1)

    def test_dataset_order_duplicates_and_default_filters_share_snapshot(self):
        second = self.svc.create_dataset({'name': '另一个数据集', 'sceneIds': [1]}, [self.image_id])
        self.query = {'sceneId': 1, 'datasetIds': [self.ds['id'], second['id']], 'threshold': 1}
        previous = self.recommend()['phrases']
        self.query.update(datasetIds=[second['id'], self.ds['id'], second['id']], threshold=1.0,
                          suppress=False, candidate='all', text='新输入')
        self.assertEqual(self.recommend()['phrases'], previous)
        self.assertEqual(self.svc.recommend('u1', self.query, '已重命名场景')['phrases'], previous)
        self.assertEqual(len(self.generator.calls), 1)

    def test_disabled_generation_hides_saved_snapshot_without_inference(self):
        previous = self.recommend()['phrases']
        self.repo.change(lambda s: s['settings']['generation'].update(enabled=False))
        with patch.object(self.generator, 'generate', side_effect=AssertionError('unexpected generation')), \
             patch.object(self.svc.encoder, 'encode_queries', side_effect=AssertionError('unexpected encoding')), \
             patch.object(self.svc.storage, 'get', side_effect=AssertionError('unexpected image read')):
            self.assertEqual(self.recommend()['phrases'], [])
            self.assertEqual(self.recommend(refresh=True)['phrases'], [])
        self.repo.change(lambda s: s['settings']['generation'].update(enabled=True))
        self.assertEqual(self.recommend()['phrases'], previous)
        self.assertEqual(len(self.generator.calls), 1)

    def test_only_current_users_scoped_history_reaches_generator(self):
        for user, text in [('u1', '本人检索'), ('u2', '别人的检索')]:
            self.svc.search(user, {**self.query, 'text': text})
        self.recommend()
        self.assertEqual(self.generator.calls[-1][1], ['本人检索'])

    def test_no_hits_and_disabled_model_do_not_fake_recommendations(self):
        self.query['candidate'] = 'in'
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(self.generator.calls, [])
        self.repo.change(lambda s: s['settings']['generation'].update(enabled=False))
        self.query['candidate'] = 'all'
        self.assertEqual(self.recommend()['phrases'], [])

    def test_generation_failure_consumes_first_attempt_even_after_restart(self):
        def fail(*args):
            """Represent an unavailable external model, leaving repository behavior real."""
            raise ValueError('生成服务不可用')
        with patch.object(self.generator, 'generate', side_effect=fail) as generate:
            with self.assertRaisesRegex(ValueError, '生成服务不可用'):
                self.recommend()
            self.assertEqual(self.recommend()['phrases'], [])
            self.assertEqual(generate.call_count, 1)
        self.restart()
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(self.generator.calls, [])
        self.assertTrue(self.recommend(refresh=True)['phrases'])
        self.assertEqual(self.repo.state()['histories'], [])

    def test_empty_validation_consumes_first_attempt_and_manual_refresh_still_generates(self):
        self.svc.encoder.encode_queries = lambda texts: [[-1., 0., 0.] for _ in texts]
        self.assertEqual(self.recommend()['phrases'], [])
        self.svc.encoder = Encoder()
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(len(self.generator.calls), 1)
        self.restart()
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertTrue(self.recommend(refresh=True)['phrases'])
        self.assertEqual(len(self.generator.calls), 1)

    def test_unusable_scope_does_not_consume_initial_attempt(self):
        self.query['datasetIds'] = []
        self.assertEqual(self.recommend()['phrases'], [])
        self.query['datasetIds'] = [self.ds['id']]
        self.repo.change(lambda s: s['settings']['generation'].update(enabled=False))
        self.assertEqual(self.recommend()['phrases'], [])
        self.repo.change(lambda s: s['settings']['generation'].update(enabled=True))
        self.repo.change(lambda s: s['datasets'][0].update(vectorIds=[]))
        self.assertEqual(self.recommend()['phrases'], [])
        self.repo.change(lambda s: s['datasets'][0].update(vectorIds=[self.image_id]))
        self.query['candidate'] = 'in'
        self.assertEqual(self.recommend()['phrases'], [])
        self.query['candidate'] = 'all'
        with self.repo.connect() as db:
            vector = db.execute('SELECT data FROM vectors').fetchone()[0]
            db.execute('DELETE FROM vectors')
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(self.generator.calls, [])
        self.repo.put_vector(self.image_id, self.repo.state()['settings']['model'], vector)
        self.restart()
        self.assertTrue(self.recommend()['phrases'])

    def test_candidate_phrases_are_filtered_by_actual_cosine_threshold(self):
        self.svc.encoder.encode_queries = lambda texts: [
            [1., 0., 0.] if text == '红色图片' else [-1., 0., 0.] for text in texts]
        self.assertEqual(self.recommend()['phrases'], ['红色图片'])
        self.assertEqual(self.repo.state()['histories'], [])

    def test_refresh_remembers_displayed_batch_after_personal_history_changes(self):
        previous = self.recommend()['phrases']
        self.svc.search('u1', {**self.query, 'text': '本人新检索'})
        self.restart()
        self.generator.phrases = ['红色图片', '没有命中', '另一批图片']
        result = self.recommend(refresh=True)
        self.assertEqual(result['phrases'], ['另一批图片'])
        self.assertFalse(result['cached'])
        self.assertEqual(self.generator.calls[-1][3], previous)
        self.assertEqual(self.recommend()['phrases'], ['另一批图片'])
        self.assertEqual(len(self.generator.calls), 1)
        self.assertEqual(len(self.repo.state()['histories']), 1)

    def test_history_text_and_content_changes_keep_saved_phrases_without_inference(self):
        previous = self.recommend()['phrases']
        self.svc.search('u1', {**self.query, 'text': '本人新检索'})
        self.query['text'] = '其他输入'
        self.repo.change(lambda s: s['candidates'].append({'sampleId': self.image_id}))
        self.repo.change(lambda s: s['datasets'][0].update(vectorIds=[]))
        self.restart()
        before = self.repo.state()
        with patch.object(self.generator, 'generate', side_effect=AssertionError('unexpected generation')), \
             patch.object(self.svc.encoder, 'encode_queries', side_effect=AssertionError('unexpected encoding')), \
             patch.object(self.svc.storage, 'get', side_effect=AssertionError('unexpected image read')):
            self.assertEqual(self.recommend()['phrases'], previous)
        self.assertEqual(self.repo.state(), before)

    def test_failed_manual_refresh_keeps_persisted_previous_batch(self):
        previous = self.recommend()['phrases']
        with patch.object(self.generator, 'generate', side_effect=ValueError('生成失败')):
            with self.assertRaisesRegex(ValueError, '生成失败'):
                self.recommend(refresh=True)
        self.restart()
        self.assertEqual(self.recommend()['phrases'], previous)

    def test_manual_refresh_before_auto_also_initializes_account(self):
        self.assertTrue(self.recommend(refresh=True)['phrases'])
        self.query['threshold'] = 0.7
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(len(self.generator.calls), 1)

    def test_scope_changes_during_generation_never_poison_original_cache(self):
        self.query['candidate'] = 'out'
        generate = self.generator.generate
        def concurrent_change(*args):
            """Change candidate membership while inference is in flight."""
            self.repo.change(lambda s: s['candidates'].append({'sampleId': self.image_id}))
            return generate(*args)
        self.generator.generate = concurrent_change
        with self.assertRaisesRegex(ValueError, '范围已变化'):
            self.recommend()
        self.repo.change(lambda s: s.update(candidates=[]))
        self.generator.generate = generate
        self.assertEqual(self.recommend()['phrases'], [])
        result = self.recommend(refresh=True)
        self.assertFalse(result['cached'])
        self.assertTrue(result['phrases'])

    def test_history_change_during_manual_generation_does_not_replace_snapshot(self):
        previous = self.recommend()['phrases']
        generate = self.generator.generate
        def concurrent_search(*args):
            """A real user search changes the generation context during inference."""
            self.svc.search('u1', {**self.query, 'text': '并发检索'})
            return generate(*args)
        self.generator.phrases = ['另一批图片']
        self.generator.generate = concurrent_search
        with self.assertRaisesRegex(ValueError, '范围已变化'):
            self.recommend(refresh=True)
        self.restart()
        self.assertEqual(self.recommend()['phrases'], previous)

    def test_two_service_instances_claim_only_one_automatic_attempt(self):
        other = PlatformService(Repository(Path(self.tmp.name)), self.svc.storage, Encoder(), dimension=3)
        other_generator = Generator()
        other.recommender.generator = other_generator
        started, release = threading.Event(), threading.Event()
        generate = self.generator.generate
        def slow_generation(*args):
            """Hold the first inference while another service reads the same SQLite file."""
            started.set()
            if not release.wait(timeout=5):
                raise AssertionError('concurrent request did not complete')
            return generate(*args)
        self.generator.generate = slow_generation
        try:
            with ThreadPoolExecutor(max_workers=1) as worker:
                first = worker.submit(self.recommend)
                try:
                    self.assertTrue(started.wait(timeout=5))
                    result = other.recommend('u1', self.query, '测试场景')
                    self.assertEqual(result['phrases'], [])
                    self.assertEqual(other_generator.calls, [])
                finally:
                    release.set()
                self.assertTrue(first.result(timeout=5)['phrases'])
            self.assertEqual(len(self.generator.calls), 1)
            self.assertEqual(other.recommend('u1', self.query, '测试场景')['phrases'],
                             ['红色图片', '没有命中'])
        finally:
            other.worker.shutdown(wait=True)

    def test_snapshots_are_bounded_per_user_without_rearming_evicted_scope(self):
        self.recommend('u2')
        for index in range(65):
            self.query['threshold'] = index / 100
            self.generator.phrases = ['第%d批图片' % index]
            self.assertTrue(self.recommend(refresh=True)['phrases'])
        calls = len(self.generator.calls)
        self.query['threshold'] = 0
        self.assertEqual(self.recommend()['phrases'], [])
        self.query['threshold'] = 0.01
        self.assertEqual(self.recommend()['phrases'], ['第1批图片'])
        self.query['threshold'] = 0.6
        self.assertEqual(self.recommend('u2')['phrases'], ['红色图片', '没有命中'])
        self.assertEqual(len(self.generator.calls), calls)
        self.restart()
        self.query['threshold'] = 0
        self.assertEqual(self.recommend()['phrases'], [])
        self.assertEqual(self.repo.state()['histories'], [])

    def test_invalid_scope_and_generation_config_are_rejected(self):
        from generation import validate_generation
        with self.assertRaises(ValueError):
            validate_generation({'enabled': True, 'endpoint': 'http://169.254.169.254', 'model': 'x'})
        self.query['sceneId'] = 2
        with self.assertRaises(ValueError):
            self.recommend()
        config = self.repo.state()['settings']['generation']
        self.assertEqual(config['endpoint'], PUBLIC_ROOT + '/generation')


if __name__ == '__main__':
    unittest.main()
