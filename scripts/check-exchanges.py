"""Tests run against the browser-generated bundles. Never launches external inference."""
import json
from pathlib import Path
from zipfile import ZipFile
import sys
import tempfile
import subprocess
from PIL import Image
from io import BytesIO

root = Path(__file__).resolve().parent.parent
base = root/'.studio3'
for sample, models in [('fit-fixture',['trellis','trellis2','instantmesh','ootd','idm-vton','fitdit','magic','kolors']), ('cloth',['fabric-texture','fabric-print','matfuse'])]:
    with ZipFile(base/('fusion-'+sample+'.zip')) as z, tempfile.TemporaryDirectory(dir=base) as tmp:
        assert not z.testzip()
        p=Path(tmp)
        runner=root/'vendor/bridges/local_models.py'
        assert z.read('local_models.py').decode().replace('\r\n','\n')==runner.read_text(encoding='utf-8')
        (p/'local_models.py').write_bytes(runner.read_bytes())
        for f in z.namelist():
            if '/' not in f and (f.endswith('.png') or f=='category.json'):
                (p/Path(f).name).write_bytes(z.read(f))
        report=subprocess.run([sys.executable,str(p/'local_models.py'),'all','--doctor'],check=True,capture_output=True)
        checks=json.loads(report.stdout)
        assert not checks['inference']
        assert set(checks['checks'])=={'fitdit','idm-vton','kolors','trellis2','flux'}
        assert '--collect' in z.read('模型选项.txt').decode('utf8')
        for model in models:
            result=subprocess.run([sys.executable,str(p/'local_models.py'),model],check=True,capture_output=True)
            assert b'Preview only' in result.stdout
        if sample=='cloth':
            mask=Image.open(BytesIO(z.read('mask.png'))).convert('L')
            assert mask.getpixel((0,0))==0 and mask.getpixel((mask.width-1,0))==255
            assert mask.size==Image.open(BytesIO(z.read('shift.png'))).size
            flux=Image.open(BytesIO(z.read('prepared/flux.png')))
            assert flux.size==Image.open(BytesIO(z.read('prepared/flux-mask.png'))).size
            assert not flux.width%16 and not flux.height%16
            for graph in ['core','expand','flux','diffusers']:
                nodes=json.loads(z.read(graph+'.api.json'))
                for val in nodes.values():
                    for v in val['inputs'].values():
                        if isinstance(v,list):
                            assert v[0] in nodes and isinstance(v[1],int)
                assert any(n['class_type']=='SaveImage' for n in nodes.values())
        else:
            assert Image.open(p/'person.png').size==Image.open(p/'mask.png').size
            assert json.loads(z.read('category.json'))['kind']=='upper'
            for name in ['cloth','person','fitdit-alpha','idm-binary']:
                frame=Image.open(BytesIO(z.read('prepared/'+name+'.png')))
                assert frame.size==(768,1024)
                if name=='fitdit-alpha':
                    assert frame.getchannel('A').getextrema()==(0,255)
                if name=='idm-binary':
                    assert set(frame.convert('L').tobytes())=={0,255}
            meta=json.loads(z.read('prepared/frame.json'))
            assert (meta['width'],meta['height'])==Image.open(p/'person.png').size
            assert meta['rect']['x']*2+meta['rect']['width'] in (768,769)
            assert meta['rect']['y']*2+meta['rect']['height'] in (1024,1025)
    print(sample,models,'validated inputs, dry runs only')

with ZipFile(base/'fusion-landmarks.zip') as z:
    for side in (1,2):
        folder='template/reference/3_Tshirt/'
        name='0_'+str(side)
        marks=json.loads(z.read(folder+'square/'+name+'.json'))
        assert {s['label'] for s in marks['shapes']}==set('ln rn lso lsi lpo lpi rso rsi rpo rpi lh rh'.split()) | ({'mn'} if side==1 else set())
        assert all(len(row['points'])==1 and len(row['points'][0])==2 for row in marks['shapes'])
        assert Image.open(BytesIO(z.read(folder+'bg/'+name+'.jpg'))).size==(512,512)
        assert z.read(folder+'bg/'+name+'.jpg')==z.read(folder+'square/'+name+'.jpg')
with ZipFile(base/'fusion-paper.zip') as z, tempfile.TemporaryDirectory(dir=base) as tmp:
    folder=Path(tmp)
    for f in ['design.json','garment_target.py']:
        (folder/f).write_bytes(z.read(f))
    subprocess.run([sys.executable,str(folder/'garment_target.py')],check=True)
    data=json.loads(z.read('design.json'))
    obj=(folder/'mounted.obj').read_text().splitlines()
    assert sum(x.startswith('v ') for x in obj)==len(data['mounted'])
    assert sum(x.startswith('f ') for x in obj)==len(data['faces'])
    assert all(1<=int(n)<=len(data['mounted']) for line in obj if line.startswith('f ') for n in line.split()[1:])
print('Front/back T-shirt landmarks and OBJ target passed. No GPU jobs.')

