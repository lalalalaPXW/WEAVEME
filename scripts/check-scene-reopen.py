"""Open only the locally generated studio fixtures with Blender scripting disabled."""
import json
from pathlib import Path
from zipfile import ZipFile
import bpy
folder=Path(__file__).resolve().parents[1]/'deliverables'/'全局创作'
for name in ['couture','ring','blue','view','model']:
    bpy.ops.wm.open_mainfile(filepath=str(folder/(name+'.blend')),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    assert scene.camera and scene.render.engine=='CYCLES'
    if name=='couture':
        assert scene.render.filepath=='//study.png'
        with ZipFile(folder/'couture.weaveme') as z:
            assert json.loads(scene['WEAVEME'])==json.loads(z.read('templates/template.json'))['couture']
        print('Reopened manual couture with original parameters')
        continue
    stats=json.loads(scene['WEAVEME_snapshot'])
    objs=[m for m in scene.objects if m.type=='MESH' and m.name!='Seamless']
    assert len(objs)==stats['meshes']
    assert sum(len(m.data.loop_triangles) for m in objs)==stats['triangles']
    images=[im for im in bpy.data.images if im.source=='FILE' and im.name not in ['Viewer Node','Render Result']]
    assert sum(1 for im in images if im.packed_file)==stats['packed']
    assert all(im.packed_file for im in images)
    mods=[m.type for obj in objs for m in obj.modifiers]
    assert mods.count('SOLIDIFY')==stats['shells']
    assert mods.count('WELD')==mods.count('BEVEL')==stats['bevels']
    if name=='view':assert stats['shells']>0
    if name=='ring':assert stats['bevels']>0
    print('Reopened',name,stats['triangles'],'triangles',stats['packed'],'packed',len(mods),'modifiers')
