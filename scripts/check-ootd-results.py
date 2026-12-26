"""Compare saved browser results with their original fixture and exact request mask.
Only built-in samples recorded by check-ootd.cjs are read. No network calls.
"""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageChops
import numpy as np
import sys

root=Path(__file__).resolve().parents[1]
data=root/'.studio3'/'agent-fit'/'oot-check'
out=root/'deliverables'/'上装试穿'
sys.path.insert(0,str(root/'reconstruction'))
from fetch_ootd import valid,FILES,ROOT
from fetch_fit import VAE,verified

def inspect(folder,mode):
    source=Image.open(folder/(mode+'-person.png')).convert('RGB')
    mask=Image.open(folder/(mode+'-mask.png')).convert('L')
    image=Image.open(folder/(mode+'.png')).convert('RGB')
    assert image.size==source.size==mask.size
    diff=np.asarray(ImageChops.difference(source,image)).sum(2)
    selection=np.asarray(mask)>0
    changed=int((diff[selection]>24).sum())
    protected=int(((diff>0)&~selection).sum())
    assert changed>selection.sum()*.05 and protected==0
    result=dict(width=image.width,height=image.height,area=int(selection.sum()),inside=changed,outside=protected)
    if not mode.endswith('frozen'):
        log=json.loads((folder/(mode+'.json')).read_text(encoding='utf8'))
        for key,value in result.items():assert log[key]==value,(key,value,log)
    print(mode,folder.name,result)
    return result

def main():
    for name,(_,size,digest) in FILES.items():
        assert valid(ROOT/name,(size,digest)),name
    assert verified(VAE) and verified('vae/config.json')
    print('Eight OOTDiffusion and CLIP files plus two shared VAE files verified')
    corrected=data/'corrected'
    for key in ('mask','person','cloth'):
        assert (corrected/('ootd-'+key+'.png')).read_bytes()==(corrected/('cat-'+key+'.png')).read_bytes()
    for key in ('person','cloth'):
        assert (data/('cat-'+key+'.png')).read_bytes()==(corrected/('cat-'+key+'.png')).read_bytes()
    first=inspect(data,'cat')
    second=inspect(corrected,'cat')
    assert second['area']>first['area']
    inspect(corrected,'ootd')
    inspect(data,'frozen')
    files={'人物原图':data/'cat-person.png','参考上衣':data/'cat-cloth.png','修正前':data/'cat.png',
           '自然重绘':corrected/'cat.png','衣物参考':corrected/'ootd.png',
           '点选领带':corrected/'retouch.png','修正遮罩':corrected/'ootd-mask.png',
           '定格原图':data/'frozen-person.png','定格精修':data/'frozen.png','定格上衣':data/'frozen-cloth.png'}
    if '--record' in sys.argv:out.mkdir(exist_ok=True)
    for name,path in files.items():
        dest=out/(name+'.png')
        # The initial pair is retained as a visual baseline for sleeve and
        # shoulder regression checks. Compare fresh inferences with the new pair.
        current={'衣物参考':'衣物参考','定格精修':'定格参考'}.get(name)
        if current and (out.parent/'试穿对照').is_dir():
            dest=out.parent/'试穿对照'/(current+'.png')
        if '--record' in sys.argv and not dest.exists():dest.write_bytes(path.read_bytes())
        assert hashlib.sha256(dest.read_bytes()).digest()==hashlib.sha256(path.read_bytes()).digest(),dest
    print(len(files),'original PNGs verified')

if __name__=='__main__':main()
