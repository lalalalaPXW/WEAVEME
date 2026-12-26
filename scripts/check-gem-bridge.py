"""Compare browser estimates with JewelCraft GPL reporting code, then reopen the .blend."""
import json,sys,shutil,subprocess,tempfile,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'vendor'))
import bpy
from jewelcraft.operators.design_report import report,report_fmt
out=root/'deliverables/多项迁移'
proof=json.loads((out/'分石.json').read_bytes())
data=report.Data()
for g in proof['gems']:
    data.gems[report.GemRaw(g['stone'].upper(),g['cut'].upper(),tuple(g['dimensions']),g['color'])]=g['qty']
report_fmt.data_format(data,lambda s:s,False)
assert len(data.gems)==len(proof['gems'])
for g,b in zip(data.gems,proof['gems']):
    assert all(b[k]==v for k,v in json.loads(json.dumps(g._asdict())).items()),(g,b)
print('JewelCraft data_format parity:',len(data.gems))
with tempfile.TemporaryDirectory(dir=root/'.studio3') as tmp:
    folder=Path(tmp)
    with zipfile.ZipFile(out/'镶位.zip') as z:
        for n in ['design.json','gem-report.json']:
            (folder/n).write_bytes(z.read(n))
        script=(root/'vendor/bridges/blender.py').read_text(encoding='utf8')
        assert z.read('build.py').decode().replace('\r\n','\n')==script
        (folder/'build.py').write_text(script,encoding='utf8')
    subprocess.run([sys.executable,'-B',str(folder/'build.py')],cwd=tmp,check=True,timeout=110)
    bpy.ops.wm.open_mainfile(filepath=str(folder/'WEAVEME.blend'))
    stones={ob['WEAVEME_ID']:ob for ob in bpy.data.objects if 'WEAVEME_ID' in ob}
    assert len(stones)==9
    for g in proof['gems']:
        for key in g['ids']:
            assert abs(stones[key]['WEAVEME_ESTIMATE_CT']-g['ct'])<1e-6
    print('Reopened',len(stones),'stone objects with matching metadata')
    shutil.copyfile(folder/'WEAVEME.blend',out/'镶位.blend')
    shutil.copyfile(folder/'report.json',out/'实体交叠.json')
