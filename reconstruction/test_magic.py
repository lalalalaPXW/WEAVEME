"""Validation, offline installation and GPU-independent mask regressions."""
from pathlib import Path
import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace
import fetch_magic
import fit_install
import service
from test_ootd import sample


class Magic(unittest.TestCase):
    def test_invalid_payload(self):
        p=sample()
        for change,status in [({'user_consent_upload':False},403),({'user_consent_upload':1},403),
                              ({'prompt':'custom'},400),({'aligned':None},400),({'mask':'file.png'},400)]:
            self.assertEqual(service.magic(json.dumps(dict(p,**change)))[0],status)
        with patch.object(service,'magic_ready',return_value=False):
            self.assertEqual(service.magic(json.dumps(p))[0],503)
        with patch.object(service,'magic_ready',return_value=True),patch.object(service.subprocess,'run') as run:
            run.return_value=SimpleNamespace(returncode=0,stdout=bytes.fromhex('89504e470d0a1a0a'))
            self.assertEqual(service.magic(json.dumps(p))[0],200)
            self.assertIn('magic_worker.py',str(run.call_args.args))
        self.assertEqual(service.try_on(json.dumps(dict(p,style='magic')))[0],400)

    def test_prior_result_is_optional_and_local(self):
        payload=sample()
        payload['base']=payload['person']
        with patch.object(service,'magic_ready',return_value=False):
            self.assertEqual(service.magic(json.dumps(payload))[0],503)
            self.assertEqual(service.ootd(json.dumps(payload))[0],400)
            self.assertEqual(service.magic(json.dumps(dict(payload,base='remote')))[0],400)

    def test_origin(self):
        import os
        with patch.dict(os.environ,WEAVEME_TRUSTED_SITE='https://example.org'):
            for origin,allowed in [('null',True),('http://127.0.0.1:7835',True),('https://example.org',False)]:
                req=SimpleNamespace(path='/magic',headers={'Host':'127.0.0.1:7834','Origin':origin})
                self.assertEqual(service.Local.valid(req),allowed)

    def test_selective_install(self):
        f=fit_install
        with patch.object(f,'python',Path(__file__)),patch.object(f,'fetch') as fetch, \
             patch('subprocess.run'),patch.object(fetch_magic,'install') as install, \
             patch.object(f.sys,'version_info',(3,12)),patch.object(f.sys,'platform','win32'):
            f.install(magic_only=True)
            install.assert_called_once_with()
            self.assertEqual({c.args[0] for c in fetch.call_args_list},{*f.CONFIG,f.UNET,f.VAE,f.TORCH})
            with self.assertRaises(ValueError):
                f.install(ootd_only=True,magic_only=True)

    def test_pinned_data(self):
        self.assertEqual(len(fetch_magic.FILES),7)
        for name,(url,_,digest) in fetch_magic.FILES.items():
            self.assertRegex(url,r'^https://huggingface.co/(ShineChen1024/MagicClothing|stable-diffusion-v1-5/stable-diffusion-v1-5)/resolve/[0-9a-f]{40}/')
            self.assertTrue(name.endswith(('.safetensors','.json','.txt')))
            self.assertEqual(len(digest),64 if name.endswith('.safetensors') else 40)

