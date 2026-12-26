from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from threading import Lock
from assistant_api import assistant, fit_python
from pathlib import Path
ROOT=Path(__file__).resolve().parent
import traceback, json, subprocess, os, re

def allowed_origin(origin):
    if origin in ('null','http://127.0.0.1:7835'):return True
    trusted=os.environ.get('WEAVEME_TRUSTED_SITE','')
    return bool(trusted and origin==trusted and re.fullmatch(r'https://[a-z0-9.-]+(:[0-9]{1,5})?',trusted))

fit_env=ROOT/'fit-env'

def fit_ready():
    files=['mix-48k-1024/attention/model.safetensors','unet/diffusion_pytorch_model.fp16.safetensors',
           'vae/diffusion_pytorch_model.fp16.safetensors','unet/config.json','vae/config.json','scheduler/scheduler_config.json']
    packages=[fit_env/'Lib/site-packages',*(fit_env/'lib').glob('python*/site-packages')]
    return (fit_python.is_file() and all((ROOT/'fit-models'/name).is_file() for name in files)
            and any(all((site/name/'__init__.py').is_file() for name in ('torch','diffusers','PIL','safetensors')) for site in packages))

def try_on(data):
    try: payload=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not isinstance(payload,dict) or payload.get('user_consent_upload') is not True:return 403,b''
    if payload.get('style','natural') not in ('natural','detail'):return 400,b''
    images=set(payload)-{'user_consent_upload','style'}
    if images not in ({'person','cloth','mask'},{'person','cloth','mask','aligned'}) or not all(
            isinstance(payload[k],str) and payload[k].startswith('data:image/png;base64,iVBORw0KGgo')
            for k in images):return 400,b''
    if not fit_ready():return 503,b''
    try:
        result=subprocess.run([str(fit_python),'-I',str(ROOT/'fit_worker.py')],input=data,
            stdout=subprocess.PIPE,timeout=330,cwd=ROOT)
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''
    if result.returncode or not result.stdout.startswith(bytes.fromhex('89504e470d0a1a0a')):return 422,b''
    return 200,result.stdout


def ootd_ready():
    from fetch_ootd import FILES, ROOT as weights
    from fetch_fit import VAE, SOURCES
    try:
        return (fit_python.is_file() and (ROOT/'fit-models/vae/config.json').is_file()
                and (ROOT/'fit-models'/VAE).stat().st_size==SOURCES[VAE][0]
                and all((weights/name).stat().st_size==size for name,(_,size,_) in FILES.items()))
    except OSError:
        return False


def magic_ready():
    from fetch_magic import FILES, ROOT as weights
    from fetch_fit import UNET, VAE, SOURCES, CONFIG
    base=ROOT/'fit-models'
    try:
        return (fit_python.is_file() and all((base/name).is_file() for name in CONFIG)
                and all((base/name).stat().st_size==SOURCES[name][0] for name in (VAE,UNET))
                and all((weights/name).stat().st_size==size for name,(_,size,_) in FILES.items()))
    except OSError:
        return False


def ootd(data):
    return upper_body(data,ootd_ready,'ootd_worker.py')


def magic(data):
    return upper_body(data,magic_ready,'magic_worker.py')


def xl_ready(model):
    import fetch_idm,fetch_dense,fetch_kolors
    manifests={'idm':(fetch_idm,fetch_dense),'kolors':(fetch_kolors,)}[model]
    try:
        return fit_python.is_file() and all((m.ROOT/file).stat().st_size==size
            for m in manifests for file,(_,size,_) in m.FILES.items())
    except OSError:return False


def idm(data):
    return upper_body(data,lambda:xl_ready('idm'),'idm_worker.py')


def kolors(data):
    from kolors_worker import request
    try:request(data)
    except PermissionError:return 403,b''
    except (ValueError,RecursionError):return 400,b''
    if not xl_ready('kolors'):return 503,b''
    return run_image(data,'kolors_worker.py',720)


