"""Compile the registered public rerank nodes into the existing task service."""
from reranker import validate_threshold


def compile_rerank_graph(graph, models):
    """Resolve typed edges and model choice without depending on a workflow ID or node order."""
    kinds = {
        'WorkflowSearch', 'WorkflowCandidates', 'WorkflowCaptions',
        'WorkflowRerank', 'WorkflowOutput',
    }
    nodes = graph.get('nodes')
    links = graph.get('links')
    if not isinstance(nodes, list) or not isinstance(links, list):
        raise ValueError('工作流节点或连线无效')
    by_type, ids = {}, set()
    for node in nodes:
        if not isinstance(node, dict):
            raise ValueError('工作流节点无效')
        kind, node_id, params = node.get('type'), node.get('id'), node.get('params')
        if (not isinstance(kind, str) or kind not in kinds or kind in by_type or
                not isinstance(node_id, str) or not node_id or node_id in ids or
                not isinstance(params, dict) or node.get('custom')):
            raise ValueError('试点工作流含不支持或重复的重排节点')
        by_type[kind] = node
        ids.add(node_id)
    required = kinds - {'WorkflowCaptions'}
    if not required.issubset(by_type):
        raise ValueError('请添加场景重排触发、选取候选、重排模型和结果输出节点')
    model_id = by_type['WorkflowRerank']['params'].get('modelId')
    model = models.get(model_id) if isinstance(model_id, str) else None
    if not model or not model['enabled']:
        raise ValueError('所选重排模型未登记或已停用')
    if model['input'] != by_type['WorkflowRerank']['params'].get('inputType'):
        raise ValueError('重排模型与输入类型不符，请重新选择模型')
    edges = [
        ('WorkflowSearch', 'SEARCH_CONTEXT', 'WorkflowCandidates'),
        ('WorkflowCandidates', 'RERANK_CANDIDATES', 'WorkflowRerank'),
        ('WorkflowRerank', 'WORKFLOW_RESULT', 'WorkflowOutput'),
    ]
    if model['input'] == 'text':
        if 'WorkflowCaptions' not in by_type:
            raise ValueError('文本重排需要连接已有图片描述')
        edges.extend([
            ('WorkflowCandidates', 'RERANK_CANDIDATES', 'WorkflowCaptions'),
            ('WorkflowCaptions', 'CAPTIONS', 'WorkflowRerank'),
        ])
    elif 'WorkflowCaptions' in by_type:
        raise ValueError('当前图文模型不读取已有图片描述，请移除此分支')
    expected = [{'from': by_type[a]['id'], 'output': port,
                 'to': by_type[b]['id'], 'input': port} for a, port, b in edges]
    if len(links) != len(expected) or any(edge not in links for edge in expected):
        raise ValueError('试点工作流连线不完整或端口不匹配')
    if by_type['WorkflowOutput']['params'].get('destination') != 'search':
        raise ValueError('请将输出去向设为返回场景检索')
    params = by_type['WorkflowCandidates']['params']
    policy, recall = params.get('candidatePolicy'), params.get('recall')
    if policy not in ('page', 'top') or recall not in ('20', '50', '100'):
        raise ValueError('候选范围或召回数量无效')
    relevance = by_type['WorkflowRerank']['params'].get('relevance')
    if relevance is None:
        raise ValueError('请填写重排相关度')
    return model, dict(candidatePolicy=policy, recall=int(recall),
                       relevance=validate_threshold(relevance))


def candidate_ids(snapshot, requested, selection_mode, rules):
    """Read the published candidate policy from the original search snapshot."""
    if not rules or (rules['candidatePolicy'] == 'page' and selection_mode == 'selected'):
        return requested
    return [item['sampleId'] for item in snapshot['hits'][:rules['recall']]]
