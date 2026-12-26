"""Offline matrix of upstream body, neckline, sleeve and garment choices."""
from pathlib import Path
import sys,contextlib,json
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reconstruction'))
from pattern_worker import styles,assemble
folder=root/'.studio3'/'gc-check'
folder.mkdir(exist_ok=True,parents=True)
count=0
for style in styles:
    for version,(body,neck,sleeve) in enumerate([('C','round',30),('A','v',70),('B','square',0)]):
        r=dict(style=style,body=body,neck=neck,sleeve=sleeve,width=105,length=120,flare=100,bottom=50)
        try:
            with contextlib.redirect_stdout(sys.stderr):
                out=assemble(r)
            panels=out['pattern']['panels']
            print(style,body,len(panels),len(out['pattern']['stitches']))
            (folder/(style+str(version)+'.json')).write_text(json.dumps(out,allow_nan=False,default=lambda n:n.tolist()))
            count+=1
        except Exception as e:
            if not count:raise
            print('failed',r,e)
for i,options in enumerate([dict(left=0),dict(left=100),dict(trim='lapel'),dict(trim='turtle'),dict(trim='hood'),dict(trim='lapel',left=0),dict(trim='hood',left=100),dict(trim='turtle',left=0)]):
    out=assemble(dict(style='shirt',body='C',neck='v',sleeve=30,width=105,length=120,flare=100,**options))
    if 'trim' in options:assert any('collar' in n or 'hood' in n for n in out['pattern']['panels']),list(out['pattern']['panels'])
    (folder/('detail'+str(i)+'.json')).write_text(json.dumps(out,allow_nan=False,default=lambda n:n.tolist()))
assert count==len(styles)*3
