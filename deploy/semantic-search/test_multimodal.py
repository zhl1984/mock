"""Model configuration, bounded visual input and truthful connection probes."""
import base64
import io
import unittest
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

    def test_probe_uses_image_and_checks_actual_model_answer(self):
        class Client(MultimodalClient):
            def complete(self, config, value):
                self.request = value
                return {'model': MODEL, 'revision': REVISION, 'choices': [{'message': {'role': 'assistant', 'content': '红色'}}]}
        client = Client()
        self.assertTrue(client.test(multimodal_defaults())['ok'])
        self.assertEqual(client.request['messages'][0]['content'][1]['type'], 'image_url')


if __name__ == '__main__': unittest.main()
