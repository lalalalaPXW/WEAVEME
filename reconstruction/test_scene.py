import http.client
import json
import struct
import unittest
from unittest.mock import patch,MagicMock
import scene_api
import studio_tools
from assistant_api import assistant
from service import Local, reserve

def glb(edit=None):
    doc={'asset':{'version':'2.0'},'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0}}]}],
         'scenes':[{'nodes':[0]}],'buffers':[{'byteLength':36}],'bufferViews':[{'buffer':0,'byteLength':36}],
         'accessors':[{'componentType':5126,'count':3,'type':'VEC3','bufferView':0}]}
    if edit:edit(doc)
    header=json.dumps(doc).encode()
    header+=b' '*(-len(header)%4)
    return struct.pack('<4sIII4s',b'glTF',2,64+len(header),len(header),b'JSON')+header+struct.pack('<I4s',36,b'BIN\0')+bytes(36)

def packet(doc,**changes):
    data=dict(kind='jewel',light='carbon',transparent=True,bevel=False,thickness=False,exposure=.5,angle=30,size=600)
    data.update(changes)
    header=json.dumps(data).encode()
    return struct.pack('<I',len(header))+header+doc

class Snapshot(unittest.TestCase):
    def test_minimal_scene(self):
        self.assertEqual(scene_api.check_glb(glb()),1)
        self.assertEqual(scene_api.parse(packet(glb(),bevel=True))[1],glb())
        self.assertTrue(scene_api.parse(packet(glb(),kind='cloth',refine=True))[0]['refine'])
        self.assertTrue(scene_api.parse(packet(glb(),kind='cloth',thickness=True))[0]['thickness'])
    def test_surface_detail(self):
        for kind in ['cloth','jewel']:
            self.assertEqual(scene_api.parse(packet(glb(),kind=kind,surfaceDetail=72))[0]['surfaceDetail'],72)
        for values in [dict(surfaceDetail=v) for v in (True,1.3,101,-1,'72')]+[dict(kind='model',surfaceDetail=28)]:
            self.assertEqual(scene_api.render(packet(glb(),**values))[0],400)
    def test_static_and_embedded_only(self):
        for change in [
            lambda d:d['nodes'][0].update(children=[0]),lambda d:d['buffers'][0].update(uri='file:///work'),
            lambda d:d.update(images=[{'uri':'remote'}]),lambda d:d.update(animations=[{}]),
            lambda d:d.update(extensionsUsed=['EXT_meshopt_compression']),
            lambda d:d['meshes'][0]['primitives'][0].update(mode=1),
            lambda d:d['accessors'][0].update(count=4000),
            lambda d:d['bufferViews'][0].update(byteOffset=1),
            lambda d:d['accessors'][0].update(sparse={}),
            lambda d:d.update(images=[{'bufferView':0,'mimeType':'image/png'}])]:
            self.assertEqual(scene_api.render(packet(glb(change)))[0],400)
    def test_invalid_parameters_stop_before_subprocess(self):
        with patch('scene_api.subprocess.run') as spawn:
            for opts in [dict(refine=True),dict(kind='cloth',refine=1),dict(thickness=True),dict(bevel=True,kind='model'),dict(path='elsewhere'),dict(exposure=float('nan')),dict(size=True),dict(size=8000),dict(angle=181)]:
                self.assertEqual(scene_api.render(packet(glb(),**opts))[0],400)
            for data in [b'',b'BAD!',packet(glb()[:-2])]:
                self.assertEqual(scene_api.render(data)[0],400)
            spawn.assert_not_called()
    def test_only_one_queued_render(self):
        with patch('service.busy') as slot,patch('service.pending_preview') as queue:
            slot.acquire.side_effect=[False,False,False,True,False]
            queue.acquire.side_effect=[False,True,True]
            self.assertFalse(reserve('/studio-tools'))
            self.assertFalse(reserve('/scene'))
            self.assertTrue(reserve('/atelier'))
            slot.acquire.assert_called_with(timeout=3)
            queue.release.assert_called_once()
            slot.acquire.side_effect=[False,False]
            self.assertFalse(reserve('/scene'))
            self.assertEqual(queue.release.call_count,2)
    def test_local_origin_only(self):
        req=object.__new__(Local)
        for route in ['/scene','/studio-tools']:
            req.path=route
            for origin,valid in [('null',True),('http://127.0.0.1:7835',True),('https://example.net',False),('',False)]:
                req.headers={'Host':'127.0.0.1:7834','Origin':origin}
                self.assertEqual(req.valid(),valid)
                req.headers['Host']='example.net'
                self.assertFalse(req.valid())

