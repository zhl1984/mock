"""Bounded transport and per-image failures can be checked without loading model weights."""
import base64
import io
import json
import unittest
from unittest.mock import patch
from PIL import Image
from reranker import MODEL, REVISION, RerankerClient, reranker_defaults, validate_reranker, validate_scores
from reranker_server import validate_request, score_documents


def image_data():
    """A genuinely decodable inline image exercises the worker's input boundary."""
    out = io.BytesIO()
    Image.new('RGB', (32, 48), 'red').save(out, 'JPEG')
    return 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode()


class RerankerTest(unittest.TestCase):
    def payload(self):
        """Minimal external request uses no URL or local file path."""
        return {'model': MODEL, 'query': '红色图片', 'documents': [{'id': 'one', 'image': image_data()}]}

    def test_config_limits_endpoint_and_model(self):
        self.assertEqual(validate_reranker(reranker_defaults()), reranker_defaults())
        for change in ({'endpoint': 'http://169.254.169.254'}, {'model': 'other'}, {'enabled': 1}):
            with self.assertRaises(ValueError):
                validate_reranker({**reranker_defaults(), **change})

    def test_default_threshold_normalizes_legacy_config_and_preserves_probabilities(self):
        """A missing default stays unfiltered; valid inclusive bounds survive settings saves."""
        self.assertEqual(reranker_defaults()['threshold'], 0.5)
        legacy = {key: value for key, value in reranker_defaults().items() if key != 'threshold'}
        self.assertEqual(validate_reranker(legacy), reranker_defaults())
        for threshold in (0, 0.5, 1):
            with self.subTest(threshold=threshold):
                self.assertEqual(validate_reranker({**legacy, 'threshold': threshold})['threshold'], threshold)

    def test_invalid_default_thresholds_are_rejected_even_when_disabled(self):
        """Settings accept only null or finite numeric probabilities, never bool/string values."""
        for enabled in (True, False):
            for threshold in (None, -0.1, 1.1, True, False, '0.5', [], {}, float('nan'), float('inf'), -float('inf')):
                with self.subTest(enabled=enabled, threshold=threshold), self.assertRaises(ValueError):
                    validate_reranker({**reranker_defaults(), 'enabled': enabled, 'threshold': threshold})

    def test_default_threshold_does_not_filter_scores_or_enter_model_request(self):
        """The gateway transports all genuine scores; a preference is not an inference parameter."""
        with patch('urllib.request.urlopen') as transport:
            transport.return_value.__enter__.return_value.read.return_value = json.dumps(self.result()).encode()
            result = RerankerClient().score({**reranker_defaults(), 'threshold': 0.9}, 'query', self.payload()['documents'])
        self.assertEqual(result, self.result())
        self.assertEqual(set(json.loads(transport.call_args.args[0].data)), {'model', 'query', 'documents'})

    def test_valid_image_and_trimmed_query(self):
        query, documents = validate_request(self.payload())
        self.assertEqual(query, '红色图片')
        self.assertEqual(documents[0]['id'], 'one')
        self.assertEqual(documents[0]['image'].size, (32, 48))

    def test_rejects_query_model_and_batch_errors(self):
        for change in ({'query': ''}, {'query': 'a' * 1001}, {'model': 'other'},
                       {'documents': []}, {'documents': [self.payload()['documents'][0]] * 101}):
            with self.assertRaises(ValueError):
                validate_request({**self.payload(), **change})

    def test_rejects_remote_paths_bad_images_and_duplicate_ids(self):
        for image in ('http://example.com/a.jpg', 'file:///etc/passwd', image_data()[:-10]):
            with self.assertRaises(ValueError):
                validate_request({**self.payload(), 'documents': [{'id': 'x', 'image': image}]})
        with self.assertRaises(ValueError):
            validate_request({**self.payload(), 'documents': self.payload()['documents'] * 2})

    def test_failed_inference_is_not_assigned_a_fake_score(self):
        class Engine:
            def score(self, query, image):
                if image == 'broken':
                    raise RuntimeError('decode failed')
                return 0.75
        with self.assertLogs(level="ERROR"):
            result = score_documents(Engine(), 'query', [{'id': 'ok', 'image': 'good'}, {'id': 'bad', 'image': 'broken'}])
        self.assertEqual(result['results'], [{'id': 'ok', 'score': 0.75}])
        self.assertEqual([x['id'] for x in result['failures']], ['bad'])
        self.assertEqual(result['revision'], REVISION)

    def result(self):
        """Expected server contract must account for every requested image once."""
        return {'model': MODEL, 'revision': REVISION, 'results': [{'id': 'one', 'score': 0.8}], 'failures': []}

    def test_scores_accept_actual_finite_probability_only(self):
        self.assertEqual(validate_scores(self.result(), ['one'])['results'][0]['score'], 0.8)
        for score in (float('nan'), float('inf'), -0.1, 1.1, True, '0.8'):
            with self.assertRaises(ValueError):
                validate_scores({**self.result(), 'results': [{'id': 'one', 'score': score}]}, ['one'])

    def test_unknown_missing_duplicate_and_wrong_revision_scores_are_rejected(self):
        for change in ({'revision': 'unknown'}, {'results': []}, {'results': [{'id': 'other', 'score': 0.5}]},
                       {'failures': [{'id': 'one', 'reason': 'failed'}]}):
            with self.assertRaises(ValueError):
                validate_scores({**self.result(), **change}, ['one'])

    def test_timeout_surfaces_error_and_disabled_configuration_does_not_infer(self):
        with patch('urllib.request.urlopen', side_effect=TimeoutError):
            with self.assertRaisesRegex(ValueError, '超时'):
                RerankerClient().score(reranker_defaults(), 'query', self.payload()['documents'])
        with self.assertRaisesRegex(ValueError, '未启用'):
            RerankerClient().score({**reranker_defaults(), 'enabled': False}, 'query', self.payload()['documents'])


if __name__ == '__main__':
    unittest.main()
