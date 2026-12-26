"""Replay the delivered programmatic swatches on the local installation only."""
from pathlib import Path
import base64
import hashlib
import json
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'reconstruction'))
import fetch_fabric
import service

out = root/'deliverables/织纹实测'
for task, (_, files) in fetch_fabric.MODELS.items():
    for name, entry in files.items():
        assert fetch_fabric.valid(fetch_fabric.ROOT/task/name, entry), name
    source = (out/(task+'-input.png')).read_bytes()
    payload = json.dumps(dict(user_consent_upload=True, task=task, seed=42,
        tile='data:image/png;base64,'+base64.b64encode(source).decode())).encode()
    status, png = service.flatten_fabric(payload)
    assert status == 200 and png == (out/(task+'.png')).read_bytes(), (task, status)
    with zipfile.ZipFile(out/'花章叠领.weaveme') as project:
        meta = json.loads(project.read('project.json'))
        asset = next(a for a in meta['assets'] if a['sha256']==hashlib.sha256(png).hexdigest())
        assert asset['usage'] == 'personal'
        assert any(project.read(n)==png for n in project.namelist())
    print(task, len(files), 'model files verified, same seed regenerated identical PNG in project')
