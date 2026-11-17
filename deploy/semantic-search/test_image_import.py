"""macOS压缩附带文件不是图片；真实坏图仍必须返回错误。"""
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from PIL import Image
from repository import Repository
from service import PlatformService
from test_service import Bucket, Encoder
from image_import import import_zip_images, is_macos_metadata, is_import_image

class ImageImportTest(unittest.TestCase):
    def test_metadata_paths_are_skipped_without_hiding_real_images(self):
        for name in ['__MACOSX/folder/._a.png', 'folder/._a.jpg', '.DS_Store', 'folder/__MACOSX/image.png']:
            self.assertTrue(is_macos_metadata(name))
            self.assertFalse(is_import_image(name))
        self.assertTrue(is_import_image('folder/正常图片.PNG'))
        self.assertTrue(is_import_image('folder/MACOSX.png'))
        self.assertFalse(is_macos_metadata('folder/broken.png'))

    def test_zip_import_keeps_valid_image_and_real_failure_only(self):
        image = io.BytesIO()
        Image.new('RGB', (8, 8), 'red').save(image, 'PNG')
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, 'w') as output:
            output.writestr('images/有效.png', image.getvalue())
            output.writestr('__MACOSX/images/._有效.png', b'metadata')
            output.writestr('images/._another.jpg', b'metadata')
            output.writestr('images/.DS_Store', b'metadata')
            output.writestr('images/broken.png', b'broken image')
        with tempfile.TemporaryDirectory() as temp:
            service = PlatformService(Repository(Path(temp)), Bucket(), Encoder(), dimension=3)
            try:
                ids, errors, _size = import_zip_images(archive, service, 'images/', max_file=100000, max_archive=1000000, max_images=10)
                self.assertEqual(len(ids), 1)
                self.assertEqual([error['name'] for error in errors], ['images/broken.png'])
                self.assertEqual(service.image(ids[0])['name'], '有效.png')
                self.assertEqual(len(service.repo.state()['images']), 1)
            finally:
                service.worker.shutdown(wait=True)

    def test_unsafe_paths_are_still_rejected(self):
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, 'w') as output:
            output.writestr('../outside.png', b'bad')
        with self.assertRaises(ValueError):
            import_zip_images(archive, None, 'images/', max_file=10000, max_archive=100000, max_images=10)

if __name__ == '__main__': unittest.main()
