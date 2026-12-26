"""Loopback-only renderer. Accept bounded style parameters, no images or filenames."""
import json, os, re, subprocess, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
ENUMS={'shape':('裹身长衣','单肩礼裙','披风','短外套'),'lapel':('绒领','翻领','荷叶边','净边'),
       'fabric':('粗花呢','缎面','羊毛呢','亚麻混纺','牛仔斜纹','运动网眼'),'trim':('流苏','褶裥','无'),
       'direction':('偏左','偏右','居中'),'volume':('收身','自然','大摆'),'length':('长','中','短')}
def valid(p):
    return (isinstance(p,dict) and p.get('fringeStyle','散穗') in ('散穗','卷穗','绞穗','混纱穗')
            and all(p.get(k,'双') in ('左','右','双') for k in ('shoulderSide','cuffSide','shawlSide'))
            and type(p.get('shawlDrop',.168)) in (int,float) and .08<=p.get('shawlDrop',.168)<=.24
            and set(p)-{'fringeStyle','shoulderSide','cuffSide','shawlSide','shawlDrop'}==set(ENUMS)|{'base','lining','accent','seed','sites','sash','drop','slope'}
            and all(p[k] in values for k,values in ENUMS.items())
            and all(isinstance(p[k],str) and re.fullmatch('#[a-fA-F0-9]{6}',p[k]) for k in ('base','lining','accent'))
            and type(p['seed']) is int and 0<=p['seed']<=65535 and type(p['sash']) is bool
            and all(type(p[k]) in (float,int) and 0<=p[k]<=.2 for k in ('drop','slope'))
            and isinstance(p['sites'],list) and len(p['sites'])<=4 and all(v in ('腰','摆','肩','袖') for v in p['sites']))
def render(data,archive=False,quality=False):
    try:p=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not valid(p):return 400,b''
    exe=Path(os.environ.get('WEAVEME_BPY_PYTHON',ROOT.parent/'.studio3'/'blender-proof'/'python.exe'))
    if not exe.is_file():return 503,b''
    try:
        with tempfile.TemporaryDirectory(prefix='wm-cycles-') as d:
            target=Path(d)/'study.png'
            env=dict(os.environ,BLENDER_USER_RESOURCES=d)
            args=[str(exe.resolve()),'-I',str(ROOT/'atelier_render.py'),str(target)]
            if archive:
                target=Path(d)/'garment.blend'
                args.extend([str(target),'--archive-only'])
            elif quality:args.append('--quality')
            job=subprocess.run(args,
                               input=data,env=env,cwd=d,timeout=100,stdout=subprocess.DEVNULL)
            if job.returncode or not target.is_file() or target.stat().st_size>(16777216 if archive else 4194304):return 422,b''
            result=target.read_bytes()
            if archive:return 200,result
            if not result.startswith(b'\x89PNG\r\n\x1a\n'):return 422,b''
            return 200,result
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''

