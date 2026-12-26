"""Verify an unpacked release in isolation with disposable accounts."""
from zipfile import ZipFile
from pathlib import Path
from tempfile import TemporaryDirectory
import http.client, subprocess, time, json, secrets, socket, os
root=Path(__file__).resolve().parents[1]
with TemporaryDirectory(prefix='weaveme-review-') as path:
    with ZipFile(root/'deliverables/WEAVEME-网页工作室-内部验收.zip') as z:z.extractall(path)
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        port=s.getsockname()[1]
    origin='http://127.0.0.1:'+str(port)
    env=dict(os.environ,PORT=str(port),WEAVEME_ORIGIN=origin,WEAVEME_DATA=str(Path(path)/'db'),WEAVEME_INVITE='')
    server=subprocess.Popen(['node','server/start.mjs'],cwd=path,env=env)
    cookie=''
    def call(name,method='GET',body=None):
        global cookie
        headers={'Origin':origin,'X-Weaveme':'1','Cookie':cookie,'X-Account':'review',
            'Content-Type':'application/octet-stream' if isinstance(body,bytes) else 'application/json'}
        http=httpclient('127.0.0.1',port,timeout=15)
        try:
            http.request(method,name,body,headers)
            res=http.getresponse()
            raw=res.read()
            assert res.status==200,(name,res.status)
            if res.getheader('Set-Cookie'):cookie=res.getheader('Set-Cookie').split(';')[0]
            return raw
        finally:http.close()
    httpclient=http.client.HTTPConnection
    try:
        for i in range(50):
            try:
                with socket.create_connection(('127.0.0.1',port),timeout=.5):break
            except OSError:time.sleep(.1)
        assert call('/')==call('/agent')
        for f in (Path(path)/'dist').rglob('*'):
            if f.is_file():
                assert call('/'+f.relative_to(Path(path)/'dist').as_posix())==f.read_bytes()
        call('/api/register','POST',json.dumps({'name':'review','password':secrets.token_urlsafe()}))
        for sample in ['src/studio/samples/chain.weaveme',
                       'deliverables/自由切型验证/lap-design.weaveme',
                       'deliverables/自由切型验证/lap-model.weaveme',
                       'deliverables/立体叠搭/moss.weaveme',
                       'deliverables/立体叠搭/reuse.weaveme',
                       'deliverables/一句成衣/fog.weaveme',
                       'deliverables/一句成衣/ocean.weaveme',
                       'deliverables/全局创作/blue.weaveme',
                       'deliverables/全局创作/baked.weaveme',
                       'deliverables/全局创作/model.weaveme',
                       'deliverables/全局创作/couture.weaveme']:
            project=(root/sample).read_bytes()
            saved=json.loads(call('/api/works','POST',project))
            assert call('/api/works/'+saved['id']+'/1')==project, sample
            print('Verified',Path(sample).name)
        print('Every dist resource served. Isolated registration and project round trip passed.')
    finally:
        server.terminate()
        server.wait()
