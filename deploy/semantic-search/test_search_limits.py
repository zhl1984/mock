"""Recall always filters vectors before suppression and ignores the obsolete limit."""
import tempfile
import unittest
from pathlib import Path
import numpy as np
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder


class SearchLimitTest(unittest.TestCase):
    def setUp(self):
        """Use stored vectors with independently known ranking and one near-duplicate pair."""
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Repository(Path(self.tmp.name))
        self.svc = PlatformService(self.repo, Bucket(), Encoder(), dimension=3)
        self.query = {'text': 'car', 'sceneId': 1, 'datasetIds': [1], 'threshold': 0.99,
                      'candidate': 'all', 'suppress': True, 'limit': 20}
        model = self.repo.state()['settings']['model']
        ids = ['top-a', 'top-b'] + ['low-%02d' % i for i in range(25)]
        for index, sid in enumerate(ids):
            # The top two are identical; all others are low-confidence legacy rejections.
            vector = [1., 0., 0.] if index < 2 else [0.5-index*0.01, 0.5, 0.]
            self.repo.put_vector(sid, model, np.asarray(vector, dtype=np.float32).tobytes())
        self.repo.change(lambda state: state['datasets'].append({'id': 1, 'sceneIds': [1], 'vectorIds': ids}))

    def tearDown(self):
        """The vector service owns its executor even though these tests only query it."""
        self.svc.worker.shutdown(wait=True)
        self.tmp.cleanup()

    def test_threshold_filters_before_suppression_even_with_legacy_limit(self):
        """Rejected low scores must not inflate matched or suppressed counts."""
        result = self.svc.search('u', self.query)
        self.assertEqual([hit['sampleId'] for hit in result['hits']], ['top-a'])
        self.assertEqual(result['matched'], 2)
        self.assertEqual(result['suppressed'], 1)
        self.assertEqual(self.repo.state()['histories'][0], result)

    def test_recall_has_no_top_n_cap_with_or_without_legacy_limit(self):
        """More than twenty passing vectors remain available for frontend task selection."""
        query = {key: value for key, value in self.query.items() if key != 'limit'}
        query['threshold'] = 0.1
        for extra in ({}, {'limit': 20}, {'limit': 50}, {'limit': 100}):
            with self.subTest(extra=extra):
                result = self.svc.search('u', {**query, **extra})
                self.assertEqual(len(result['hits']), 26)
                self.assertEqual(result['hits'][0]['sampleId'], 'top-a')
                self.assertEqual(result['hits'][-1]['sampleId'], 'low-24')
                self.assertEqual((result['matched'], result['suppressed']), (27, 1))

    def test_threshold_is_inclusive_and_suppression_remains_optional(self):
        """Exactly-on-threshold images survive; only suppression removes duplicates."""
        result = self.svc.search('u', {**self.query, 'threshold': 1, 'suppress': False})
        self.assertEqual([hit['sampleId'] for hit in result['hits']], ['top-a', 'top-b'])
        self.assertEqual((result['matched'], result['suppressed']), (2, 0))
        result = self.svc.search('u', {**self.query, 'threshold': 0.1, 'suppress': False})
        self.assertEqual((len(result['hits']), result['matched'], result['suppressed']), (27, 27, 0))

    def test_recommendation_probes_ignore_limit_and_keep_old_threshold_without_history(self):
        """Recommendation probes share recall semantics without writing a snapshot."""
        result = self.svc.search('u', self.query, record=False)
        self.assertEqual([hit['sampleId'] for hit in result['hits']], ['top-a'])
        self.assertEqual(self.repo.state()['histories'], [])
        legacy = {key: value for key, value in self.query.items() if key != 'limit'}
        self.assertEqual([hit['sampleId'] for hit in self.svc.search('u', legacy)['hits']], ['top-a'])

    def test_obsolete_limit_values_cannot_change_recall(self):
        """The removed field neither bypasses the threshold nor rejects older requests."""
        for limit in (None, 0, 10, True, 20.0, '20', 101):
            with self.subTest(limit=limit):
                result = self.svc.search('u', {**self.query, 'limit': limit})
                self.assertEqual([hit['sampleId'] for hit in result['hits']], ['top-a'])
                self.assertEqual((result['matched'], result['suppressed']), (2, 1))


if __name__ == '__main__':
    unittest.main()
