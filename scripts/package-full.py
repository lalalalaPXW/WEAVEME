"""Build the precompiled studio with its local workspace and Python adapters."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

root = Path(__file__).resolve().parents[1]
out = root / 'deliverables' / 'WEAVEME-Full.zip'
paths = {
    'server/start.mjs', 'server/workspace.mjs', 'server/PREVIEW.md',
    'build-server/archive.mjs', 'dist/index.html', 'dist/studio.hdr',
    'vendor/bridges/local_models.py', 'vendor/garmentcode/LICENSE',
    'reconstruction/service.py', 'reconstruction/launch.py',
    'deliverables/Jewelry-3D-configurator-source.zip',
    'deliverables/第三方软件说明.txt', 'DEVELOPMENT.md'
}
for pattern in [
    'dist/assets/*.js','dist/assets/*.css','dist/assets/*.weaveme','dist/assets/*.jpg',
    'dist/pose/*','dist/depth/*','reconstruction/*.py','reconstruction/requirements*.txt',
    'vendor/garmentcode/**/*.py','vendor/garmentcode/**/*.yaml',
    'vendor/garmentcode/**/*.json','vendor/garmentcode/**/*.yml',
    'docs/notices/*.txt','deliverables/雾织套装/*.weaveme'
]:
    for f in root.glob(pattern):
        if f.is_file() and '__pycache__' not in f.parts:
            paths.add(f.relative_to(root).as_posix())
for i in range(8):
    paths.add(f'dist/photos/{i}.png')
for key in ['pet','life0','life1','life2','fix0','fix1','fix2','wear']:
    paths.add('dist/photos/'+key+'.png')
assert all(any(p.startswith(folder) for p in paths) for folder in ['dist/assets/', 'dist/depth/', 'dist/pose/', 'docs/notices/'])
with ZipFile(out, 'w', compression=ZIP_DEFLATED, compresslevel=5) as z:
    for name in sorted(paths):
        p = root / name
        assert p.is_file() and p.resolve().is_relative_to(root) and p.suffix.lower() not in {'.db','.sqlite','.pem','.key','.env','.safetensors'}
        if p.suffix == '.weaveme':
            with ZipFile(p) as sample:
                assert not json.loads(sample.read('project.json'))['assets']
        z.write(p, name)
    z.writestr('Start-WEAVEME.cmd', (root/'scripts/start-studio.cmd').read_text(encoding='utf8').replace('\n','\r\n'))
    z.write(root/'LOCAL-STUDIO.md','START-HERE.txt')
with ZipFile(out) as z:
    assert z.testzip() is None
    print(len(z.namelist()),'files verified')
with out.open('rb') as f:
    digest = hashlib.file_digest(f,'sha256').hexdigest()
out.with_suffix('.zip.sha256').write_text(digest+'  '+out.name+'\n',encoding='utf8')
print(out.name,out.stat().st_size,digest)
