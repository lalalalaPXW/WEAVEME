"""Reopen the bundled local Cycles study, checking both shoulders and saved inputs."""
from pathlib import Path
import json
import struct

import bpy

root = Path(__file__).resolve().parents[1] / 'deliverables' / '雾织套装'
bpy.ops.wm.open_mainfile(filepath=str(root / '雾织披肩.blend'), load_ui=False, use_scripts=False)
scene = bpy.context.scene
assert scene.render.engine == 'CYCLES'
assert json.loads(scene['WEAVEME']) == json.loads((root / '立裁参数.json').read_text(encoding='utf8'))
for side in ('左', '右'):
    panel = scene.objects['披肩 · ' + side]
    assert panel.type == 'MESH' and len(panel.data.polygons) > 3000
with (root / '雾织披肩.png').open('rb') as f:
    header = f.read(24)
assert header[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II', header[16:]) == (1000, 1250)
print('Cycles | 2 shawls | plan exact | 1000 x 1250 | objects', len(scene.objects))
