"""Smoke-test the guest archive without a workspace database or server weights."""
import http.client, json, os, socket, subprocess, sys, time
from tempfile import TemporaryDirectory
from pathlib import Path
from zipfile import ZipFile

root=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as temp:
    with ZipFile(root/'deliverables/WEAVEME-免登录AI试玩-部署候选.zip') as z:z.extractall(temp)
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0))
        port=probe.getsockname()[1]
    origin='https://demo.example.org'
    env=dict(os.environ,WEAVEME_DEMO_PORT=str(port),WEAVEME_DEMO_ORIGIN=origin,WEAVEME_ENABLE_CATVTON='0',WEAVEME_ENABLE_DECART='0')
    proc=subprocess.Popen([sys.executable,'reconstruction/demo.py'],cwd=temp,env=env)
    def call(url,expected=200,payload=None):
        c=http.client.HTTPConnection('127.0.0.1',port,timeout=6)
        try:
            c.request('POST' if payload else 'GET',url,payload,{'Content-Type':'application/json','Origin':origin,'X-Weaveme-Consent':'user_consent_upload=true'})
            res=c.getresponse()
            assert res.status==expected,(url,res.status)
            return res.read()
        finally:c.close()
    try:
        for _ in range(50):
            try:
                with socket.create_connection(('127.0.0.1',port),timeout=.2):break
            except OSError:time.sleep(.1)
        site=Path(temp)/'dist-demo'
        for path in site.rglob('*'):
            if path.is_file():assert call('/'+path.relative_to(site).as_posix())==path.read_bytes()
        assert b'WEAVEME' in call('/')
        assert json.loads(call('/ai/features'))=={'tryOn':False}
        assert json.loads(call('/ai/live-status'))=={'enabled':False}
        call('/ai/live-token',503,'{"consent":"decart-video-and-garment"}')
        call('/api/works',404)
        for route in ['/scene','/studio-tools','/atelier','/atelier-hd','/ai/scene','/ai/studio-tools']:
            call(route,404,'{}')
        call('/ai/advice',503,json.dumps(dict(question='test',project='',reference='',history='',user_consent_upload=True)))
        print('Guest archive verified, studio API absent, uninstalled model returns 503')
    finally:
        proc.terminate()
        proc.wait()
