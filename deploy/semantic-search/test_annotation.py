"""Temporary annotations validate model output, coordinates and the actual rerank scope."""
import json
import unittest
import threading
from types import SimpleNamespace
from unittest.mock import patch
import io
from PIL import Image
from annotation import TAG_KEYS, parse_annotation, check_scope, annotate_image
from multimodal import multimodal_defaults


def output():
    """The fixture contains all 18 fields and one real-shaped model detection."""
    return {'tags': {key: '不确定' for key in TAG_KEYS}, 'caption': '前方可见道路。',
            'objects': [{'label': 'car', 'bbox': [10, 20, 30, 40], 'score': 0.8}]}


class AnnotationTest(unittest.TestCase):
    def test_validates_all_fields_and_maps_model_pixels_back_to_original(self):
        result = parse_annotation(json.dumps(output()), 'image', (1000, 500), (100, 50))
        self.assertEqual(result['objects'][0]['bbox'], [100, 200, 300, 400])
        self.assertEqual(result['objects'][0]['score'], 0.8)
        value = output(); value['objects'][0].pop('score')
        self.assertIsNone(parse_annotation(json.dumps(value), 'image', (100, 50), (100, 50))['objects'][0]['score'])

    def test_annotation_requests_full_description_and_preserves_long_text(self):
        """Detailed captions survive unchanged and receive sufficient JSON generation budget."""
        task = {'id': 'task', 'userId': 'u', 'sampleIds': ['image'], 'threshold': 0.5,
                'results': [{'sampleId': 'image', 'rerankScore': 0.8}]}
        state = {'histories': [{'id': 'search', 'userId': 'u', 'rerank': task}],
                 'settings': {'multimodal': {**multimodal_defaults(), 'enabled': True}}}
        raw = io.BytesIO(); Image.new('RGB', (100, 50)).save(raw, 'PNG')
        service = SimpleNamespace(repo=SimpleNamespace(lock=threading.Lock(), state=lambda: state),
                                  image=lambda sample_id: {'objectKey': 'image'},
                                  storage=SimpleNamespace(get=lambda key: raw.getvalue()))
        value = output(); value['caption'] = '前方道路平直，车道线清晰，两侧护栏沿道路延伸。' * 8
        value['tags']['sceneDescription'] = value['caption']
        with patch('annotation.MultimodalClient') as client:
            client.return_value.complete.return_value = {'choices': [{'message': {'content': json.dumps(value)}}]}
            result = annotate_image(service, {'userId': 'u', 'searchId': 'search', 'taskId': 'task', 'sampleId': 'image'})
            request = client.return_value.complete.call_args.args[1]
        self.assertEqual(result['caption'], value['caption'])
        self.assertEqual(result['tags']['sceneDescription'], value['caption'])
        self.assertEqual(request['max_tokens'], 4096)
        prompt = request['messages'][0]['content'][0]['text']
        self.assertNotIn('at most 60', prompt)
        self.assertIn('detailed', prompt)

    def test_invalid_groups_do_not_discard_other_valid_groups(self):
        invalid = []
        value = output(); value['tags'].pop(TAG_KEYS[0]); invalid.append(value)
        for patch in ({'label': 'pedestrian'}, {'bbox': [-1, 0, 30, 40]}, {'bbox': [30, 20, 10, 40]}, {'score': 1.5}, {'score': True}):
            value = output(); value['objects'][0].update(patch); invalid.append(value)
        for value in invalid:
            result = parse_annotation(json.dumps(value), 'image', (100, 50), (100, 50))
            key = 'tags' if len(value['tags']) != 18 else 'objects'
            self.assertIn(key, result['sectionErrors'])
            self.assertEqual(result['caption'], value['caption'])
            if key == 'objects':
                self.assertEqual(result['objects'], [])
                self.assertEqual(result['tags'], value['tags'])
        with self.assertRaises(ValueError): parse_annotation('not JSON', 'image', (100, 50), (100, 50))

    def test_missing_detection_list_retains_caption_and_tags(self):
        value = output(); value['objects'] = None
        result = parse_annotation(json.dumps(value), 'image', (100, 50), (100, 50))
        self.assertEqual(result['caption'], value['caption'])
        self.assertEqual(result['tags'], value['tags'])
        self.assertIn('objects', result['sectionErrors'])

    def test_caption_failure_is_independent_and_all_invalid_still_fails(self):
        value = output(); value['caption'] = ''
        result = parse_annotation(json.dumps(value), 'image', (100, 50), (100, 50))
        self.assertIn('caption', result['sectionErrors'])
        self.assertEqual(len(result['objects']), 1)
        self.assertEqual(result['tags'], value['tags'])
        with self.assertRaises(ValueError): parse_annotation('{}', 'image', (100, 50), (100, 50))

    def test_only_current_owned_successful_over_threshold_members_are_allowed(self):
        task = {'id': 'task', 'userId': 'u', 'sampleIds': ['image'], 'threshold': 0.5,
                'results': [{'sampleId': 'image', 'rerankScore': 0.8}]}
        state = {'histories': [{'id': 'search', 'userId': 'u', 'rerank': task}]}
        request = {'userId': 'u', 'searchId': 'search', 'taskId': 'task', 'sampleId': 'image'}
        self.assertEqual(check_scope(state, request), 'image')
        for patch in ({'userId': 'other'}, {'sampleId': 'unknown'}, {'taskId': 'old'}):
            with self.assertRaises(ValueError): check_scope(state, {**request, **patch})
        task['threshold'] = 0.9
        with self.assertRaises(ValueError): check_scope(state, request)


if __name__ == '__main__': unittest.main()
