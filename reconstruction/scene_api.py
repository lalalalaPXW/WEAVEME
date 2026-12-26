"""Loopback scene transfer. Handles only self-contained static GLB snapshots."""
import io, json, math, os, struct, subprocess, tempfile, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
LIMIT=48*1024**2
def require(test):
    if not test:
        raise ValueError('invalid studio snapshot')

def settings(o):
    require(isinstance(o,dict) and set(o)-{'refine','surfaceDetail'}=={'kind','light','transparent','size','exposure','angle','bevel','thickness'})
    require(o['kind'] in ('jewel','cloth','model') and o['light'] in ('ivory','carbon','pearl'))
    require(type(o['transparent']) is bool and type(o['bevel']) is bool and type(o['size']) is int and o['size'] in (600,1000,1600))
    require(type(o['exposure']) in (float,int) and -2<=o['exposure']<=2)
    require(type(o['thickness']) is bool and (not o['thickness'] or o['kind']=='cloth'))
    require(type(o.get('refine',False)) is bool and (not o.get('refine') or o['kind']=='cloth'))
    detail=o.get('surfaceDetail',0)
    require(type(detail) is int and 0<=detail<=100 and (not detail or o['kind'] in ('cloth','jewel')))
    require(not o['bevel'] or o['kind']=='jewel')
    require(type(o['angle']) in (float,int) and -180<=o['angle']<=180)
    return o

def bounded(value,level=0):
    require(level<=32)
    if isinstance(value,dict):
        for k,v in value.items():
            require(k.lower()!='uri')
            bounded(v,level+1)
    elif isinstance(value,list):
        for v in value:bounded(v,level+1)
    elif isinstance(value,str):require(len(value)<2048)
    elif isinstance(value,(float,int)):require(math.isfinite(value) and abs(value)<1e10)

def check_glb(data):
    require(48<len(data)<=LIMIT)
    magic,ver,length,n,tag=struct.unpack_from('<4sIII4s',data)
    require(magic==b'glTF' and ver==2 and length==len(data) and tag==b'JSON' and n<=4*1024**2 and n%4==0 and 28+n<length)
    doc=json.loads(data[20:20+n])
    bounded(doc)
    count,tag=struct.unpack_from('<I4s',data,20+n)
    require(tag==b'BIN\0' and count+28+n==length and len(doc['buffers'])==1 and 0<=count-doc['buffers'][0]['byteLength']<=3)
    require(doc['asset']['version']=='2.0' and not any(doc.get(k) for k in ['animations','skins','cameras']))
    require(all(e.startswith(('KHR_materials_','KHR_texture_transform','KHR_mesh_quantization')) for e in doc.get('extensionsUsed',[])))
    nodes=doc['nodes']
    require(0<len(nodes)<=4096 and 0<len(doc['meshes'])<=1800)
    seen=set()
    def visit(i,level):
        require(type(i) is int and 0<=i<len(nodes) and i not in seen and level<=48)
        seen.add(i)
        for child in nodes[i].get('children',[]):visit(child,level+1)
    require(len(doc['scenes'])==1)
    for i in doc['scenes'][0]['nodes']:visit(i,0)
    require(len(seen)==len(nodes))
    views=doc['bufferViews']
    for view in views:
        size=view['byteLength']
        offset=view.get('byteOffset',0)
        require(view['buffer']==0 and type(offset) is int and type(size) is int and size>0 and offset>=0 and offset+size<=count)
    total=0
    for a in doc['accessors']:
        require('sparse' not in a and type(a['count']) is int and 0<a['count']<=4500000)
        size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a['componentType']]*{'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        v=views[a['bufferView']]
        stride=v.get('byteStride',size)
        require(stride>=size and a.get('byteOffset',0)>=0 and a.get('byteOffset',0)+size+(a['count']-1)*stride<=v['byteLength'])
        total+=a['count']*size
    require(total<=128*1024**2)
    tris=0
    for node in nodes:
        if 'mesh' not in node:continue
        for block in doc['meshes'][node['mesh']]['primitives']:
            require(block.get('mode',4)==4 and 'targets' not in block and 'extensions' not in block)
            tris+=doc['accessors'][block.get('indices',block['attributes']['POSITION'])]['count']//3
    require(0<tris<=1800000)
    pixels=0
    for image in doc.get('images',[]):
        v=views[image['bufferView']]
        off=28+n+v.get('byteOffset',0)
        require(image['mimeType']=='image/png' and v['byteLength']>=24 and data[off:off+8]==b'\x89PNG\r\n\x1a\n')
        w,h=struct.unpack_from('>II',data,off+16)
        require(0<w<=4096 and 0<h<=4096)
        pixels+=w*h
    require(pixels<=32000000)
    return tris

def parse(data):
    n=struct.unpack_from('<I',data)[0]
    require(0<n<=1024)
    options=settings(json.loads(data[4:4+n]))
    scene=data[4+n:]
    check_glb(scene)
    return options,scene

def render(data):
    try:options,scene=parse(data)
    except (ValueError,KeyError,TypeError,IndexError,OverflowError,AttributeError,RecursionError,struct.error):
        return 400,b''
    exe=Path(os.environ.get('WEAVEME_BPY_PYTHON',ROOT.parent/'.studio3'/'blender-proof'/'python.exe'))
    if not exe.is_file():return 503,b''
    try:
        with tempfile.TemporaryDirectory(prefix='weaveme-scene-') as folder:
            wd=Path(folder)
            (wd/'work.glb').write_bytes(scene)
            (wd/'options.json').write_text(json.dumps(options),encoding='utf8')
            env=dict(os.environ,BLENDER_USER_RESOURCES=folder)
            result=subprocess.run([str(exe.resolve()),'-I',str(ROOT/'scene_worker.py')],cwd=wd,env=env,
                                  timeout=170,stdout=subprocess.DEVNULL)
            if result.returncode:return 422,b''
            out=io.BytesIO()
            with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED) as z:
                for name in ('preview.png','studio.blend','geometry.json'):
                    path=wd/name
                    if not path.is_file() or path.stat().st_size>96*1024**2:return 422,b''
                    z.write(path,name)
                baked=wd/'result.glb'
                if baked.is_file() and 48<baked.stat().st_size<=31*1024**2:
                    result=baked.read_bytes()
                    try:check_glb(result)
                    except (ValueError,KeyError,TypeError,IndexError,OverflowError,AttributeError,RecursionError,struct.error):pass
                    else:z.writestr('result.glb',result)
            return 200,out.getvalue()
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''

