"""Image-grounded candidates validated by the same retrieval rules as user searches."""
import hashlib
import io
import json
import threading
from datetime import datetime, timezone, timedelta
import numpy as np
from PIL import Image, ImageOps
from generation import GenerationClient, generation_defaults


class Recommender:
    """Generate once per account automatically; later visits only read durable scoped batches."""
    def __init__(self, service):
        """Keep model access serialized locally; SQLite arbitrates first use across instances."""
        self.service = service
        self.generator = GenerationClient()
        self.lock = threading.Lock()

    def context(self, user, query, scene):
        """Derive all model context from the validated current scope and this user's history."""
        if not isinstance(user, str) or not user.strip() or len(user) > 100:
            raise ValueError('当前用户无效')
        if not isinstance(query, dict) or not isinstance(scene, str):
            raise ValueError('推荐范围无效')
        state = self.service.repo.state()
        config = state['settings'].get('generation', generation_defaults())
        ids = query.get('datasetIds', [])
        if not isinstance(ids, list) or any(type(i) is not int for i in ids):
            raise ValueError('数据集范围无效')
        datasets = [d for d in state['datasets'] if d['id'] in ids]
        if len(datasets) != len(set(ids)) or any(query.get('sceneId') not in d['sceneIds'] for d in datasets):
            raise ValueError('所选数据集不属于当前场景')
        threshold = query.get('threshold', 0.6)
        if type(threshold) not in (float, int) or not 0 <= threshold <= 1:
            raise ValueError('相似度门槛无效')
        candidate = query.get('candidate', 'all')
        if candidate not in ('all', 'in', 'out') or type(query.get('suppress', False)) is not bool:
            raise ValueError('推荐筛选条件无效')
        pool = {c['sampleId'] for c in state['candidates']}
        samples = sorted({sid for d in datasets for sid in d['vectorIds']
                          if candidate == 'all' or ((sid in pool) == (candidate == 'in'))})
        cutoff = (datetime.now(timezone.utc) - timedelta(days=state['settings']['historyDays'])).isoformat()
        histories = list(dict.fromkeys(h['query']['text'][:200] for h in state['histories']
                         if h['userId'] == user and h['createdAt'] >= cutoff
                         and h['query']['sceneId'] == query.get('sceneId')
                         and set(h['query']['datasetIds']).intersection(ids)))[:20]
        # Saved batches depend on explicit scope/settings, never evolving content or history.
        scope = {'sceneId': query.get('sceneId'), 'datasetIds': sorted(set(ids)),
                 'threshold': float(threshold), 'suppress': query.get('suppress', False),
                 'candidate': candidate, 'model': state['settings']['model'],
                 'generation': {'endpoint': config.get('endpoint', '').rstrip('/'),
                                'model': config.get('model', '')}}
        scope_key = hashlib.sha256(json.dumps(scope, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        # The transient fingerprint still detects changing inputs before publishing a new batch.
        content = {'user': user, 'query': scope, 'scene': scene[:100], 'samples': samples,
                   'datasets': [(d['id'], sorted(d['vectorIds'])) for d in datasets],
                   'generation': config, 'model': state['settings']['model']}
        content['history'] = histories
        key = hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        return key, config, samples, histories, state, scope_key

    def images(self, sample_ids, state):
        """Pick up to eight visually diverse real indexed images, then send small JPEGs only."""
        model = state['settings']['model']
        # Bound representative selection on very large datasets without scanning source files.
        indices = np.linspace(0, len(sample_ids) - 1, min(256, len(sample_ids)), dtype=int)
        candidates = []
        for index in indices:
            sid = sample_ids[index]
            raw = self.service.repo.vector(sid, model)
            if raw:
                candidates.append((sid, np.frombuffer(raw, dtype=np.float32)))
        chosen = []
        while candidates and len(chosen) < 8:
            index = 0 if not chosen else min(range(len(candidates)),
                    key=lambda i: max(float(candidates[i][1] @ v) for _, v in chosen))
            chosen.append(candidates.pop(index))
        images = []
        metadata = {i['id']: i for i in state['images']}
        for sid, _ in chosen:
            item = metadata.get(sid)
            if not item:
                raise ValueError('推荐来源图片不存在，请检查数据集')
            try:
                with Image.open(io.BytesIO(self.service.storage.get(item['objectKey']))) as source:
                    image = ImageOps.exif_transpose(source).convert('RGB')
                    image.thumbnail((384, 384))
                    output = io.BytesIO()
                    image.save(output, 'JPEG', quality=80)
                    images.append(output.getvalue())
            except Exception as exc:
                raise ValueError('推荐来源图片不可用，请检查数据集原文件') from exc
        return images

    def recommend(self, user, query, scene, refresh=False):
        """Read saved visits or perform one claimed auto/manual generation without history writes."""
        with self.lock:
            key, config, samples, histories, state, scope_key = self.context(user, query, scene)
            # Disabling the feature hides saved words without removing first-use or batch state.
            if not config.get('enabled') or not state['settings'].get('vectorEnabled', True):
                return {'phrases': [], 'cached': False}
            initialized, previous = self.service.repo.recommendation_state(user, scope_key)
            # A changed history or sample membership never regenerates an initialized account.
            if not refresh and initialized:
                return {'phrases': previous if previous is not None else [], 'cached': previous is not None}
            if not samples:
                return {'phrases': [], 'cached': False}
            # Stale vector membership alone is not a usable first scope; don't consume it.
            if not any(self.service.repo.vector(sid, state['settings']['model']) for sid in samples):
                return {'phrases': [], 'cached': False}
            claimed = self.service.repo.claim_recommendation(user)
            if not refresh and not claimed:
                # Another instance claimed or finished the first attempt while this one validated.
                _, previous = self.service.repo.recommendation_state(user, scope_key)
                return {'phrases': previous if previous is not None else [], 'cached': previous is not None}
            # A first manual attempt also consumes automatic eligibility before external work.
            avoid = previous if refresh and previous is not None else []
            images = self.images(samples, state)
            if not images:
                return {'phrases': [], 'cached': False}
            phrases = self.generator.generate(config, scene, histories, images, avoid)
            ranked = []
            for phrase in dict.fromkeys(phrases):
                if not isinstance(phrase, str) or not 2 <= len(phrase.strip()) <= 40 or phrase in avoid:
                    continue
                result = self.service.search(user, {**query, 'text': phrase}, record=False)
                if result['hits']:
                    best = result['hits'][:3]
                    quality = sum(hit['score'] for hit in best) / len(best)
                    ranked.append((quality, phrase))
            ranked.sort(key=lambda item: -item[0])
            result = [phrase for _, phrase in ranked[:3]]
            # Generation can overlap vector publication, candidate edits or a user search.
            # Never publish probes of a newer repository state under the original scope.
            if self.context(user, query, scene)[0] != key:
                raise ValueError('推荐范围已变化，请重试')
            self.service.repo.save_recommendation(user, scope_key, result)
            return {'phrases': result.copy(), 'cached': False}