class Models(unittest.TestCase):
    request=dict(name='design_jewel',provider='builtin',model='',question='设计一枚戒指',current=None)
    args=dict(kind='戒指',metal='#D4AF37',gem='#078360',cut='水滴',weight='纤细')
    def invoke(self,**change):
        return studio_tools.invoke(json.dumps({**self.request,**change}).encode())
    def test_worker_fixed_schema(self):
        call=dict(name='design_jewel',arguments=self.args)
        with patch('studio_tools.subprocess.run') as run:
            run.return_value.returncode=0
            run.return_value.stdout=json.dumps({'text':'<tool_call>'+json.dumps(call)+'</tool_call>'})
            status,data=self.invoke()
            self.assertEqual(status,200)
            self.assertEqual(json.loads(data),call)
            payload=json.loads(run.call_args.kwargs['input'])
            self.assertEqual(payload['studioTools'],[studio_tools.schema('design_jewel')])
            self.assertEqual(payload['project']+payload['history']+payload['reference'],'')
    def test_no_arbitrary_routes_or_tools(self):
        with patch('studio_tools.complete') as run:
            for change in [dict(provider='remote'),dict(model='cloud'),dict(provider='ollama',model='m:cloud'),
                           dict(name='run_code'),dict(question=''),dict(files=['picture']),dict(current={'path':'local'}),
                           dict(provider='lmstudio',model='http://example.net'),dict(name='edit_jewel')]:
                self.assertEqual(self.invoke(**change)[0],400)
            run.assert_not_called()
            self.assertEqual(assistant('/advice',b'{"tool":"studio","user_consent_upload":true}')[0],400)
    def test_reject_malformed_or_unscoped_results(self):
        with patch('studio_tools.complete') as run:
            for item in [None,{},[],dict(name='design_jewel',arguments={**self.args,'code':'bad'}),
                         dict(name='edit_jewel',arguments=self.args),dict(name='design_jewel',arguments={**self.args,'cut':'unknown'})]:
                run.return_value=item
                self.assertEqual(self.invoke()[0],422)
    def test_loopback_adapters(self):
        with patch.object(http.client,'HTTPConnection') as conn:
            result=MagicMock()
            result.status=200
            conn.return_value.getresponse.return_value=result
            for provider,port in [('ollama',11434),('lmstudio',1234)]:
                for copies in [1,0,2]:
                    fn=dict(name='design_jewel',arguments=json.dumps(self.args))
                    calls=[dict(type='function',function=fn)]*copies
                    result.read.return_value=json.dumps({'choices':[{'message':{'tool_calls':calls}}]}).encode()
                    status,_=self.invoke(provider=provider,model='qwen3:8b')
                    self.assertEqual(status,200 if copies==1 else 422)
                    self.assertEqual(conn.call_args.args,('127.0.0.1',port))
                    args=conn.return_value.request.call_args.args
                    self.assertEqual(args[:2],('POST','/v1/chat/completions'))
                    self.assertEqual(json.loads(args[2])['tools'],[studio_tools.schema('design_jewel')])
                result.status=302
                self.assertEqual(self.invoke(provider=provider,model='test')[0],503)
                result.status=200