def upper_body(data,ready,worker):
    try: payload=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not isinstance(payload,dict) or payload.get('user_consent_upload') is not True:return 403,b''
    if worker=='idm_worker.py':
        from idm_worker import validate_box
        if not validate_box(payload.pop('bodyBox',None)):return 400,b''
    images={'person','cloth','mask','aligned'}
    if worker=='magic_worker.py' and 'base' in payload:images.add('base')
    if set(payload)!=images|{'user_consent_upload'} or not all(
        isinstance(payload[k],str) and payload[k].startswith('data:image/png;base64,iVBORw0KGgo')
        for k in images):return 400,b''
    if not ready():return 503,b''
    return run_image(data,worker,720 if worker=='idm_worker.py' else 330)


def run_image(data,worker,timeout):
    try:
        result=subprocess.run([str(fit_python),'-I',str(ROOT/worker)],input=data,
                              stdout=subprocess.PIPE,timeout=timeout,cwd=ROOT)
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''
    if result.returncode or not result.stdout.startswith(bytes.fromhex('89504e470d0a1a0a')):return 422,b''
    return 200,result.stdout


def extract_pbr(data):
    try: payload=json.loads(data)
    except (ValueError, RecursionError): return 400,b''
    if not isinstance(payload, dict) or payload.get('user_consent_upload') is not True:
        return 403,b''
    tiles=payload.get('tiles')
    if (not isinstance(tiles,list) or len(tiles) not in (1,4)
        or any(not isinstance(t,str) or len(t)>6*1024**2 or not t.startswith('data:image/png;base64,') for t in tiles)
        or set(payload)!={'user_consent_upload','strength','tiles'}
        or type(payload['strength']) not in (float,int) or not 0<=payload['strength']<=1):
        return 400,b''
    if not fit_python.is_file(): return 503,b''
    try:
        result=subprocess.run([str(fit_python),'-I',str(ROOT/'pbr_worker.py')],input=data,
            stdout=subprocess.PIPE,timeout=75,cwd=ROOT)
    except subprocess.TimeoutExpired: return 504,b''
    except OSError: return 503,b''
    if result.returncode or not result.stdout.startswith(b'{'): return 422,b''
    return 200,result.stdout


def segment(data):
    try: payload=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not isinstance(payload,dict) or payload.get('user_consent_upload') is not True:return 403,b''
    if type(payload.get('alternatives',False)) is not bool:return 400,b''
    points=payload.get('points')
    image=payload.get('image')
    if (set(payload)-{'alternatives'}!={'image','points','user_consent_upload'} or not isinstance(image,str)
        or not image.startswith('data:image/png;base64,iVBORw0KGgo') or len(image)>6*1024**2
        or not isinstance(points,list) or not 1<=len(points)<=24
        or not all(isinstance(p,list) and len(p)==3 and all(type(x) is int for x in p)
                   and 0<=p[0]<960 and 0<=p[1]<960 and p[2] in (0,1) for p in points)
        or not any(p[2] for p in points)):return 400,b''
    if not fit_python.is_file() or not (ROOT/'sam-model/model.safetensors').is_file():return 503,b''
    try:
        result=subprocess.run([str(fit_python),'-I',str(ROOT/'segment_worker.py')],input=data,
            stdout=subprocess.PIPE,timeout=100,cwd=ROOT)
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''
    if result.returncode or not result.stdout.startswith(bytes.fromhex('89504e470d0a1a0a')):return 422,b''
    return 200,result.stdout

def draft_pattern(data):
    import pattern_worker
    try: settings=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not pattern_worker.valid(settings):return 400,b''
    import sys
    try:
        result=subprocess.run([sys.executable,'-I','-B',str(ROOT/'pattern_worker.py')],input=data,
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,cwd=ROOT,timeout=30)
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''
    if result.returncode:
        return (503 if b'ModuleNotFoundError' in result.stderr else 422),b''
    if not result.stdout.startswith(b'{') or len(result.stdout)>1024**2:return 422,b''
    return 200,result.stdout

