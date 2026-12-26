"""Verify original-resolution PNGs against the delivered masks. No server or weights needed."""
from pathlib import Path
from PIL import Image, ImageChops
import json

ROOT=Path(__file__).resolve().parents[1]/'deliverables'/'改款与浮雕'


def photo(name,mode='RGB'):
    with Image.open(ROOT/(name+'.png'),formats=['PNG']) as im:
        return im.convert(mode)


def evidence():
    metrics={}
    for name in ('即时织纹','斜向拼色','金线改款','花呢改款','斜襟长衣'):
        src=photo('手绘原稿' if name=='斜襟长衣' else '原款','RGBA')
        target=photo(name,'RGBA')
        assert src.size==target.size==(960,960)
        assert not ImageChops.difference(src.getchannel('A'),target.getchannel('A')).getbbox(),name
        area=inside=protected=0
        for (r,g,b,a),(u,v,w,_) in zip(src.getdata(),target.getdata()):
            if a>127:
                area+=1
                if abs(r-u)+abs(g-v)+abs(b-w)>24:inside+=1
                if (r,g,b)==(u,v,w):protected+=1
        assert area>60000 and inside>area*.20,name
        if name=='斜向拼色':assert protected>area*.35
        metrics[name]=dict(area=area,inside=inside,alphaChanged=0,unchanged=protected)
    for name,source,region in [('姿态贴合','人物原图','试穿遮罩'),('改款试穿','人物原图','试穿遮罩'),('定格贴合','定格原图','定格遮罩')]:
        src,target,mask=photo(source),photo(name),photo(region,'L')
        assert src.size==target.size==mask.size
        area=inside=outside=0
        delta=ImageChops.difference(src,target)
        for (r,g,b),m in zip(delta.getdata(),mask.getdata()):
            if m:
                area+=1
                if r+g+b>24:inside+=1
            elif r or g or b:outside+=1
        assert outside==0 and area>0 and inside>area*.05,name
        metrics[name]=dict(width=src.width,height=src.height,area=area,inside=inside,outside=outside)
    glb=(ROOT/'珐琅吊坠.glb').read_bytes()
    assert glb[:4]==b'glTF' and int.from_bytes(glb[8:12],'little')==len(glb)
    asset=json.loads(glb[20:20+int.from_bytes(glb[12:16],'little')])
    p=asset['meshes'][0]['primitives'][0]
    assert 'COLOR_0' in p['attributes'] and 'uri' not in asset['buffers'][0]
    metrics['浮雕']=dict(triangles=asset['accessors'][p['indices']]['count']//3,bytes=len(glb))
    assert metrics['浮雕']['triangles']>9000
    return metrics


if __name__=='__main__':
    values=evidence()
    assert values==json.loads((ROOT/'metrics.json').read_bytes())
    print(json.dumps(values,ensure_ascii=False,indent=2))
