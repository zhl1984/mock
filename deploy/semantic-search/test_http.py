"""HTTP boundary tests exercise actual requests with no GPU or external storage."""
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from PIL import Image
from fastapi.testclient import TestClient
from app import create_app
from repository import Repository, PUBLIC_ROOT
from service import PlatformService
from test_service import Bucket, Encoder

class HttpTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.bucket=Bucket();self.bucket.bucket='annotation-images'
        self.service=PlatformService(Repository(Path(self.tmp.name)),self.bucket,Encoder(),dimension=3)
        self.client=TestClient(create_app(self.service))
    def tearDown(self):
        self.service.worker.shutdown(wait=True);self.client.close();self.tmp.cleanup()
    def test_chunk_offsets_and_real_connection_requests(self):
        path='/api/platform/uploads/upload-1?name=test.png&offset=0&last=false'
        response=self.client.put(path,content=b'first')
        self.assertEqual(response.json()['data']['offset'],5)
        self.assertEqual(self.client.put(path,content=b'again').status_code,400)
        self.assertEqual(self.client.get('/api/platform/uploads/upload-1').json()['data']['offset'],5)
        response=self.client.post('/api/platform/test/vector',json={'endpoint':PUBLIC_ROOT})
        self.assertEqual(response.json()['data']['dimension'],3)
        self.assertEqual(self.client.post('/api/platform/test/vector',json={'endpoint':'http://169.254.169.254'}).status_code,400)
    def test_zip_traversal_and_invalid_images_do_not_create_samples(self):
        buffer=io.BytesIO()
        with zipfile.ZipFile(buffer,'w') as archive: archive.writestr('../escape.png',b'bad')
        response=self.client.put('/api/platform/uploads/archive-1?name=test.zip&offset=0&last=true',content=buffer.getvalue())
        self.assertEqual(response.status_code,200)
        response=self.client.post('/api/platform/imports',json={'name':'unsafe','sceneIds':[1],'source':'browser','uploads':['archive-1']})
        self.assertEqual(response.status_code,400)
        self.assertEqual(self.service.repo.state()['images'],[])
    def test_cors_allows_platform_but_rejects_unknown_origin(self):
        headers={'Origin':'http://127.0.0.1:3000','Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'content-type'}
        response=self.client.options('/api/platform/uploads/test',headers=headers)
        self.assertEqual(response.headers.get('access-control-allow-origin'),'http://127.0.0.1:3000')
        response=self.client.options('/api/platform/state',headers={**headers,'Origin':'https://unrelated.example'})
        self.assertEqual(response.status_code,400)

    def test_settings_preserve_backend_connections(self):
        existing = self.service.repo.state()['settings']
        for patch in ({'connections': []}, {'connections': [{'endpoint': 'untrusted'}]}):
            response = self.client.put('/api/platform/settings', json={**existing, **patch, 'threshold': 0.7})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.service.repo.state()['settings']['connections'], existing['connections'])
        without_connections = {k: v for k, v in existing.items() if k != 'connections'}
        self.assertEqual(self.client.put('/api/platform/settings', json=without_connections).status_code, 200)
        self.assertEqual(self.service.repo.state()['settings']['connections'], existing['connections'])

    def test_vector_switch_blocks_new_work_without_blocking_imports(self):
        path = '/api/platform'
        existing = self.service.repo.state()['settings']
        self.assertEqual(self.client.put(path+'/settings', json={**existing, 'vectorEnabled': False}).status_code, 200)
        self.assertEqual(self.client.put(path+'/settings', json=existing).status_code, 200)
        self.assertIs(self.client.get(path+'/state').json()['data']['settings']['vectorEnabled'], False)
        image = io.BytesIO()
        Image.new('RGB', (48, 32), 'red').save(image, 'PNG')
        sample = self.service.store_image('pause.png', image.getvalue(), 'road-images/')
        dataset = self.service.create_dataset({'name': 'target', 'sceneIds': [1], 'autoVector': True}, [sample['id']])
        query = {'datasetIds': [dataset['id']], 'sceneId': 1, 'text': '汽车'}
        self.assertEqual(self.service.repo.state()['jobs'], [])
        self.assertEqual(self.client.post(f"{path}/datasets/{dataset['id']}/vectors").status_code, 400)
        self.assertEqual(self.client.post(path+'/searches', json={'userId': 'tester', 'query': query}).status_code, 400)
        self.assertEqual(self.client.put(path+'/settings', json={**existing, 'vectorEnabled': True}).status_code, 200)
        self.assertEqual(self.client.post(f"{path}/datasets/{dataset['id']}/vectors").status_code, 200)

    def test_search_options_survive_settings_saved_by_older_clients(self):
        path = '/api/platform/settings'
        existing = self.service.repo.state()['settings']
        self.assertEqual(self.client.put(path, json={**existing, 'suppress': True, 'rerankLimit': 20}).status_code, 200)
        self.assertEqual(self.client.put(path, json=existing).status_code, 200)
        saved = self.service.repo.state()['settings']
        self.assertIs(saved['suppress'], True)
        self.assertEqual(saved['rerankLimit'], 20)
        self.assertEqual(self.client.put(path, json={**saved, 'rerankLimit': 30}).status_code, 400)

    def test_append_route_commits_members_and_candidates_together(self):
        image = io.BytesIO()
        Image.new('RGB', (48, 32), 'red').save(image, 'PNG')
        sample = self.service.store_image('append.png', image.getvalue(), 'road-images/')
        dataset = self.service.create_dataset({'name': 'target'}, [sample['id']])
        self.service.repo.change(lambda state: state['candidates'].append({'sampleId': sample['id'], 'contexts': [], 'generatedIds': []}))
        path = f"/api/platform/datasets/{dataset['id']}/candidates"
        before = self.service.repo.state()
        self.assertEqual(self.client.post(path, json={'sampleIds': ['missing']}).status_code, 400)
        self.assertEqual(self.service.repo.state(), before)
        response = self.client.post(path, json={'sampleIds': [sample['id']]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['data'], {'datasetId': dataset['id'], 'added': 0, 'skipped': 1, 'removed': 1})
        self.assertEqual(self.service.repo.state()['candidates'], [])

if __name__=='__main__': unittest.main()
