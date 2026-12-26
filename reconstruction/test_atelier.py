import json
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from atelier import render,valid
from assistant_api import assistant
from service import Local

class AtelierTests(unittest.TestCase):
    def setUp(self):
        self.plan=dict(shape='裹身长衣',lapel='绒领',fabric='粗花呢',trim='流苏',direction='偏左',volume='大摆',
                       length='长',base='#456789',lining='#887766',accent='#aabbcc',seed=7,
                       sites=['袖','摆'],sash=True,drop=.13,slope=.1)
    def test_optional_fringe_style(self):
        for style in ('散穗','卷穗','绞穗'):
            self.assertTrue(valid(dict(self.plan,fringeStyle=style)))
        for style in (None,1,'bad',[]):
            self.assertFalse(valid(dict(self.plan,fringeStyle=style)))
    def test_shoulder_wrap(self):
        for k in ['左','右','双']:
            self.assertTrue(valid(dict(self.plan,shawlSide=k,shawlDrop=.18,fringeStyle='混纱穗')))
        for k in ['其他',None,True,{}]:
            self.assertFalse(valid(dict(self.plan,shawlSide=k)))
        for k in [True,'0.1',None,.079,.241,float('nan')]:
            self.assertFalse(valid(dict(self.plan,shawlDrop=k)))
    def test_fringe_sides(self):
        for key in ['cuffSide','shoulderSide']:
            for side in ['左','右','双']:
                self.assertTrue(valid({**self.plan,key:side}))
            for side in [None,0,[],'front']:
                self.assertFalse(valid({**self.plan,key:side}))
    def test_only_style(self):
        self.assertTrue(valid(self.plan))
        with patch('atelier.subprocess.run') as job:
            for bad in [dict(path='bad'),dict(base='red'),dict(seed=True),dict(drop='1.0'),dict(sites=['unknown']),
                        dict(slope=float('nan')),dict(fabric='bad'),dict(sites=['袖']*5),dict(sash=1),dict(seed=65536)]:
                self.assertEqual(render(json.dumps({**self.plan,**bad}).encode())[0],400)
            job.assert_not_called()
    def test_no_remote_render(self):
        for path in ['/atelier','/atelier-blend','/atelier-hd']:
            with patch.dict('os.environ',{'WEAVEME_TRUSTED_SITE':'https://studio.example'}):
                for origin,ok in [('null',True),('http://127.0.0.1:7835',True),('https://studio.example',False),('',False)]:
                    req=SimpleNamespace(path=path,headers={'Host':'127.0.0.1:7834','Origin':origin})
                    self.assertEqual(Local.valid(req),ok)
    def test_no_renderer(self):
        with patch.dict('os.environ',{'WEAVEME_BPY_PYTHON':'missing-bpy-for-test'}):
            self.assertEqual(render(json.dumps(self.plan).encode())[0],503)
    def test_only_garment_text(self):
        body=dict(tool='garment',question='做一件大衣',project='',reference='',history='',user_consent_upload=True)
        with patch('assistant_api.subprocess.run',return_value=SimpleNamespace(returncode=0,stdout=b'{"text":"ok"}')),patch('assistant_api.Path.is_file',return_value=True):
            self.assertEqual(assistant('/advice',json.dumps(body).encode())[0],200)
            for k in [dict(file='bad'),dict(tool='execute'),dict(image='test')]:
                self.assertEqual(assistant('/advice',json.dumps({**body,**k}).encode())[0],400)

