"""Guest website with one private WearAct-480p worker, never a public GPU API."""
import asyncio
import base64
import io
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from pathlib import Path

from aiohttp import ClientError, ClientSession, ClientTimeout, WSMsgType, web
from PIL import Image
from demo import Site, ROUTES, MB
from trial_budget import TrialBudget, WINDOW

WORKER = 'http://127.0.0.1:7997'
SECONDS = 30
PROMPT = 'Dress the person in the garment shown in [image1]. Preserve the person, motion and background.'
COOKIE = 'weaveme_wa'
BUCKETS = {(480,832),(544,736),(640,640),(736,544),(832,480)}


def framing(data):
    with Image.open(io.BytesIO(data)) as im:
        if im.format not in ('PNG','JPEG') or max(im.size)>1024 or min(im.size)<1 or getattr(im,'is_animated',False):
            raise ValueError('invalid image')
        im.verify()
        return im.size


def command(msg, size):
    kind = 'change_garment' if size else 'start'
    if msg.get('type') != kind or msg.get('consent') != 'wearact-video-and-garment':
        raise ValueError('unexpected operation')
    dims = msg['width'], msg['height']
    if dims not in BUCKETS or (size and size!=dims):
        raise ValueError('invalid camera dimensions')
    reference = msg['ref_image']
    prefix = 'data:image/png;base64,'
    if not reference.startswith(prefix) or len(reference)>6*MB:
        raise ValueError('invalid reference')
    framing(base64.b64decode(reference[len(prefix):],validate=True))
    return dict(type=kind,width=dims[0],height=dims[1],fps=22,ref_image=reference,
                prompt=PROMPT,num_inference_steps=2,seed=42,use_pe=False,
                input_codec='mjpeg',output_codec='mjpeg',output_quality=88), dims


async def ready(client):
    try:
        async with client.get(WORKER+'/health',timeout=2,allow_redirects=False) as res:
            health=await res.json()
            if res.status!=200 or health.get('backend')!='wan' or health.get('runtime_loaded') is not True:
                return False
        async with client.get(WORKER+'/',timeout=2,allow_redirects=False) as res:
            html=await res.text()
            match=re.search(r'window\.WEARACT_SERVER_DEFAULTS\s*=\s*(\{.*?\});',html)
            if res.status!=200 or not match:return False
            config=json.loads(match[1])
            return (config.get('record_enabled') is False and config.get('use_pe') is False
                    and (config.get('width'),config.get('height')) in BUCKETS)
    except (ClientError,TimeoutError,ValueError,AttributeError):
        return False


