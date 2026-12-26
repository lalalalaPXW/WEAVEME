import json, unittest
from unittest.mock import patch
from types import SimpleNamespace
from assistant_api import assistant
from service import Local, allowed_origin

class AssistantTest(unittest.TestCase):
    def setUp(self):
        self.data={'question':'搭配','project':'衣身','reference':'','history':'','user_consent_upload':True}
    def ask(self):return assistant('/advice',json.dumps(self.data).encode())[0]
    def test_consent(self):
        self.data['user_consent_upload']=1
        self.assertEqual(self.ask(),403)
    def test_no_photos(self):
        self.data['image']='data:image/png;base64,'
        self.assertEqual(self.ask(),400)
    def test_paper_request_is_text_only(self):
        self.data['tool']='paper'
        out=SimpleNamespace(returncode=0,stdout=b'{"text":"proposal"}')
        with patch('assistant_api.subprocess.run',return_value=out),patch('assistant_api.Path.is_file',return_value=True):
            self.assertEqual(self.ask(),200)
            self.data['operations']=[]
            self.assertEqual(self.ask(),400)
            self.data.pop('operations')
            self.data['tool']='other'
            self.assertEqual(self.ask(),400)
    def test_limits(self):
        self.data['question']='a'*801
        self.assertEqual(self.ask(),400)
        for size in [1,3200,6401,960002]:
            self.assertEqual(assistant('/voice',bytes(size))[0],400)
    def test_text_only(self):
        with patch('assistant_api.subprocess.run',return_value=SimpleNamespace(returncode=0,stdout=b'{"text":"a","command":"ignored"}')):
            status,body=assistant('/voice',bytes(6400))
            self.assertEqual(status,200)
            self.assertEqual(json.loads(body),{'text':'a'})
    def test_reject_unrecognized_origin(self):
        req=SimpleNamespace(path='/voice',headers={'Host':'127.0.0.1:7834','Origin':'https://unrelated.example'})
        self.assertFalse(Local.valid(req))
        for origin in ['null','http://127.0.0.1:7835']:
            req.headers['Origin']=origin
            self.assertTrue(Local.valid(req))
    def test_empty_transcript(self):
        with patch('assistant_api.subprocess.run',return_value=SimpleNamespace(returncode=0,stdout=b'{"text":""}')):
            self.assertEqual(assistant('/voice',bytes(6400))[0],422)
    def test_explicit_site(self):
        with patch.dict('os.environ',{'WEAVEME_TRUSTED_SITE':'https://studio.example'}):
            self.assertTrue(allowed_origin('https://studio.example'))
            self.assertFalse(allowed_origin('https://studio.example.invalid'))
            self.assertFalse(allowed_origin('http://studio.example'))
        with patch.dict('os.environ',{'WEAVEME_TRUSTED_SITE':'https://*'}):
            self.assertFalse(allowed_origin('https://*'))