def track_video(data):
    try: payload=json.loads(data)
    except (ValueError,RecursionError):return 400,b''
    if not isinstance(payload,dict) or payload.get('user_consent_upload') is not True:return 403,b''
    frames,points=payload.get('frames'),payload.get('points')
    if (set(payload)!={'frames','points','user_consent_upload'} or not isinstance(frames,list) or not 2<=len(frames)<=24
        or any(not isinstance(v,str) or len(v)>700000 or not v.startswith('data:image/jpeg;base64,/9j/') for v in frames)
        or not isinstance(points,list) or not 1<=len(points)<=32):return 400,b''
    for p in points:
        if (not isinstance(p,list) or len(p)!=4 or type(p[0]) is not int or not 0<=p[0]<len(frames)
            or any(type(x) not in (int,float) or not 0<=x<=1 for x in p[1:3])
            or type(p[3]) is not int or p[3] not in (0,1)):return 400,b''
    if {p[0] for p in points}!={p[0] for p in points if p[3]}:return 400,b''
    if not fit_python.is_file() or not (ROOT/'sam-model/model.safetensors').is_file():return 503,b''
    try:
        result=subprocess.run([str(fit_python),'-I',str(ROOT/'video_worker.py')],input=data,
            stdout=subprocess.PIPE,timeout=240,cwd=ROOT)
    except subprocess.TimeoutExpired:return 504,b''
    except OSError:return 503,b''
    if result.returncode or not result.stdout.startswith(bytes.fromhex('89504e470d0a1a0a')):return 422,b''
    return 200,result.stdout

def flatten_fabric(data):
    from fabric_worker import request, square
    from fetch_fabric import MODELS, ROOT as models
    try:
        task, _, _ = request(data)
    except (ValueError, RecursionError):
        return 400,b''
    try:
        if not fit_python.is_file() or any((models/task/name).stat().st_size != size
                for name,(size,_) in MODELS[task][1].items()):
            return 503,b''
        job = subprocess.run([str(fit_python),'-I',str(ROOT/'fabric_worker.py')],input=data,
                             stdout=subprocess.PIPE,timeout=240,cwd=ROOT)
    except subprocess.TimeoutExpired:
        return 504,b''
    except OSError:
        return 503,b''
    if job.returncode or not square(job.stdout):
        return 422,b''
    return 200,job.stdout

busy=Lock()
pending_preview=Lock()
def reserve(path):
    if busy.acquire(False):return True
    # A finished download or discarded render can still hold the GPU briefly.
    # Permit one waiting preview only. Other jobs keep their immediate busy reply.
    if path not in ('/atelier','/atelier-hd','/scene','/pattern') or not pending_preview.acquire(False):return False
    try:return busy.acquire(timeout=8 if path=='/pattern' else 3)
    finally:pending_preview.release()

