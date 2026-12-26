"""No downloads or GPU needed. Larger end-to-end check in scripts/check-ootd.cjs."""
from pathlib import Path
import io, base64, json, subprocess, unittest
from unittest.mock import patch, call
from PIL import Image, ImageDraw, ImageChops
import service, fetch_ootd
import ootd_worker as worker


def url(im):
    out = io.BytesIO()
    im.save(out,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(out.getvalue()).decode()


def sample(size=(288,432)):
    person=Image.new('RGB',size,'navy')
    mask=Image.new('L',size)
    ImageDraw.Draw(mask).rectangle([10,6,129,120],fill=255)
    cloth=Image.new('RGBA',(64,48),'#992211ff')
    return dict(user_consent_upload=True,person=url(person),cloth=url(cloth),mask=url(mask),aligned=url(person))


class OOTD(unittest.TestCase):
    def test_request(self):
        p=sample()
        for change,status in [({'user_consent_upload':1},403),({'style':'detail'},400),
                              ({'aligned':None},400),({'mask':'https://invalid.example'},400),
                              ({'person':[]},400)]:
            self.assertEqual(service.ootd(json.dumps(dict(p,**change)))[0],status)
        with patch.object(service,'ootd_ready',return_value=False):
            self.assertEqual(service.ootd(json.dumps(p))[0],503)
        with patch.object(service,'ootd_ready',return_value=True),patch.object(service.subprocess,'run') as run:
            run.side_effect=subprocess.TimeoutExpired('worker',1)
            self.assertEqual(service.ootd(json.dumps(p))[0],504)
            run.side_effect=None
            run.return_value=subprocess.CompletedProcess([],0,stdout=b'bad output')
            self.assertEqual(service.ootd(json.dumps(p))[0],422)
            self.assertIn('ootd_worker.py',str(run.call_args.args))
        self.assertEqual(service.try_on(json.dumps(dict(p,style='ootd')))[0],400)

    def test_malformed_masks(self):
        p=sample()
        for change in [dict(mask=url(Image.new('L',(64,64),255))),
                       dict(aligned=url(Image.new('RGBA',(100,100),'white'))),
                       dict(aligned=url(Image.new('RGBA',(288,432)))),
                       dict(mask=url(Image.new('L',(288,432)))),
                       dict(mask=url(Image.new('L',(288,432),255))),
                       dict(cloth=url(Image.new('RGBA',(100,110))))]:
            with self.assertRaises(ValueError):
                worker.prepare(dict(p,**change))

    def test_inverse_map(self):
        for size in [(288,432),(640,200),(180,840)]:
            for dx,dy in [(0,0),(size[0]-145,size[1]-130)]:
                p=sample(size)
                mask=Image.new('L',size)
                ImageDraw.Draw(mask).rectangle([dx+10,dy+6,dx+129,dy+120],fill=255)
                p['mask']=url(mask)
                batch=worker.prepare(p)
                self.assertEqual(batch.frame.size,(768,1024))
                self.assertEqual(batch.ref.size,batch.frame.size)
                self.assertEqual(batch.selection.size,batch.frame.size)
                self.assertTrue(batch.selection.getbbox())
                out=batch.compose(Image.new('RGB',batch.frame.size,'green'))
                self.assertEqual(out.size,size)
                delta=ImageChops.difference(out,batch.person)
                self.assertEqual(delta.getbbox(),mask.getbbox())
                self.assertEqual(out.getpixel((dx+50,dy+50)),(0,128,0))

    def test_cleanup_only_restores_exposed_background(self):
        frame=Image.new('RGB',worker.SIZE,'navy')
        mask=Image.new('L',worker.SIZE)
        ImageDraw.Draw(mask).rectangle((200,300,560,780),fill=255)
        ImageDraw.Draw(mask).rectangle((560,320,700,345),fill=255)
        ImageDraw.Draw(frame).rectangle((560,327,700,340),fill='white')
        projected=Image.new('RGBA',worker.SIZE)
        ImageDraw.Draw(projected).rectangle((200,300,560,780),fill='red')
        batch=worker.Crop(frame,mask,frame,mask,projected,(0,0,*worker.SIZE),projected)
        result=batch.compose(worker.clean_background(batch,Image.new('RGB',worker.SIZE,'red')))
        self.assertEqual(result.getpixel((559,335)),(255,0,0))
        self.assertLess(result.getpixel((640,335))[0],10)
        self.assertGreater(result.getpixel((640,335))[2],110)
        self.assertEqual(result.getpixel((602,380)),frame.getpixel((602,380)))

    def test_local_only(self):
        from types import SimpleNamespace
        import os
        with patch.dict(os.environ,WEAVEME_TRUSTED_SITE='https://example.org'):
            for origin,ok in [('null',True),('http://127.0.0.1:7835',True),('https://example.org',False),('',False)]:
                req=SimpleNamespace(path='/ootd',headers={'Host':'127.0.0.1:7834','Origin':origin})
                self.assertEqual(service.Local.valid(req),ok)
        for name,(location,_,digest) in fetch_ootd.FILES.items():
            self.assertRegex(location,r'^https://huggingface.co/(levihsu/OOTDiffusion|openai/clip-vit-large-patch14)/resolve/[0-9a-f]{40}/')
            self.assertTrue(name.endswith(('.safetensors','.json')))
            self.assertIn(len(digest),(40,64))

    def test_selective_install(self):
        import fit_install as f
        with patch.object(f,'python',Path(__file__)),patch.object(f,'fetch') as fetch, \
             patch('subprocess.run'),patch.object(fetch_ootd,'install') as install, \
             patch.object(f.sys,'version_info',(3,12)),patch.object(f.sys,'platform','win32'):
            f.install(ootd_only=True)
            install.assert_called_once_with()
            self.assertEqual({c.args[0] for c in fetch.call_args_list},{'vae/config.json',f.TORCH,f.VAE})
            self.assertIn(call(f.VAE,4),fetch.call_args_list)

