"""Generation transport parsing and inline-image boundary tests never load GPU weights."""
import unittest
from generation import GenerationClient, generation_defaults
from generation_server import validate_request


class GenerationTest(unittest.TestCase):
    def test_parse_deduplicate_and_reject_unstructured_model_output(self):
        client = GenerationClient()
        client.complete = lambda *args, **kwargs: '```json\n["道路上的汽车", "道路上的汽车", 42]\n```'
        self.assertEqual(client.generate(generation_defaults(), '其他', [], [], []), ['道路上的汽车'])
        client.complete = lambda *args, **kwargs: '模型没有返回JSON'
        with self.assertRaisesRegex(ValueError, '有效推荐短语'):
            client.generate(generation_defaults(), '其他', [], [], [])

    def test_nested_invalid_messages_and_remote_images_are_rejected(self):
        base = {'model': generation_defaults()['model'], 'messages': [{'role': 'user', 'content': []}]}
        for messages in [[None], [{'role': 'user', 'content': [{'type': 'image_url', 'image_url': None}]}],
                         [{'role': 'user', 'content': [{'type': 'image_url', 'image_url': {'url': 'https://example.com/a.jpg'}}]}]]:
            with self.assertRaises(ValueError):
                validate_request({**base, 'messages': messages})

    def test_valid_text_request_preserves_model_controls(self):
        result = validate_request({'model': generation_defaults()['model'], 'messages': [
            {'role': 'user', 'content': [{'type': 'text', 'text': '连接成功'}]}], 'max_tokens': 24})
        self.assertEqual(result[1], 24)


if __name__ == '__main__':
    unittest.main()
