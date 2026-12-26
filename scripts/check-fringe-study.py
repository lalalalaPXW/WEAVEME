"""Keep the parametric illustration distinct from the edited mesh."""
from pathlib import Path
import json
import sys
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'reconstruction'))
from atelier import render

out = root / 'deliverables/动态细节'
with ZipFile(out / '冰蓝单袖.weaveme') as z:
    plan = json.loads(z.read('templates/template.json'))['couture']
assert plan['fringeStyle'] == '绞穗'
for style in ('绞穗', '卷穗'):
    data = json.dumps({**plan, 'fringeStyle':style}).encode()
    code, result = render(data)
    assert code == 200 and result.startswith(b'\x89PNG'), (style,code)
    print(style,len(result))
    (out / (style+'概念.png')).write_bytes(result)
assert (out / '绞穗概念.png').read_bytes() != (out / '卷穗概念.png').read_bytes()