class Local(BaseHTTPRequestHandler):
    def reply(self,status,body=b''):
        self.send_response(status)
        origin=self.headers.get('Origin')
        if allowed_origin(origin):self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Vary','Origin')
        self.send_header('Access-Control-Allow-Headers','X-Weaveme-Local, Content-Type, X-Weaveme-Consent')
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type',('application/zip' if self.path=='/scene' else 'application/json' if self.path in ('/extract-pbr','/advice','/voice','/studio-tools','/pattern') else 'application/octet-stream' if self.path=='/atelier-blend' else 'image/png' if self.path in ('/fabric','/ootd','/magic','/idm','/kolors','/try-on','/track-video','/segment','/atelier','/atelier-hd') else 'model/gltf-binary') if status==200 else 'text/plain')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        try:self.wfile.write(body)
        except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError):
            # The local user may have closed a preview during a render.
            self.close_connection=True
    def valid(self):
        if self.path in ('/atelier','/atelier-hd','/atelier-blend','/scene','/studio-tools','/fabric','/ootd','/magic','/idm','/kolors','/track-video','/pattern'):
            return self.headers.get('Host')=='127.0.0.1:7834' and self.headers.get('Origin') in ('null','http://127.0.0.1:7835')
        return self.path in ('/reconstruct-3d','/try-on','/extract-pbr','/segment','/voice','/advice') and self.headers.get('Host')=='127.0.0.1:7834' and allowed_origin(self.headers.get('Origin'))
    def do_OPTIONS(self):
        self.reply(204 if self.valid() else 403)
    def do_POST(self):
        fit=self.path in ('/try-on','/ootd','/magic','/idm')
        pbr=self.path=='/extract-pbr'
        valid_type=(self.headers.get('X-Weaveme-Local')==self.path[1:] and self.headers.get('Content-Type')=='application/json') if (fit or pbr or self.path in ('/fabric','/kolors','/pattern','/track-video','/segment','/advice','/atelier','/atelier-hd','/atelier-blend','/studio-tools')) else (
            self.headers.get('X-Weaveme-Local') in ('1','metal')
            and self.headers.get('X-Weaveme-Consent')=='user_consent_upload=true'
            and self.headers.get('Content-Type')=='image/png')
        if self.path=='/scene':
            valid_type=self.headers.get('X-Weaveme-Local')=='scene' and self.headers.get('Content-Type')=='application/octet-stream'
        if self.path=='/voice':
            valid_type=(self.headers.get('X-Weaveme-Local')=='voice' and self.headers.get('Content-Type')=='application/octet-stream'
                        and self.headers.get('X-Weaveme-Consent')=='user_consent_upload=true')
        if not self.valid() or not valid_type:
            return self.reply(403)
        length=self.headers.get('Content-Length','')
        if not length.isdigit() or not 0<int(length)<=(49 if self.path=='/scene' else 24 if fit or pbr else 9 if self.path=='/track-video' else 6)*1024**2:return self.reply(413)
        if int(length)>{'/fabric':512*1024,'/scene':48*1024**2+1028,'/voice':960000,'/advice':32768,'/pattern':2048,'/studio-tools':8192,'/atelier':2048,'/atelier-hd':2048,'/atelier-blend':2048}.get(self.path,24*1024**2):return self.reply(413)
        if not reserve(self.path):return self.reply(409)
        try:
            self.connection.settimeout(20)
            data=self.rfile.read(int(length))
            if self.path=='/studio-tools':
                from studio_tools import invoke
                return self.reply(*invoke(data))
            if self.path=='/scene':
                from scene_api import render
                return self.reply(*render(data))
            if self.path in ('/atelier','/atelier-hd','/atelier-blend'):
                from atelier import render
                return self.reply(*render(data,archive=self.path=='/atelier-blend',quality=self.path=='/atelier-hd'))
            if self.path in ('/voice','/advice'):return self.reply(*assistant(self.path,data))
            if self.path=='/pattern':return self.reply(*draft_pattern(data))
            if self.path=='/fabric':return self.reply(*flatten_fabric(data))
            if self.path=='/track-video':return self.reply(*track_video(data))
            if self.path=='/segment':return self.reply(*segment(data))
            if self.path=='/ootd':return self.reply(*ootd(data))
            if self.path=='/kolors':return self.reply(*kolors(data))
            if self.path=='/idm':return self.reply(*idm(data))
            if self.path=='/magic':return self.reply(*magic(data))
            if fit:return self.reply(*try_on(data))
            if pbr:return self.reply(*extract_pbr(data))
            if not data.startswith(bytes.fromhex('89504e470d0a1a0a')):return self.reply(400)
            try:
                from engine import reconstruct
                if not models_ready():return self.reply(503)
                mesh=reconstruct(data,metal=self.headers.get('X-Weaveme-Local')=='metal')
            except ImportError:return self.reply(503)
            except Exception:
                traceback.print_exc()
                return self.reply(422)
            self.reply(200,mesh)
        finally:busy.release()

def models_ready():
    for name,size in [('encoder',150000000),('backbone',650000000),('decoder',90000)]:
        file=ROOT/'models'/(name+'.verified.onnx')
        if not file.exists() or file.stat().st_size<size:return False
    return True

if __name__=='__main__':
    print('TripoSR weights:', 'installed' if models_ready() else 'missing',flush=True)
    print('SAM 2.1 weights:', 'installed' if (ROOT/'sam-model/model.safetensors').is_file() else 'missing',flush=True)
    server=ThreadingHTTPServer(('127.0.0.1',7834),Local)
    for model in ('idm','kolors'):
        print(model,'local files:', 'installed' if xl_ready(model) else 'incomplete',flush=True)
    print('OOTDiffusion HD local files:', 'installed' if ootd_ready() else 'incomplete',flush=True)
    print('MagicClothing inpaint local files:', 'installed' if magic_ready() else 'incomplete',flush=True)
    print('CatVTON local files:', 'installed' if fit_ready() else 'incomplete',flush=True)
    print('WEAVEME local service ready on 127.0.0.1:7834. Ctrl+C to stop.',flush=True)
    import sys, webbrowser
    if '--open' in sys.argv:
        webbrowser.open((ROOT.parent/'deliverables'/'WEAVEME-工作室-v5.html').as_uri())
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
