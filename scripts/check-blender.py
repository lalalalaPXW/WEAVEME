"""Read back only locally built fixtures. Never run scripts supplied by imported projects."""
from pathlib import Path
import os
import tempfile
import zipfile
import json
import subprocess
import shutil
import sys

root=Path(__file__).resolve().parent.parent
stage=root/'.studio3'
python=Path(sys.argv[1]).resolve()
for item in ('paper','ring','pave'):
    out=Path(tempfile.mkdtemp(prefix='bpy-'+item+'-',dir=stage))
    source=root/'vendor/bridges/blender.py'
    with zipfile.ZipFile(stage/('fusion-'+item+'.zip')) as z:
        data=json.loads(z.read('design.json'))
        assert z.read('build.py').decode().replace('\r\n','\n')==source.read_text(encoding='utf-8')
        (out/'design.json').write_bytes(z.read('design.json'))
    shutil.copyfile(source,out/'build.py')
    env=dict(os.environ,USERPROFILE=str(out),HOME=str(out),APPDATA=str(out),BLENDER_USER_RESOURCES=str(out/'bpy'))
    subprocess.run([str(python),str(out/'build.py')],check=True,timeout=180,env=env)
    verify="""import bpy,sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[1])
obj=bpy.data.objects['Pattern' if sys.argv[2]=='paper' else 'Shank']
if sys.argv[2]=='paper':
 assert obj.modifiers[0].settings.use_sewing_springs and len(obj.data.shape_keys.key_blocks)==2
else:
 assert len(obj.modifiers)==(9 if sys.argv[2]=='ring' else 24)
 assert all(m.operation=='DIFFERENCE' and m.solver=='EXACT' for m in obj.modifiers)
"""
    subprocess.run([str(python),'-c',verify,str(out/'WEAVEME.blend'),item],check=True,timeout=60,env=env)
    report=json.loads((out/'report.json').read_text())
    if item=='paper':
        assert report['boundary'] and report['sewing_edges']==len(data['seams'])>0
    else:
        assert report['topology_ok'] and report['holes']==(9 if item=='ring' else 24)
        assert report['stones']==len(data['seats']) and not report['stone_surface_overlaps']
    for f in ('WEAVEME.blend','report.json'):
        shutil.copyfile(out/f,stage/('fusion-'+item+'-'+f))
    print(item,report)
