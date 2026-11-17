"""Filter archive metadata before decoding genuine image entries."""
import zipfile
from pathlib import PurePosixPath


def is_macos_metadata(path):
    """Resource forks and Finder metadata are not user image samples."""
    parts = PurePosixPath(path).parts
    filename = parts[-1] if parts else ''
    return '__MACOSX' in parts or filename.startswith('._') or filename == '.DS_Store'


def is_import_image(path):
    """Only supported image suffixes outside metadata namespaces are candidates."""
    return not is_macos_metadata(path) and path.lower().endswith(('.jpg', '.jpeg', '.png'))


def import_zip_images(path, service, prefix, *, max_file, max_archive, max_images, unpacked_bytes=0):
    """Preflight all paths and sizes; decode valid entries independently with real errors."""
    ids, errors, candidates = [], [], []
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        if len(entries) > max_images * 2:
            raise ValueError('压缩包条目过多')
        for entry in entries:
            if entry.is_dir():
                continue
            parts = PurePosixPath(entry.filename)
            # Validate before metadata filtering so unsafe paths cannot evade the archive boundary.
            if parts.is_absolute() or '..' in parts.parts or '\\' in entry.filename or (entry.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError('压缩包包含不安全路径或符号链接')
            unpacked_bytes += entry.file_size
            if unpacked_bytes > max_archive or entry.file_size > max_file:
                raise ValueError('压缩包解压容量或图片数量超出限制')
            if is_import_image(entry.filename):
                candidates.append(entry)
        if len(candidates) > max_images:
            raise ValueError('压缩包解压容量或图片数量超出限制')
        for entry in candidates:
            try:
                ids.append(service.store_image(PurePosixPath(entry.filename).name, archive.read(entry), prefix)['id'])
            except Exception as exc:
                errors.append({'name': entry.filename, 'reason': str(exc)[:300]})
    return ids, errors, unpacked_bytes
