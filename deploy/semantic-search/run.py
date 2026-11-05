"""Start using DeepSearch's installed CUDA encoder, with a separate platform database."""
import os
import sys
from pathlib import Path
sys.path.insert(0,os.environ.get('DEEPSEARCH_BACKEND','/root/DeepSearch/backend'))
from app.config import Settings
from app.embeddings.qwen import QwenEmbedder
# Load the local HTTP module under an explicit name to avoid DeepSearch's `app` package.
import importlib.util
spec=importlib.util.spec_from_file_location('platform_http',Path(__file__).with_name('app.py'))
http=importlib.util.module_from_spec(spec); spec.loader.exec_module(http)
from repository import Repository
from service import PlatformService
from storage import S3Storage
import uvicorn

if __name__=='__main__':
    settings=Settings.load()
    encoder=QwenEmbedder(settings); encoder.load()
    storage=S3Storage(); storage.ensure_bucket()
    repo=Repository(Path(os.environ['ANNOTATION_RUNTIME']))
    service=PlatformService(repo,storage,encoder)
    uvicorn.run(http.create_app(service),host='127.0.0.1',port=8766,workers=1)
