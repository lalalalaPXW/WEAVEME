import base64
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import fabric_worker as worker
import fetch_fabric
import service


class FabricTests(unittest.TestCase):
    png=worker.HEADER+(256).to_bytes(4,'big')*2
    body=dict(user_consent_upload=True, task='texture', seed=0, tile=worker.PREFIX+base64.b64encode(png).decode())

    def payload(self,**changes):
        return json.dumps({**self.body,**changes}).encode()

    def test_closed_request(self):
        with patch('subprocess.run') as run:
            for change in [dict(user_consent_upload=1),dict(user_consent_upload=False),dict(seed=-1),
                           dict(seed=True),dict(seed=2**31),dict(seed=3.2),dict(task='../print'),
                           dict(task=''),dict(url='elsewhere'),dict(tile=worker.PREFIX+'AA=='),
                           dict(tile='file:///test'),dict(tile=worker.PREFIX+'!')]:
                self.assertEqual(service.flatten_fabric(self.payload(**change)),(400,b''))
            for malformed in [b'[]',b'invalid',b'['*1200,b'a'*(worker.LIMIT+1)]:
                self.assertEqual(service.flatten_fabric(malformed),(400,b''))
            run.assert_not_called()
        self.assertEqual(worker.request(self.payload(task='print',seed=2**31-1)),('print',2**31-1,self.png))

    def test_missing_and_failed_model(self):
        with TemporaryDirectory() as folder,patch.object(fetch_fabric,'ROOT',Path(folder)),patch('subprocess.run') as run:
            self.assertEqual(service.flatten_fabric(self.payload()),(503,b''))
            run.assert_not_called()
            with patch.object(service,'fit_python',Path(__file__)),patch.dict(fetch_fabric.MODELS,texture=('test',{})):
                run.side_effect=subprocess.TimeoutExpired('worker',240)
                self.assertEqual(service.flatten_fabric(self.payload()),(504,b''))
                run.side_effect=None
                for exit_code,output,status in [(1,self.png,422),(0,b'html',422),(0,self.png,200)]:
                    run.return_value=subprocess.CompletedProcess([],exit_code,output)
                    self.assertEqual(service.flatten_fabric(self.payload()),(status,output if status==200 else b''))
                self.assertEqual(run.call_args.args[0][1],'-I')
                self.assertEqual(run.call_args.kwargs['input'],self.payload())

    def test_pinned_immutable_files(self):
        with TemporaryDirectory() as folder:
            path=Path(folder)/'example'
            data=b'hello'
            path.write_bytes(data)
            for digest in [hashlib.sha1(b'blob 5\0hello').hexdigest(),hashlib.sha256(data).hexdigest()]:
                self.assertTrue(fetch_fabric.valid(path,(5,digest)))
                self.assertFalse(fetch_fabric.valid(path,(4,digest)))
                self.assertFalse(fetch_fabric.valid(path,(5,'0'*len(digest))))
        for rev,files in fetch_fabric.MODELS.values():
            self.assertRegex(rev,'^[a-f0-9]{40}$')
            for name,(size,digest) in files.items():
                self.assertIn(Path(name).suffix,('.safetensors','.json','.txt'))
                self.assertEqual(len(digest),64 if size>4000000 else 40)

    def test_optional_installer_keeps_default_fit_task_and_skips_unrelated_downloads(self):
        import fit_install
        from unittest.mock import call
        with patch.object(fit_install, 'python', Path(__file__)), patch.object(fit_install,'fetch') as fetch, \
             patch('subprocess.run'), patch.object(fetch_fabric,'install') as install, \
             patch.object(fit_install.sys,'version_info',(3,12)), patch.object(fit_install.sys,'platform','win32'):
            fit_install.install(fabric_only=True)
            fetch.assert_called_once_with(fit_install.TORCH,5)
            self.assertEqual(install.call_args_list,[call('texture'),call('print')])
            fetch.reset_mock()
            install.reset_mock()
            fit_install.install()
            install.assert_not_called()
            self.assertEqual({c.args[0] for c in fetch.call_args_list},set(fit_install.CONFIG)|{
                fit_install.TORCH,fit_install.ADAPTER,fit_install.UNET,fit_install.VAE})

    def test_only_local_editor(self):
        class Handler:
            path='/fabric'
            headers={'Host':'127.0.0.1:7834','Origin':'null'}
        request=Handler()
        self.assertTrue(service.Local.valid(request))
        request.headers['Origin']='https://example.test'
        with patch.dict('os.environ',WEAVEME_TRUSTED_SITE=request.headers['Origin']):
            self.assertFalse(service.Local.valid(request))
        request.headers.update(Origin='null',Host='example.test')
        self.assertFalse(service.Local.valid(request))
