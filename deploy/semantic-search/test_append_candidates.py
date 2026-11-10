"""Appending updates membership and removes candidates atomically, without copying blobs."""
import copy
import tempfile
import unittest
from pathlib import Path
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder


class AppendCandidatesTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.repo = Repository(Path(self.temp.name))
        self.svc = PlatformService(self.repo, Bucket(), Encoder(), dimension=3)
        self.repo.change(lambda state: state['images'].extend([
            {'id': 'one'}, {'id': 'two'}, {'id': 'three'}]))
        self.target = self.svc.create_dataset({'name': 'existing', 'sceneIds': [1]}, ['one'])
        self.repo.change(lambda state: state['candidates'].extend([
            {'sampleId': sample, 'contexts': [], 'generatedIds': []}
            for sample in ['one', 'two', 'three']]))

    def tearDown(self):
        self.svc.worker.shutdown(wait=True)
        self.temp.cleanup()

    def test_appends_unique_members_reuses_vectors_and_removes_only_confirmed_candidates(self):
        self.repo.put_vector('two', self.repo.state()['settings']['model'], b'compatible-vector')
        before = copy.deepcopy(self.repo.state()['datasets'][0])
        result = self.svc.append_candidates(self.target['id'], {'sampleIds': ['one', 'two', 'two']})
        self.assertEqual(result, {'datasetId': self.target['id'], 'added': 1, 'skipped': 1, 'removed': 2})
        state = self.repo.state()
        self.assertEqual(state['datasets'][0]['sampleIds'], ['one', 'two'])
        self.assertEqual(state['datasets'][0]['imported'], 2)
        self.assertEqual(state['datasets'][0]['vectorIds'], ['two'])
        self.assertEqual(state['datasets'][0]['vectorState'], 'partial')
        for key in ['name', 'sceneIds', 'autoVector', 'description', 'createdAt', 'inherited']:
            self.assertEqual(state['datasets'][0][key], before[key])
        self.assertEqual([item['sampleId'] for item in state['candidates']], ['three'])
        self.assertEqual(self.svc.storage.items, {})
        self.assertEqual(Repository(Path(self.temp.name)).state(), state)

    def test_invalid_members_target_and_running_jobs_leave_both_sides_unchanged(self):
        for dataset_id, payload in [(self.target['id'], {'sampleIds': []}),
                                    (self.target['id'], {'sampleIds': ['two', 'missing']}),
                                    (self.target['id'], {'sampleIds': 'two'}),
                                    (self.target['id'], {'sampleIds': [True]}),
                                    (True, {'sampleIds': ['two']}),
                                    (999999, {'sampleIds': ['two']})]:
            before = self.repo.state()
            with self.assertRaises(ValueError): self.svc.append_candidates(dataset_id, payload)
            self.assertEqual(self.repo.state(), before)
        self.repo.change(lambda state: state['datasets'][0].update(vectorState='running'))
        before = self.repo.state()
        with self.assertRaises(ValueError): self.svc.append_candidates(self.target['id'], {'sampleIds': ['two']})
        self.assertEqual(self.repo.state(), before)

    def test_storage_commit_failure_does_not_remove_candidates(self):
        from unittest.mock import patch
        before = self.repo.state()
        with patch.object(self.repo, 'change', side_effect=OSError('disk unavailable')):
            with self.assertRaises(OSError): self.svc.append_candidates(self.target['id'], {'sampleIds': ['two']})
        self.assertEqual(self.repo.state(), before)


if __name__ == '__main__': unittest.main()
