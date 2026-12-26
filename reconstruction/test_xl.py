"""No model downloads or GPU needed for local endpoint/schema tests."""
import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace
from PIL import Image, ImageDraw, ImageChops
from test_ootd import sample, url
import service, fit_install, fetch_kolors, fetch_idm, fetch_dense, idm_worker, kolors_worker


def design():
    cloth=Image.new('RGBA',(960,960))
    ImageDraw.Draw(cloth).rectangle((110,110,690,800),fill='red')
    return dict(user_consent_upload=True,cloth=url(cloth),kind='upper',material='粗花呢',
                trim='错落流苏',color='雾灰',strength=64,seed=37)


class XL(unittest.TestCase):
    def test_no_trusted_site_access(self):
        req=SimpleNamespace(headers={'Origin':'https://example.org','Host':'127.0.0.1:7834'})
        with patch.dict(service.os.environ,WEAVEME_TRUSTED_SITE='https://example.org'):
            for path in ('/idm','/kolors'):
                req.path=path
                req.headers['Origin']='https://example.org'
                self.assertFalse(service.Local.valid(req))
                for origin in ('null','http://127.0.0.1:7835'):
                    req.headers['Origin']=origin
                    self.assertTrue(service.Local.valid(req))
        with service.busy:
            for path in ('/idm','/kolors'):
                self.assertFalse(service.reserve(path))

    def test_rejects_non_recipe_and_private_fields(self):
        p=design()
        for key,value in [('seed',True),('seed',1000000),('strength',48.0),('color',[]),
                          ('kind','free'),('person',p['cloth']),('material','foo'),
                          ('trim',1),('prompt','free text'),('cloth','https://example.org/image')]:
            self.assertEqual(service.kolors(json.dumps({**p,key:value}))[0],400)
        self.assertEqual(service.kolors(json.dumps({**p,'user_consent_upload':1}))[0],403)
        with patch.object(service,'xl_ready',return_value=False):
            self.assertEqual(service.kolors(json.dumps(p))[0],503)
        self.assertEqual(len(kolors_worker.planning(p)),2)

    def test_recolor_and_original_alpha(self):
        p=design()
        flat,dyed,alpha=kolors_worker.prepare(p)
        self.assertEqual(alpha.getbbox(),(110,110,691,801))
        self.assertEqual(flat.getpixel((0,0)),dyed.getpixel((0,0)))
        self.assertNotEqual(flat.getpixel((320,320)),dyed.getpixel((320,320)))
        flat,dyed,_=kolors_worker.prepare(dict(p,color='原色'))
        self.assertIsNone(ImageChops.difference(flat,dyed).getbbox())
        for im in (Image.new('RGBA',(960,960),'white'),Image.new('RGBA',(960,960)),Image.new('RGBA',(32,32))):
            with self.assertRaises(ValueError):
                kolors_worker.prepare(dict(p,cloth=url(im)))

    def test_pose_is_required_and_local(self):
        p=sample()
        for box in (None,[],[1,2,3,4],[0,0,20,40],[0,False,128,128],[1,2,3.0,4],[-1,0,61,60],[0,0,1800,400]):
            self.assertEqual(service.idm(json.dumps(dict(p,bodyBox=box)))[0],400)
        self.assertFalse(idm_worker.validate_box([0,0,130,90],(120,130)))
        p['bodyBox']=[0,0,288,432]
        self.assertTrue(idm_worker.validate_box(p['bodyBox'],(288,432)))
        self.assertEqual(service.idm(json.dumps(dict(p,base=p['cloth'])))[0],400)
        self.assertEqual(service.ootd(json.dumps(p))[0],400)
        with patch.object(service,'xl_ready',return_value=False):
            self.assertEqual(service.idm(json.dumps(p))[0],503)
        with patch.object(service,'xl_ready',return_value=True),patch.object(service,'run_image') as start:
            for route,worker,payload in ((service.idm,'idm_worker.py',p),(service.kolors,'kolors_worker.py',design())):
                raw=json.dumps(payload).encode()
                route(raw)
                start.assert_called_with(raw,worker,720)

    def test_optional_installers(self):
        with patch.object(fit_install.sys,'platform','win32'),patch.object(fit_install.sys,'version_info',(3,12)), \
             patch.object(fit_install.venv,'create'),patch.object(fit_install.subprocess,'run') as run, \
             patch.object(fit_install,'fetch') as fetch,patch.object(fetch_kolors,'install') as k, \
             patch.object(fetch_idm,'install') as i,patch.object(fetch_dense,'install') as d:
            with self.assertRaises(ValueError):fit_install.install(idm_only=True,magic_only=True)
            fit_install.install(kolors_only=True)
            fetch.assert_called_once_with(fit_install.TORCH,5)
            k.assert_called_once(); d.assert_not_called(); i.assert_not_called()
            self.assertIn('sentencepiece==0.2.1',run.call_args_list[0].args[0])
            fit_install.install(idm_only=True)
            i.assert_called_once(); d.assert_called_once(); k.assert_called_once()
            self.assertIn('opencv-python-headless==4.12.0.88',run.call_args_list[2].args[0])

    def test_manifests_contain_no_executable_modules(self):
        for module in (fetch_dense,fetch_idm,fetch_kolors):
            for name,(uri,size,digest) in module.FILES.items():
                self.assertNotIn('..',name)
                self.assertTrue(name.endswith(('.model','.txt','.json','.safetensors','.data')))
                self.assertTrue(uri.startswith('https://huggingface.co/'))
                self.assertRegex(uri,'/resolve/[a-f0-9]{40}/')
                self.assertGreater(size,0)
                self.assertRegex(digest,'^[a-f0-9]{40}([a-f0-9]{24})?$')


if __name__=='__main__':unittest.main()
