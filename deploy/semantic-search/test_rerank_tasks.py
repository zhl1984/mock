"""Durable per-image jobs use real repository, storage preparation and gateway validation."""
import io
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder
from reranker import MODEL, REVISION, RerankerGateway
from rerank_tasks import RerankTaskManager
from annotation import annotation_context


class TaskTest(unittest.TestCase):
    def setUp(self):
        """Only external GPU transport is replaced; all job and snapshot operations are real."""
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Repository(Path(self.tmp.name))
        self.svc = PlatformService(self.repo, Bucket(), Encoder(), dimension=3)
        self.manager = RerankTaskManager(self.svc)
        self.release = threading.Event()
        self.started = threading.Event()
        self.calls = []
        self.failing_ids = set()
        self.block = False
        self.revision = REVISION
        self.ids = []
        for color in ('red', 'blue', 'green'):
            output = io.BytesIO()
            Image.new('RGB', (32, 32), color).save(output, 'PNG')
            self.ids.append(self.svc.store_image(color+'.png', output.getvalue(), 'images/')['id'])
        self.snap = {'id': 'search', 'userId': 'u', 'query': {'text': 'red car', 'threshold': 0.6, 'sceneId': 1},
                     'hits': [{'sampleId': sid, 'score': 0.7, 'datasetIds': [1]} for sid in self.ids]}
        self.repo.change(lambda state: state['histories'].append(self.snap))
        self.transport = patch('reranker.RerankerClient.score', self.infer)
        self.transport.start()

    def tearDown(self):
        """Unblock before shutdown so no worker touches deleted temporary SQLite files."""
        self.release.set()
        self.manager.close()
        self.transport.stop()
        self.svc.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def infer(self, config, query, documents):
        """An event makes in-flight progress/pause observable without timing sleeps."""
        self.assertEqual(len(documents), 1)
        self.assertEqual(query, 'red car')
        sid = documents[0]['id']
        self.calls.append(sid)
        self.started.set()
        if self.block:
            self.assertTrue(self.release.wait(5), 'test did not release model transport')
        failures = [{'id': sid, 'reason': 'model failure'}] if sid in self.failing_ids else []
        scores = [] if failures else [{'id': sid, 'score': 0.8}]
        return {'model': MODEL, 'revision': self.revision, 'results': scores, 'failures': failures}

    def start(self, ids=None, threshold=None):
        """Use exactly the same scoped inputs as the public start endpoint."""
        return self.manager.start('search', 'u', self.ids if ids is None else ids, threshold)

    def test_annotation_prompt_is_durable_and_affects_only_new_tasks(self):
        old = self.manager.start('search', 'u', self.ids[:1], annotation_prompt=' old text\n', legacy_prompt=False)
        self.settled(old)
        self.repo.change(lambda state: state['settings']['multimodal'].update(scenePrompts={'1': 'changed'}))
        request = {'userId': 'u', 'searchId': 'search', 'taskId': old['id'], 'sampleId': self.ids[0]}
        self.assertEqual(annotation_context(self.repo.state(), request, self.repo)[3], ' old text\n')
        self.assertNotIn(' old text', str(self.repo.state()))
        repeated = self.manager.start('search', 'u', self.ids[:1], annotation_prompt=None, legacy_prompt=False)
        self.assertEqual(repeated['annotationPromptVersion'], old['annotationPromptVersion'])
        self.repo.change(lambda state: state['histories'].append({**self.snap, 'id': 'new-search'}))
        new = self.manager.start('new-search', 'u', self.ids[:1], annotation_prompt=None, legacy_prompt=False)
        self.settled(new)
        self.assertIsNone(new['annotationPromptVersion'])
        with self.assertRaisesRegex(ValueError, '未配置提示词'):
            annotation_context(self.repo.state(), {**request, 'searchId': 'new-search', 'taskId': new['id']}, self.repo)

    def settled(self, task):
        """A barrier in the one-worker executor waits for genuine work, not fake time."""
        self.manager.worker.submit(lambda: None).result(timeout=5)
        return self.manager.get(task['id'], 'u')

    def test_per_image_progress_pause_resume_and_original_snapshot(self):
        self.block = True
        task = self.start()
        self.assertEqual(task['status'], 'queued')
        self.assertIsNone(task['activeSampleId'])
        self.assertIsNone(task['threshold'])
        self.assertTrue(self.started.wait(5))
        current = self.manager.get(task['id'], 'u')
        self.assertEqual((current['completed'], current['activeSampleId']), (0, self.ids[0]))
        paused = self.manager.pause(task['id'], 'u')
        self.assertEqual(paused['status'], 'pausing')
        self.release.set()
        paused = self.settled(task)
        self.assertEqual((paused['status'], paused['completed'], paused['activeSampleId']), ('paused', 1, None))
        self.assertEqual(self.calls, self.ids[:1])
        self.manager.resume(task['id'], 'u')
        done = self.settled(task)
        self.assertEqual((done['status'], done['completed'], done['total']), ('done', 3, 3))
        self.assertEqual(self.calls, self.ids)
        snapshot = self.repo.state()['histories'][0]
        self.assertEqual(snapshot['hits'], self.snap['hits'])
        self.assertEqual(snapshot['rerank'], done)
        self.assertEqual(set(done), {'id', 'searchId', 'userId', 'status', 'sampleIds', 'results', 'failures',
                                    'activeSampleId', 'completed', 'total', 'model', 'revision', 'threshold',
                                    'annotationPromptVersion'})

    def test_scope_validation_and_owner_checks_before_inference(self):
        for user, ids in [('other', self.ids), ('u', []), ('u', self.ids*2), ('u', ['missing']), ('', self.ids)]:
            with self.assertRaises(ValueError):
                self.manager.start('search', user, ids)
        for value in (-1, 1.1, True, False, '0.5', float('nan'), float('inf'), -float('inf')):
            with self.assertRaises(ValueError):
                self.start(threshold=value)
        task = self.start(self.ids[:1])
        self.settled(task)
        for action in (self.manager.get, self.manager.pause, self.manager.resume):
            with self.assertRaises(ValueError):
                action(task['id'], 'other')
        with self.assertRaises(ValueError):
            self.manager.threshold(task['id'], 'other', 0.5)

    def test_legacy_settings_migrate_missing_default_without_overwriting_saved_value(self):
        """Gateway startup adds only the missing field to an already deployed configuration."""
        self.repo.change(lambda state: state['settings']['reranker'].pop('threshold', None))
        before = self.repo.state()
        RerankerGateway(self.svc)
        expected = before['settings']['reranker'] | {'threshold': 0.5}
        self.assertEqual(self.repo.state()['settings']['reranker'], expected)
        self.assertEqual(Repository(Path(self.tmp.name)).state()['settings']['reranker'], expected)
        self.repo.change(lambda state: state['settings']['reranker'].update(threshold=0.6))
        RerankerGateway(self.svc)
        self.assertEqual(self.repo.state()['settings']['reranker']['threshold'], 0.6)

    def test_default_threshold_change_keeps_inflight_scores_and_cached_snapshot(self):
        """A settings preference is independent of task filtering and model identity."""
        self.repo.change(lambda state: state['settings']['reranker'].update(threshold=0.2))
        self.block = True
        task = self.start(threshold=0.5)
        self.assertTrue(self.started.wait(5))
        _, pinned = self.repo.rerank_task(task['id'])
        self.assertEqual(set(pinned), {'enabled', 'endpoint', 'model', 'annotationPrompt'})
        self.repo.change(lambda state: state['settings']['reranker'].update(threshold=0.9))
        self.release.set()
        done = self.settled(task)
        self.assertEqual((done['status'], done['completed'], done['threshold']), ('done', 3, 0.5))
        self.assertEqual(len(done['results']), 3)
        self.assertNotIn('error', done)
        self.assertEqual(self.repo.state()['histories'][0]['hits'], self.snap['hits'])
        self.repo.change(lambda state: state['settings']['reranker'].update(threshold=0.4))
        self.assertEqual(self.start(threshold=0.5), done)
        self.assertEqual(self.repo.state()['histories'][0]['rerank'], done)
        self.assertEqual(self.calls, self.ids)

    def test_pinned_default_threshold_is_ignored_on_resume(self):
        """Persisted pins from before normalization can include an unrelated default preference."""
        self.block = True
        task = self.start()
        self.assertTrue(self.started.wait(5))
        self.manager.pause(task['id'], 'u')
        self.release.set()
        self.assertEqual(self.settled(task)['status'], 'paused')
        def add_default(state, value, config):
            """Retain genuine model settings while emulating an older persisted config shape."""
            return value, {**config, 'threshold': 0.2}
        self.repo.change_rerank(task['id'], add_default)
        self.repo.change(lambda state: state['settings']['reranker'].update(threshold=0.9))
        self.manager.resume(task['id'], 'u')
        done = self.settled(task)
        self.assertEqual((done['status'], done['completed'], done['threshold']), ('done', 3, None))
        self.assertEqual(self.calls, self.ids)

    def test_failures_are_explicit_retry_skips_success_and_counts_remain_genuine(self):
        self.failing_ids.add(self.ids[1])
        task = self.start()
        partial = self.settled(task)
        self.assertEqual((partial['status'], partial['completed']), ('partial', 3))
        self.assertEqual(partial['failures'], [{'sampleId': self.ids[1], 'reason': 'model failure'}])
        self.manager.resume(task['id'], 'u')
        self.assertEqual(self.settled(task)['failures'], partial['failures'])
        self.assertEqual(self.calls, self.ids)
        self.failing_ids.clear()
        self.manager.resume(task['id'], 'u', retry_failed=True)
        done = self.settled(task)
        self.assertEqual((done['status'], done['completed'], done['failures']), ('done', 3, []))
        self.assertEqual(self.calls, self.ids+[self.ids[1]])

    def test_threshold_and_candidates_use_current_task_without_erasing_old_source(self):
        self.svc.add_candidates('u', 'search', self.ids[:1])
        old = self.repo.state()['candidates'][0]['contexts'][0]
        task = self.start(self.ids[:1])
        self.settled(task)
        self.manager.threshold(task['id'], 'u', 0.9)
        with self.assertRaises(ValueError):
            self.svc.add_candidates('u', 'search', self.ids[:1])
        with self.assertRaises(ValueError):
            self.svc.add_candidates('u', 'search', self.ids[1:])
        self.manager.threshold(task['id'], 'u', 0.5)
        self.svc.add_candidates('u', 'search', self.ids[:1])
        contexts = self.repo.state()['candidates'][0]['contexts']
        self.assertEqual(contexts[0], old)
        self.assertEqual(len(contexts), 2)
        self.assertEqual({key: contexts[1][key] for key in ('rerankScore', 'rerankModel', 'rerankRevision', 'rerankThreshold')},
                         {'rerankScore': 0.8, 'rerankModel': MODEL, 'rerankRevision': REVISION, 'rerankThreshold': 0.5})
        self.svc.add_candidates('u', 'search', self.ids[:1])
        self.assertEqual(len(self.repo.state()['candidates'][0]['contexts']), 2)
        self.assertEqual(self.calls, self.ids[:1])

    def test_running_operations_are_locked_and_duplicate_start_does_not_queue_work(self):
        self.block = True
        task = self.start()
        self.assertTrue(self.started.wait(5))
        self.assertEqual(self.start()['id'], task['id'])
        with self.assertRaises(ValueError):
            self.start(self.ids[:1])
        with self.assertRaises(ValueError):
            self.manager.threshold(task['id'], 'u', 0.5)
        with self.assertRaises(ValueError):
            self.svc.add_candidates('u', 'search', self.ids)
        self.manager.pause(task['id'], 'u')
        with self.assertRaises(ValueError):
            self.manager.resume(task['id'], 'u')
        self.release.set()
        self.assertEqual(self.settled(task)['completed'], 1)

    def test_config_change_discards_inflight_result_and_blocks_resume(self):
        self.block = True
        task = self.start()
        self.assertTrue(self.started.wait(5))
        self.repo.change(lambda state: state['settings']['reranker'].update(enabled=False))
        self.release.set()
        paused = self.settled(task)
        self.assertEqual((paused['status'], paused['completed'], paused['results']), ('paused', 0, []))
        with self.assertRaises(ValueError):
            self.manager.resume(task['id'], 'u')
        self.repo.change(lambda state: state['settings']['reranker'].update(enabled=True))
        self.manager.resume(task['id'], 'u')
        self.assertEqual(self.settled(task)['status'], 'done')

    def test_repeated_start_reuses_success_cache_and_only_updates_terminal_threshold(self):
        """Repeated POST and reordered selections must not invoke inference for successful images."""
        task = self.start()
        done = self.settled(task)
        self.assertEqual(self.start(list(reversed(self.ids)))['id'], task['id'])
        changed = self.start(threshold=0.9)
        self.assertEqual((changed['id'], changed['status'], changed['threshold']), (task['id'], 'done', 0.9))
        self.assertEqual(changed['results'], done['results'])
        with self.assertRaises(ValueError):
            self.start(self.ids[:1])
        self.assertEqual(self.calls, self.ids)
        self.assertEqual(self.repo.state()['histories'][0]['rerank']['threshold'], 0.9)

    def test_all_failed_and_model_response_version_errors_never_produce_fake_scores(self):
        """A model outage completes as explicit failures, including wrong worker identity."""
        self.revision = 'wrong-worker'
        task = self.start()
        failed = self.settled(task)
        self.assertEqual((failed['status'], failed['completed'], failed['results']), ('failed', 3, []))
        self.assertEqual(len(failed['failures']), 3)
        self.revision = REVISION
        self.manager.resume(task['id'], 'u', retry_failed=True)
        self.assertEqual(self.settled(task)['status'], 'done')

    def test_restart_recovers_interrupted_job_and_pinned_version(self):
        self.block = True
        task = self.start()
        self.assertTrue(self.started.wait(5))
        self.manager.pause(task['id'], 'u')
        self.release.set()
        self.settled(task)
        self.manager.close()
        # Simulate a process loss after activeSampleId was durably published.
        def interrupt(state, value, config):
            value.update(status='running', activeSampleId=self.ids[1])
            return value, config
        self.repo.change_rerank(task['id'], interrupt)
        restored = Repository(Path(self.tmp.name))
        self.svc.repo = restored
        self.manager = RerankTaskManager(self.svc)
        paused = self.manager.get(task['id'], 'u')
        self.assertEqual((paused['status'], paused['completed'], paused['activeSampleId']), ('paused', 1, None))
        self.assertEqual(restored.state()['histories'][0]['rerank'], paused)
        self.manager.resume(task['id'], 'u')
        self.assertEqual(self.settled(task)['status'], 'done')
        self.assertEqual(self.calls, self.ids)
        def old_version(state, value, config):
            value.update(status='paused', revision='old-model')
            return value, config
        restored.change_rerank(task['id'], old_version)
        with self.assertRaises(ValueError):
            self.manager.resume(task['id'], 'u')


if __name__ == '__main__':
    unittest.main()
