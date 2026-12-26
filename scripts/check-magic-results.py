"""Measure the two built-in fixtures after the browser checks. No network."""
from pathlib import Path
from PIL import Image
import json
import runpy
import sys
import numpy as np

here=Path(__file__).resolve().parent
root=here.parent
previous=runpy.run_path(str(here/'check-ootd-results.py'))
inspect=previous['inspect']
data=previous['data']
old=previous['out']
out=root/'deliverables/试穿对照'
corrected=data/'corrected'


def dark_count(path,boxes):
    with Image.open(path) as image:
        return [int((np.asarray(image.convert('RGB').crop(box)).mean(axis=2)<160).sum()) for box in boxes]


def main():
    from fetch_magic import ROOT,FILES
    from fetch_ootd import valid
    from fetch_fit import UNET,VAE,CONFIG,verified
    for name,(_,size,digest) in FILES.items():
        assert valid(ROOT/name,(size,digest)),name
    assert all(verified(name) for name in [UNET,VAE,*CONFIG])
    print('MagicClothing and shared inpainting files verified')
    results={}
    for name in ('magic','cat','ootd','refine'):
        for key in ('mask','person','cloth'):
            assert (corrected/(name+'-'+key+'.png')).read_bytes()==(corrected/('ootd-'+key+'.png')).read_bytes()
        results[name]=inspect(corrected,name)
        results[name]['seconds']=json.loads((corrected/(name+'.json')).read_bytes())['seconds']
    for name in ('magic-frozen','frozen','refine-frozen'):
        for key in ('mask','person','cloth'):
            assert (data/(name+'-'+key+'.png')).read_bytes()==(data/('frozen-'+key+'.png')).read_bytes()
        results[name]=inspect(data,name)
        assert (data/(name+'.png')).read_bytes()==(data/(name+'-downloaded.png')).read_bytes()
    for name,prior,current,boxes in [
            ('cuffs',old/'定格精修.png',data/'frozen.png',[(266,296,301,341),(464,295,496,338)]),
            ('shoulder',old/'衣物参考.png',corrected/'ootd.png',[(866,593,900,631)])]:
        before=dark_count(prior,boxes)
        after=dark_count(current,boxes)
        print(name,before,'->',after)
        assert all(a<b*.5 for a,b in zip(after,before))
        results[name]={'before':before,'after':after,'boxes':boxes}
    files={'人物原图':corrected/'magic-person.png','参考上衣':corrected/'magic-cloth.png',
           '自然重绘':corrected/'cat.png','衣物参考':corrected/'ootd.png','局部重绘':corrected/'magic.png',
           '沿用版型':corrected/'refine.png','定格沿用':data/'refine-frozen.png',
           '上一版肩部':old/'衣物参考.png','上一版袖口':old/'定格精修.png',
           '定格原图':data/'frozen-person.png','定格上衣':data/'frozen-cloth.png',
           '定格参考':data/'frozen.png','定格重绘':data/'magic-frozen.png'}
    assert len({path.read_bytes() for path in files.values()})==len(files)
    if '--record' in sys.argv:
        out.mkdir(exist_ok=True)
        (out/'metrics.json').write_text(json.dumps(results,indent=2),encoding='utf8')
    for label,path in files.items():
        dest=out/(label+'.png')
        if '--record' in sys.argv:dest.write_bytes(path.read_bytes())
        assert dest.read_bytes()==path.read_bytes(),dest
    print('Verified',len(files),'original PNG files')


if __name__=='__main__':
    main()
