"""业务回归：用内存向量及文件桶替身验证状态，不调用GPU。"""
import io
import tempfile
import unittest
from pathlib import Path
from PIL import Image
from repository import Repository
from service import PlatformService

class Bucket:
    """只用于单测的对象桶，接口与真实S3存储一致。"""
    def __init__(self): self.items = {}
    def put(self, key, content, mime): self.items[key] = content
    def get(self, key): return self.items[key]
    def delete(self, key): del self.items[key]
    def list(self, prefix): return [k for k in self.items if k.startswith(prefix)]
    def test(self): return {'ok': True, 'provider': 'test'}

class Encoder:
    """稳定单位向量允许检查门槛计算及向量发布流程。"""
    state = 'ready'
    error = None
    def encode_images(self, images): return [[1.0, 0.0, 0.0] for _ in images]
    def encode_queries(self, texts): return [[1.0, 0.0, 0.0] for _ in texts]

class ServiceTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.repo = Repository(Path(self.temp.name))
        self.bucket = Bucket()
        self.svc = PlatformService(self.repo, self.bucket, Encoder(), dimension=3)
    def tearDown(self):
        self.svc.worker.shutdown(wait=True)
        self.temp.cleanup()
    def image(self):
        buffer = io.BytesIO()
        Image.new('RGB', (48, 32), 'red').save(buffer, 'PNG')
        return buffer.getvalue()
    def test_import_vectors_search_and_restart(self):
        image = self.svc.store_image('my-image.png', self.image(), 'road-images/')
        dataset = self.svc.create_dataset({'name': 'real', 'sceneIds': [1], 'autoVector': False}, [image['id']])
        self.assertEqual(dataset['vectorIds'], [])
        self.svc.start_vectors(dataset['id'])
        self.svc.worker.submit(lambda: None).result(timeout=5)
        snapshot = self.svc.search('u1', {'sceneId':1,'datasetIds':[dataset['id']],'text':'red car','threshold':0.6,'suppress':False,'candidate':'all'})
        self.assertEqual(snapshot['hits'][0]['sampleId'], image['id'])
        self.assertAlmostEqual(snapshot['hits'][0]['score'], 1.0)
        restored = Repository(Path(self.temp.name)).state()
        self.assertEqual(restored['datasets'][0]['vectorIds'], [image['id']])
        self.assertEqual(self.bucket.get(image['objectKey']), self.image())
    def test_bad_image_and_invalid_scope(self):
        with self.assertRaises(ValueError): self.svc.store_image('bad.png', b'not-image', 'road-images/')
        with self.assertRaises(ValueError): self.svc.store_image('../bad.png', self.image(), '../')
        with self.assertRaises(ValueError): self.svc.search('u', {'sceneId':1,'datasetIds':[100],'text':'car','threshold':0.1,'suppress':False,'candidate':'all'})
    def test_generated_dataset_shares_file_and_vector(self):
        image = self.svc.store_image('my-image.png', self.image(), 'road-images/')
        ds = self.svc.create_dataset({'name':'one','sceneIds':[1]}, [image['id']])
        self.svc.start_vectors(ds['id']); self.svc.worker.submit(lambda: None).result(timeout=5)
        query={'sceneId':1,'datasetIds':[ds['id']],'text':'red','threshold':0,'suppress':False,'candidate':'all'}
        snap=self.svc.search('u',query)
        self.svc.add_candidates('u',snap['id'],[image['id']])
        result=self.svc.generate({'sampleIds':[image['id']],'name':'selected','sceneIds':[1],'enabled':False})
        self.assertEqual(result['vectorIds'],[image['id']])
        self.assertEqual(len(self.bucket.items),1)
    def test_generate_without_scene_keeps_candidate_and_validates_input(self):
        image = self.svc.store_image('selected.png', self.image(), 'road-images/')
        self.repo.change(lambda state: state['candidates'].append({'sampleId': image['id'], 'contexts': [], 'generatedIds': []}))
        form = {'name': 'unassigned', 'sampleIds': [image['id']], 'sceneIds': [], 'enabled': False}
        result = self.svc.generate(form)
        self.assertEqual(result['sceneIds'], [])
        self.assertEqual(result['sampleIds'], [image['id']])
        self.assertEqual(len(self.repo.state()['candidates']), 1)
        for patch in ({'sampleIds': []}, {'sampleIds': ['missing']}, {'name': '   '}, {'sceneIds': [-1]}, {'enabled': True}):
            with self.assertRaises(ValueError):
                self.svc.generate({**form, **patch})
    def test_upload_path_and_offset_validation(self):
        with self.assertRaises(ValueError): self.repo.upload_path('../outside')
        self.assertEqual(self.repo.upload_offset('abc-123'),0)

if __name__ == '__main__': unittest.main()
