"""Serve a registered local Qwen text checkpoint using the existing scoring contract."""
import os
from pathlib import Path
from reranker_server import create_app

MODEL = 'Qwen3-Reranker-0.6B'


def validate_text_request(payload):
    """Accept bounded descriptions and require unique, stable sample IDs."""
    if not isinstance(payload, dict) or payload.get('model') != MODEL:
        raise ValueError('重排模型不匹配')
    query, documents = payload.get('query'), payload.get('documents')
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 1000:
        raise ValueError('重排查询长度无效')
    if not isinstance(documents, list) or not 1 <= len(documents) <= 100:
        raise ValueError('重排批次必须为1至100条描述')
    seen = set()
    for item in documents:
        if not isinstance(item, dict):
            raise ValueError('重排样本无效')
        sid, text = item.get('id'), item.get('text')
        if (not isinstance(sid, str) or not 1 <= len(sid) <= 100 or sid in seen or
                not isinstance(text, str) or not 1 <= len(text.strip()) <= 8000 or 'image' in item):
            raise ValueError('重排样本 ID 或描述无效')
        seen.add(sid)
    return query.strip(), documents


class TextReranker:
    """Use the checkpoint's yes/no scoring head with CPU available for an isolated pilot."""

    def __init__(self, root):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        torch.set_num_threads(4)
        self.torch = torch
        self.tokenizer = AutoTokenizer.from_pretrained(root, local_files_only=True)
        device = os.environ.get('ANNOTATION_TEXT_RERANK_DEVICE', 'cpu')
        dtype = torch.float32 if device == 'cpu' else torch.bfloat16
        self.model = AutoModelForCausalLM.from_pretrained(root, local_files_only=True, torch_dtype=dtype).to(device).eval()
        self.token_ids = self.tokenizer.convert_tokens_to_ids(['no', 'yes'])
        prefix = ('<|im_start|>system\nJudge whether the Document meets the requirements based on '
                  'the Query and the Instruct provided. Note that the answer can only be "yes" or "no".'
                  '<|im_end|>\n<|im_start|>user\n')
        suffix = '<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
        self.prefix = self.tokenizer.encode(prefix, add_special_tokens=False)
        self.suffix = self.tokenizer.encode(suffix, add_special_tokens=False)

    def score(self, query, document):
        """Return the softmax probability of yes for the given query and description."""
        pair = f'<Instruct>: Find image descriptions relevant to the query.\n<Query>: {query}\n<Document>: {document}'
        content = self.tokenizer.encode(pair, add_special_tokens=False, truncation=True,
                                        max_length=8192-len(self.prefix)-len(self.suffix))
        tokens = self.torch.tensor([self.prefix + content + self.suffix], device=self.model.device)
        with self.torch.inference_mode():
            values = self.model(input_ids=tokens, logits_to_keep=1, use_cache=False).logits[0, -1, self.token_ids]
            return float(values.float().softmax(dim=0)[1])


if __name__ == '__main__':
    import uvicorn
    root = Path(os.environ['ANNOTATION_TEXT_RERANK_MODEL'])
    service = create_app(TextReranker(root), MODEL, os.environ['ANNOTATION_TEXT_RERANK_REVISION'],
                         'text', validate_text_request)
    uvicorn.run(service, host='127.0.0.1', port=int(os.environ.get('ANNOTATION_TEXT_RERANK_PORT', '8770')))