class Gateway(TrialBudget):
    def __init__(self, origin):
        self.origin=origin
        self.busy=asyncio.Lock()
        default=Path(__file__).resolve().parent.parent/'.workspace-data'/'wearact.sqlite'
        self.db=Path(os.environ.get('WEAVEME_WEARACT_DB',str(default)))
        self.cap=int(os.environ.get('WEAVEME_WEARACT_LIMIT','8'))
        if not 1<=self.cap<=10000:raise ValueError('invalid site limit')

    @staticmethod
    def identity(request):
        key=request.cookies.get(COOKIE,'')
        return key if re.fullmatch('[a-zA-Z0-9_-]{43}',key) else None

    async def status(self, request):
        info=dict(provider='wearact',enabled=False,seconds=SECONDS)
        key=self.identity(request) or secrets.token_urlsafe(32)
        if await ready(self.client):
            try:
                state,reset=await asyncio.to_thread(self._quota,key)
                info.update(enabled=True,state=state,resetAt=int(reset+.999))
            except (sqlite3.Error,OSError):
                info.update(state='error')
        res=web.json_response(info,headers={'Cache-Control':'no-store'})
        if info['enabled']:
            res.set_cookie(COOKIE,key,max_age=WINDOW,path='/ai/',httponly=True,samesite='Strict',
                           secure=self.origin.startswith('https:'))
        return res

    async def mirror(self, request):
        key=self.identity(request)
        if not key or request.headers.get('Origin')!=self.origin:raise web.HTTPForbidden()
        if self.busy.locked():raise web.HTTPConflict()
        async with self.busy:
            if not await ready(self.client):raise web.HTTPServiceUnavailable()
            ws=web.WebSocketResponse(max_msg_size=7*MB,compress=False,timeout=2)
            await ws.prepare(request)
            try:
                async with asyncio.timeout(8):
                    start,size=command(await ws.receive_json(),None)
                    state,_=await asyncio.to_thread(self._quota,key,True)
                    if state!='ready':
                        await ws.send_json({'type':'busy'})
                        return ws
                async with asyncio.timeout(SECONDS):
                    async with self.client.ws_connect(WORKER+'/ws',max_msg_size=3*MB) as model:
                        await self.bridge(ws,model,start,size)
            except (TimeoutError,ValueError,TypeError,KeyError,AttributeError,OSError,
                    sqlite3.Error,ClientError,RuntimeError,Image.DecompressionBombError):
                if not ws.closed:await ws.close(code=1011)
            finally:
                await ws.close()
            return ws

    async def bridge(self, ws, model, start, size):
        active=False
        async def upload():
            nonlocal active
            seq=0
            last_change=0
            interval=time.monotonic()
            count=0
            async for msg in ws:
                if time.monotonic()-interval>=1:
                    interval=time.monotonic()
                    count=0
                count+=1
                if count>100:raise ValueError('rate')
                if msg.type==WSMsgType.TEXT:
                    obj=json.loads(msg.data)
                    if obj.get('type')=='stop':return
                    if obj.get('type')=='ack':
                        await model.send_json(dict(type='ack',recv=int(obj['recv'])))
                        continue
                    if not active or seq-last_change<1:raise ValueError()
                    swap,_=command(obj,size)
                    last_change=seq
                    active=False
                    await model.send_json(swap)
                elif msg.type==WSMsgType.BINARY:
                    if not active:continue
                    data=msg.data
                    if len(data)>MB or not data.startswith(b'\xff\xd8') or framing(data)!=size:
                        raise ValueError()
                    seq+=1
                    await model.send_json(dict(type='frame_meta',seq=seq,t_capture_ms=time.time_ns()//1000000))
                    await model.send_bytes(data)
                else:return

        async def results():
            nonlocal active
            async for msg in model:
                if msg.type==WSMsgType.BINARY:
                    if active:await ws.send_bytes(msg.data)
                elif msg.type==WSMsgType.TEXT:
                    data=json.loads(msg.data)
                    kind=data.get('type')
                    if kind=='session_granted':
                        await model.send_json(start)
                    elif kind=='started':
                        if (data['width'],data['height'])!=size or data['input_codec']!='mjpeg' or data['output_codec']!='mjpeg' or not data['ref_image']:
                            raise ValueError()
                        active=True
                        await ws.send_json(dict(type='started',base=data.get('frames_out_base',0)))
                    elif kind=='output_frame' and active:
                        await ws.send_json(dict(type='frame',seq=data.get('source_seq')))
                    elif kind=='queue_position':
                        await ws.send_json(dict(type=kind,ahead=int(data.get('ahead',0))))
                    elif kind=='garment_change_rejected':
                        active=True
                        await ws.send_json(dict(type=kind))
                    elif kind in ('error','busy','stopped','timeout'):return
                else:return

        tasks=[asyncio.create_task(fn()) for fn in (upload,results)]
        try:
            done,_=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
            for task in done:task.result()
        finally:
            for task in tasks:task.cancel()
            await asyncio.gather(*tasks,return_exceptions=True)
            if not model.closed:await model.send_json(dict(type='stop'))

    async def forward(self, request):
        # Fixed loopback target. The GPU service itself is not exposed.
        if request.method not in ('GET','HEAD','POST') or not request.raw_path.startswith('/') or request.path.startswith('//'):
            raise web.HTTPForbidden()
        headers={k:request.headers[k] for k in ('Content-Type','Origin','X-Weaveme-Consent','X-Weaveme-Local') if k in request.headers}
        async with self.client.request(request.method,self.base+request.raw_path,
                data=await request.read() if request.method=='POST' else None,
                headers=headers,allow_redirects=False) as res:
            return web.Response(status=res.status,body=await res.read(),
                headers={k:v for k,v in res.headers.items() if k.lower() not in ('server','date','connection','transfer-encoding')})

    async def lifespan(self, app):
        tasks=set(ROUTES)-{'live-token','try-on'}
        if os.getenv('WEAVEME_ENABLE_CATVTON')=='1':tasks.add('try-on')
        with Site(0,self.origin,tasks) as site:
            self.base='http://127.0.0.1:'+str(site.server_port)
            thread=threading.Thread(target=site.serve_forever,daemon=True)
            thread.start()
            try:
                async with ClientSession(timeout=ClientTimeout(total=200)) as self.client:
                    yield
            finally:
                await asyncio.to_thread(site.shutdown)
                thread.join()

    def app(self):
        app=web.Application(client_max_size=24*MB+1)
        app.cleanup_ctx.append(self.lifespan)
        app.router.add_get('/ai/live-status',self.status)
        app.router.add_get('/ai/wearact',self.mirror)
        app.router.add_route('*','/{tail:.*}',self.forward)
        return app


if __name__=='__main__':
    port=int(os.getenv('WEAVEME_DEMO_PORT','7844'))
    origin=os.getenv('WEAVEME_DEMO_ORIGIN','')
    if origin and not re.fullmatch(r'https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?',origin):
        raise SystemExit('Invalid HTTPS origin')
    web.run_app(Gateway(origin or f'http://127.0.0.1:{port}').app(),host='127.0.0.1',port=port,access_log=None)
