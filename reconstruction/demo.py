"""WEAVEME guest website. Bind to loopback behind a TLS reverse proxy."""
import json, os, re, threading, time, mimetypes, subprocess, sys, socket
from collections import deque
from live_token import LiveTokens
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from service import fit_ready, assistant, extract_pbr, try_on, segment, models_ready

ROOT=Path(__file__).resolve().parent
PUBLIC=ROOT.parent/'dist-demo'
MB=1024**2
JSON='application/json'
ROUTES={
    'live-token':(128,JSON,JSON),
    'advice':(32768,JSON,JSON), 'voice':(960000,'application/octet-stream',JSON),
    'segment':(6*MB,JSON,'image/png'), 'extract-pbr':(24*MB,JSON,JSON),
    'try-on':(24*MB,JSON,'image/png'), 'reconstruct-3d':(6*MB,'image/png','model/gltf-binary')
}
def infer(task,data,metal):
    if task in ('advice','voice'):return assistant('/'+task,data)
    if task=='segment':return segment(data)
    if task=='extract-pbr':return extract_pbr(data)
    if task=='try-on':return try_on(data)
    if task!='reconstruct-3d' or not data.startswith(b'\x89PNG\r\n\x1a\n'):return 400,b''
    if not models_ready():return 503,b''
    run=subprocess.run([sys.executable,'-P',str(ROOT/'demo_mesh.py'),str(int(metal))],
                       input=data,stdout=subprocess.PIPE,timeout=175,cwd=ROOT)
    if run.returncode or not run.stdout.startswith(b'glTF'):return 422,b''
    return 200,run.stdout

class Site(ThreadingHTTPServer):
    def __init__(self,port,origin='',tasks=None):
        super().__init__(('127.0.0.1',port),Visitor)
        self.origin=origin or 'http://127.0.0.1:'+str(self.server_port)
        self.tasks=set(ROUTES)-{'try-on'} if tasks is None else tasks
        self.live=LiveTokens(self.origin)
        self.worker=threading.Lock()
        self.limiter=threading.Lock()
        self.requests=deque()
    def admit(self):
        # Single-host global budget, in addition to edge IP limits.
        with self.limiter:
            now=time.monotonic()
            while self.requests and self.requests[0]<=now-60:self.requests.popleft()
            if len(self.requests)>=24:return False
            self.requests.append(now)
            return True

class Visitor(BaseHTTPRequestHandler):
    timeout=20
    def log_message(self,*args):pass
    def reply(self,status,data=b'',kind='text/plain',head=False,cookie=None):
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(data)))
        if cookie:self.send_header('Set-Cookie',cookie)
        self.send_header('Cache-Control','no-store' if self.command=='POST' or status!=200 or self.path.startswith('/ai/') else 'no-cache')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
        if status in (409,429):self.send_header('Retry-After','15')
        self.end_headers()
        if not head:self.wfile.write(data)
        # Windows may reset a connection with an unread POST body before
        # the browser receives an early 409/429. Drain only a bounded body.
        if self.command=='POST' and not getattr(self,'body_received',False):
            self.wfile.flush()
            size=self.headers.get('Content-Length','')
            try:
                self.connection.shutdown(socket.SHUT_WR)
                if re.fullmatch('[0-9]{1,9}',size):
                    left=min(24*MB,int(size))
                    deadline=time.monotonic()+.75
                    while left and time.monotonic()<deadline:
                        self.connection.settimeout(.25)
                        buf=self.rfile.read1(min(65536,left))
                        if not buf:break
                        left-=len(buf)
            except OSError:pass
    def do_HEAD(self):self.do_GET()
    def do_GET(self):
        path=self.path.split('?',1)[0]
        if path=='/ai/live-status':
            data,cookie=({'enabled':False},None)
            if 'live-token' in self.server.tasks:
                data,cookie=self.server.live.status(self.headers.get('Cookie',''))
            return self.reply(200,json.dumps(data).encode(),JSON,self.command=='HEAD',cookie)
        if path=='/ai/features':
            enabled='try-on' in self.server.tasks and fit_ready()
            return self.reply(200,b'{"tryOn":true}' if enabled else b'{"tryOn":false}',JSON,self.command=='HEAD')
        if path=='/':path='/index.html'
        if not re.fullmatch(r'/(?:index\.html|studio\.hdr|(?:assets|pose|depth|notices)/[\w.-]+)',path):
            return self.reply(404)
        file=(PUBLIC/path[1:]).resolve()
        if not file.is_relative_to(PUBLIC.resolve()) or not file.is_file():return self.reply(404)
        kind={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.css':'text/css'}.get(file.suffix)
        self.reply(200,file.read_bytes(),kind or mimetypes.guess_type(str(file))[0] or 'application/octet-stream',self.command=='HEAD')
    def do_POST(self):
        task=self.path.removeprefix('/ai/')
        if not self.path.startswith('/ai/') or task not in ROUTES:return self.reply(404)
        if task not in self.server.tasks:return self.reply(503)
        cap,kind,out=ROUTES[task]
        if (self.headers.get('Origin')!=self.server.origin or
            self.headers.get('X-Weaveme-Consent')!='user_consent_upload=true'):return self.reply(403)
        if self.headers.get('Content-Type')!=kind:return self.reply(415)
        size=self.headers.get('Content-Length','')
        if ('Transfer-Encoding' in self.headers or len(self.headers.get_all('Content-Length',[]))!=1
            or not re.fullmatch('[0-9]{1,9}',size) or not 0<int(size)<=cap):return self.reply(413)
        if not self.server.admit():return self.reply(429)
        if not self.server.worker.acquire(False):return self.reply(409)
        try:
            data=self.rfile.read(int(size))
            self.body_received=True
            if len(data)!=int(size):return self.reply(400)
            try:status,body=self.server.live.issue(data,self.headers.get('Cookie','')) if task=='live-token' else infer(task,data,self.headers.get('X-Weaveme-Local')=='metal')
            except subprocess.TimeoutExpired:status,body=504,b''
            except (OSError,ValueError,TypeError,KeyError):status,body=503,b''
        finally:self.server.worker.release()
        self.reply(status,body if status==200 else b'',out if status==200 else 'text/plain')

if __name__=='__main__':
    origin=os.environ.get('WEAVEME_DEMO_ORIGIN','')
    if origin and not re.fullmatch(r'https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?',origin):
        raise SystemExit('WEAVEME_DEMO_ORIGIN must be an HTTPS origin without a trailing slash')
    tasks=set(ROUTES)-{'try-on'}
    if os.environ.get('WEAVEME_ENABLE_CATVTON')=='1':tasks.add('try-on')
    if not (PUBLIC/'index.html').is_file():raise SystemExit('Run npm run build:demo first')
    with Site(int(os.environ.get('WEAVEME_DEMO_PORT','7840')),origin,tasks) as site:
        os.environ.pop('DECART_API_KEY',None)  # do not pass it on to model workers
        print('WEAVEME demo',site.server_address,site.origin,flush=True)
        site.serve_forever()
