"""Model configuration, bounded visual input and truthful connection probes."""
import base64
import io
import json
import os
import unittest
import urllib.error
from unittest.mock import patch
from PIL import Image
from multimodal import MODEL, REVISION, MultimodalClient, multimodal_defaults, validate_config, validate_request


def payload():
    """Use actual pixels, not a string shaped like an image."""
    output = io.BytesIO()
    Image.new('RGB', (64, 64), 'red').save(output, 'PNG')
    return {'model': MODEL, 'messages': [{'role': 'user', 'content': [
        {'type': 'text', 'text': '描述图片'},
        {'type': 'image_url', 'image_url': {'url': 'data:image/png;base64,' + base64.b64encode(output.getvalue()).decode()}}
    ]}], 'max_tokens': 128, 'temperature': 0}


class MultimodalTest(unittest.TestCase):
    def test_complete_waits_for_full_generation_and_keeps_explicit_override(self):
        """Long schema generation must outlive the previous 100-second bridge limit."""
        answer = {'model': MODEL, 'revision': REVISION, 'choices': [{'message': {'content': '完整结构'}}]}
        with patch.dict(os.environ, {}, clear=True), patch('multimodal.urllib.request.urlopen') as opened:
            opened.return_value.__enter__.return_value.read.return_value = json.dumps(answer).encode()
            self.assertEqual(MultimodalClient().complete({**multimodal_defaults(), 'enabled': True}, payload()), answer)
            self.assertEqual(opened.call_args.kwargs['timeout'], 600)
            with patch.dict(os.environ, {'ANNOTATION_MULTIMODAL_TIMEOUT': '720'}):
                MultimodalClient().complete({**multimodal_defaults(), 'enabled': True}, payload())
                self.assertEqual(opened.call_args.kwargs['timeout'], 720)

    def test_complete_distinguishes_timeout_queue_rejection_and_connection_failure(self):
        """Gateway errors must preserve why a valid model request did not finish."""
        errors = [
            (TimeoutError('read timed out'), '超时'),
            (urllib.error.URLError(TimeoutError('read timed out')), '超时'),
            (urllib.error.URLError(ConnectionRefusedError('refused')), '无法连接'),
            (urllib.error.HTTPError('http://worker', 503, 'busy', {}, io.BytesIO(b'{"message":"queue full"}')), '繁忙'),
            (urllib.error.HTTPError('http://worker', 400, 'invalid', {}, io.BytesIO(b'{"message":"input exceeds the 4096 token limit"}')), 'input exceeds the 4096 token limit'),
            (urllib.error.HTTPError('http://worker', 502, 'bad gateway', {}, io.BytesIO(b'upstream failed')), 'HTTP 502'),
        ]
        for error, expected in errors:
            with self.subTest(expected=expected), patch('multimodal.urllib.request.urlopen', side_effect=error):
                with self.assertRaisesRegex(ValueError, expected):
                    MultimodalClient().complete({**multimodal_defaults(), 'enabled': True}, payload())

    def test_config_rejects_uninstalled_targets_and_keeps_disabled_drafts(self):
        self.assertFalse(multimodal_defaults()['enabled'])
        config = {**multimodal_defaults(), 'enabled': True}
        self.assertEqual(validate_config(config), config)
        for patch in ({'endpoint': 'http://169.254.169.254'}, {'model': 'fake'}, {'enabled': 'true'}):
            with self.assertRaises(ValueError): validate_config({**config, **patch})
        self.assertEqual(validate_config({'enabled': False, 'endpoint': '', 'model': ''})['model'], '')

    def test_scene_prompt_validation_preserves_independent_templates(self):
        config = {**multimodal_defaults(), 'enabled': True, 'scenePrompts': {'1': '道路提示词', '2': '场景二提示词'}}
        self.assertEqual(validate_config(config)['scenePrompts'], config['scenePrompts'])
        for prompts in ({'1': ''}, {'1': '  '}, {'0': 'bad'}, {'one': 'bad'}, {'1': 'x' * 3801}, [], {'1': None}):
            with self.assertRaises(ValueError): validate_config({**config, 'scenePrompts': prompts})

    def test_visual_input_rejects_urls_large_context_and_invalid_numbers(self):
        messages, tokens, temperature = validate_request(payload())
        self.assertEqual((tokens, temperature), (128, 0))
        self.assertEqual(messages[0]['content'][1]['type'], 'image')
        for url in ('http://example.com/a.jpg', 'file:///etc/passwd', 'data:image/png;base64,bad'):
            value = payload(); value['messages'][0]['content'][1]['image_url']['url'] = url
            with self.assertRaises(ValueError): validate_request(value)
        for key, value in [('max_tokens', True), ('max_tokens', 4097), ('temperature', float('nan')), ('model', 'other')]:
            with self.assertRaises(ValueError): validate_request({**payload(), key: value})
        value = payload(); value['messages'][0]['content'] *= 2
        with self.assertRaises(ValueError): validate_request(value)

    def test_detailed_annotation_output_budget_is_accepted(self):
        self.assertEqual(validate_request({**payload(), 'max_tokens': 4096})[1], 4096)

    def test_structure_instruction_does_not_count_as_user_prompt(self):
        prompt = '"字段"\n' * 799 + '😀' * 5
        system = {'role': 'system', 'content': '提取用户提示词中的字段结构'}
        user = {'role': 'user', 'content': prompt}
        value = {**payload(), 'messages': [system, user]}
        messages, _, _ = validate_request(value)
        self.assertEqual(messages, [system, {'role': 'user', 'content': [{'type': 'text', 'text': prompt}]}])
        for invalid in ([system, {**user, 'content': prompt + '😀'}],
                        [{**system, 'content': 'x' * 1025}, user],
                        [system, payload()['messages'][0]], [user, system]):
            with self.subTest(roles=[item['role'] for item in invalid]), self.assertRaises(ValueError):
                validate_request({**value, 'messages': invalid})

    def test_probe_uses_image_and_checks_actual_model_answer(self):
        class Client(MultimodalClient):
            def __init__(self):
                self.answers = iter(('Circle.', '方形'))
                self.images = []

            def complete(self, config, value):
                content = value['messages'][0]['content']
                encoded = content[1]['image_url']['url'].split(',', 1)[1]
                self.images.append(Image.open(io.BytesIO(base64.b64decode(encoded))))
                return {'model': MODEL, 'revision': REVISION, 'choices': [{'message': {'role': 'assistant', 'content': next(self.answers)}}]}
        client = Client()
        self.assertTrue(client.test(multimodal_defaults())['ok'])
        self.assertEqual([image.getpixel((48, 48)) for image in client.images], [(255, 255, 255), (0, 0, 0)])
        # A text-only response can guess one image, but must fail when shapes swap.
        client = Client()
        client.answers = iter(('circle', 'circle'))
        with self.assertRaisesRegex(ValueError, '视觉探针回答未通过'):
            client.test(multimodal_defaults())


if __name__ == '__main__': unittest.main()
