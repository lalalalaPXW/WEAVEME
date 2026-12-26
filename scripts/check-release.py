"""Validate an unpacked build against the ZIPs before publishing."""
from pathlib import Path
import hashlib
import json
import io
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
version = 'v' + json.loads((root / 'package.json').read_text(encoding='utf8'))['version']
samples = {'雾织披肩.weaveme', '绛穗右披.weaveme'}
gallery = {f.name for f in (root / 'src/studio/samples').glob('*.weaveme')}
assert gallery == {s + '.weaveme' for s in ('chain','cut','dress','hood','quilt','sewn','shirt','solid')}
assert {p.name for p in (root/'deliverables/雾织套装').glob('*.weaveme')} == samples


def verify_sample(blob):
    with ZipFile(io.BytesIO(blob)) as z:
        obj = json.loads(z.read('project.json'))
        assert not obj['assets']
        assert obj['name'] and not any(term in obj['name'] for term in ('未命名','副本','草稿'))
        for key, digest in json.loads(z.read('manifest.json'))['hashes'].items():
            assert hashlib.sha256(z.read(key)).hexdigest() == digest


for name in gallery:
    verify_sample((root/'src/studio/samples'/name).read_bytes())
for edition in ['Full','Portable']:
    file = root/'deliverables'/('WEAVEME-' + edition + '.zip')
    with file.open('rb') as f:
        digest = hashlib.file_digest(f,'sha256').hexdigest()
    assert file.with_suffix('.zip.sha256').read_text().split() == [digest,file.name]
    with ZipFile(file) as z:
        assert z.testzip() is None and len(z.namelist()) == len(set(z.namelist()))
        assert version in z.read('START-HERE.txt').decode()
        for path in z.namelist():
            assert not any(s in path for s in ('..','.studio3','node_modules','.workspace-data','__pycache__','validation.html','/test_','.sqlite','.key','.env','.safetensors'))
            if path.endswith('.weaveme'):
                assert Path(path).name in samples or path.startswith('dist/assets/')
                verify_sample(z.read(path))
        if edition == 'Full':
            for folder in ['dist','dist-demo']:
                for asset in (root/folder).rglob('*'):
                    if asset.is_file() and asset.name != '.nojekyll':
                        assert asset.read_bytes() == z.read(asset.relative_to(root).as_posix()),asset.name
            for path in ['server/workspace.mjs','server/start.mjs','build-server/archive.mjs','reconstruction/launch.py',
                         'reconstruction/service.py','reconstruction/demo.py','reconstruction/assistant_api.py','reconstruction/scene_worker.py']:
                assert z.read(path) == (root/path).read_bytes()
            assert b'weaveCover' in z.read('dist/index.html')
            assert z.read('dist/photos/shawl.png') == (root/'deliverables/雾织套装/雾织披肩.png').read_bytes()
            prefix = 'deliverables/雾织套装/'
        else:
            assert z.read('WEAVEME.html') == (root/'deliverables/WEAVEME-工作室-v5.html').read_bytes()
            prefix = 'Samples/'
        for name in samples:
            assert z.read(prefix + name) == (root/'deliverables/雾织套装'/name).read_bytes()
    print(version, edition, file.stat().st_size, digest)
