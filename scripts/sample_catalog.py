"""Create a local index strictly from the release allowlist. No user storage or remote calls."""
import json
from zipfile import ZipFile
from html import escape
from pathlib import Path
import posixpath
from urllib.parse import quote

covers = {
    '雾织套装/雾织披肩':'雾织套装/雾织披肩.png',
    '雾织套装/绛穗右披':'雾织套装/绛穗右披.png',
    '保留改稿/冰蓝双袖':'保留改稿/冰蓝双袖.png',
    '保留改稿/花领斜摆':'保留改稿/花领斜摆.png',
    '分侧流苏/卷穗长衣':'分侧流苏/卷穗长衣.png',
    '分侧流苏/分片圆领':'分侧流苏/分片圆领.png',
    '分侧流苏/原位耳坠':'分侧流苏/原位耳坠.png',
    '改款与浮雕/斜襟长衣':'改款与浮雕/斜襟长衣.png',
    '改款与浮雕/手绘原稿':'改款与浮雕/手绘原稿.png',
    '改款与浮雕/珐琅吊坠':'改款与浮雕/浮雕侧面.png',
    '织纹实测/织纹叠领':'织纹实测/织纹叠领.png',
    '织纹实测/花章叠领':'织纹实测/花章叠领-画板.png',
    '织纹实测/等距三坠':'织纹实测/均排预演.png',
    '动态防穿/同桥三坠': '动态防穿/三坠银环.png',
    '动态防穿/同桥双坠': '动态防穿/叠领新稿.png',
    '随边改款/自绘双尖': '随边改款/双尖长衣.png',
    '随边改款/逐节垂链': '随边改款/移襟长衣.png',
    '立体联动/花瓣长衣': '立体联动/花瓣长衣.png',
    '立体联动/尖羽长衣': '立体联动/尖羽长衣.png',
    '立体联动/浮光套装': '立体联动/经纬长衣.png',
    '随动叠搭/双链桥耳坠': '随动叠搭/双链实稿.png',
    '联合创作/雾林套装': '联合创作/雾林长衣.png',
    '随动叠搭/双穗围合长衣':'随动叠搭/双穗实稿.png',
    '随动叠搭/沿摆卷穗长衣':'随动叠搭/沿摆实稿.png',
}
facets = ['全部','衣饰套装','自由首饰','立体叠搭','裁片轮廓','带缝线','内置样例']

def thumbnail(sections):
    # Fit the original flat coordinates into a common frame without distorting proportions.
    points=[(x,y) for part in sections for x,y,*_ in part]
    if not points:
        return ''
    x0,y0=map(min,zip(*points))
    x1,y1=map(max,zip(*points))
    scale=116/max(.001,x1-x0,y1-y0)
    polygons=[]
    for part in sections:
        coords=' '.join(f'{68+(x-(x1+x0)/2)*scale:.1f},{68+(y-(y1+y0)/2)*scale:.1f}' for x,y,*_ in part)
        polygons.append(f'<polygon points="{coords}"/>')
    return '<svg role="img" aria-label="平面裁片轮廓" viewBox="0 0 136 136">'+''.join(polygons)+'</svg>'

def make_catalog(root,files):
    out=root/'deliverables'
    def row(path):
        rel=posixpath.relpath(path.relative_to(root).as_posix(),'deliverables')
        key=rel[:-8]
        name=path.stem
        group=path.parent.name if path.parent!=out else '早期样例'
        is_sample=rel.startswith('../src/studio/samples/')
        if is_sample:
            group='内置样例'
        with ZipFile(path) as z:
            data=json.loads(z.read('project.json'))
            layout=json.loads(z.read('templates/template.json'))
        panels=layout.get('sections') or []
        stitches=layout.get('stitches') or []
        layers=data.get('drapes') or []
        pieces=[p for p in data['parts'] if p['kind']=='brooch']
        rails=[r for p in pieces for r in p.get('rails',[])]
        jewelry=list(dict.fromkeys(p['label'] for p in pieces))
        summary=[f'{len(items)} {unit}' for items,unit in [(panels,'片'),(stitches,'对缝边'),(layers,'层'),(rails,'条路径')] if items]
        if jewelry:
            summary+=jewelry
        details=' · '.join(summary) or ('带模型' if data.get('model') else '基础工程')
        flags=[pieces and (layers or panels),rails,layers,panels,stitches,is_sample]
        tags=[label for label,flag in zip(facets[1:],flags) if flag]
        features=layout.get('couture') or {}
        terms=[group,name,*tags,*jewelry,details,*[features.get(k,'') for k in ['shape','lapel','fabric','trim']],
               *[d['kind'] for d in layers],*[d['mode'] for d in rails]]
        if features.get('shawlSide'):
            terms.append(features['shawlSide']+'侧披肩')
        if features.get('fringeStyle'):
            terms.append(features['fringeStyle'])
        if features.get('shoulderSide'):
            terms.append(features['shoulderSide']+'肩')
        if features.get('cuffSide'):
            terms.append(features['cuffSide']+'袖口')
        if any(r.get('pinEnd') for r in rails):
            terms+=['终点挂接','换端','原位倒转']
        if any(l.get('follow') for l in layers):
            terms+=['沿边','跟随','随动']
        if any(r.get('bendLimit') for r in rails):
            terms+=['逐节摆动','弯角','垂链']
        if any(r.get('swingLimit') for r in rails):
            terms+=['摆动','活动支点']
        terms+=' '.join(rel.split('/')[:-1]).split()
        visual=''
        if key in covers:
            assert out/covers[key] in files
            visual='<img alt="工程局部渲染" loading="lazy" src="'+quote(covers[key])+'">'
        elif is_sample and path.with_suffix('.jpg') in files:
            visual='<img alt="内置样例" loading="lazy" src="'+quote(key+'.jpg')+'">'
        else:
            visual=thumbnail(panels)
        if not visual:
            visual='<i>'+escape(' / '.join(jewelry) or '样稿')+'</i>'
        card=f'<a class="card" href="{quote(rel)}" download="{escape(path.name)}" data-tags="{escape(" ".join(tags))}" data-terms="{escape(" ".join(dict.fromkeys(terms)))}"><div>{visual}</div><span>{escape(group)}</span><strong>{escape(name)} <b aria-hidden="true">↓</b></strong><small>{escape(details)}</small></a>'
        return (list(covers).index(key) if key in covers else len(covers)+(0 if layers else 1 if pieces else 2 if is_sample else 3),rel,card)
    entries=sorted(row(p) for p in files if p.suffix=='.weaveme')
    assert len(entries)==317,len(entries)
    page=Path(__file__).with_name('sample_catalog.html').read_text(encoding='utf8')
    nav=''.join(f'<button type="button" aria-pressed="{str(i==0).lower()}">{name}</button>' for i,name in enumerate(facets))
    dest=out/'样例目录.html'
    dest.write_text(page.replace('<!--tags-->',nav).replace('<!--cards-->','\n'.join(c for _,_,c in entries)),encoding='utf8',newline='\n')
    return dest
