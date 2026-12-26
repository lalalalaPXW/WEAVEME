"""Check locally generated design assets with Blender. No external API calls."""
import ast, json, math
from pathlib import Path
import bpy
folder=Path(__file__).resolve().parents[1]/'deliverables'/'一句成衣'
for name,source in [('plan','plan'),('runway','plan'),('ocean','ocean')]:
    bpy.ops.wm.open_mainfile(filepath=str(folder/(name+'.blend')),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    spec=json.loads((folder/(source+'.json')).read_text(encoding='utf8'))
    assert json.loads(scene['WEAVEME'])==spec
    assert scene.camera and scene.render.engine=='CYCLES'
    meshes=[o for o in scene.objects if o.type=='MESH']
    strands=[o for o in scene.objects if o.type=='CURVE']
    assert meshes and strands and all(all(all(math.isfinite(x) for x in v.co) for v in o.data.vertices) for o in meshes)
    print(name,len(meshes),'mesh objects,',sum(len(c.data.splines) for c in strands),'curve splines, parameters verified')
# Check the emitted numeric outlines, without executing untrusted code.
tree=ast.parse((folder/'WEAVEME-CLO.py').read_text(encoding='utf8'))
pieces=ast.literal_eval(next(t.value for t in tree.body if isinstance(t,ast.Assign) and t.targets[0].id=='pieces'))
assert len(pieces)==4
for label,ring in pieces:
    assert len(ring)>=3 and all(math.isfinite(c) for pt in ring for c in pt)
print('CLO adapter syntax and four contours checked. CLO host not tested.')

