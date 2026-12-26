import unittest, json, base64, io, subprocess
from unittest.mock import patch
from service import try_on
from PIL import Image

def request():
    buf=io.BytesIO()
    Image.new('RGB',(64,64),'white').save(buf,'PNG')
    url='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
    return dict(person=url,mask=url,cloth=url,user_consent_upload=True)

class TryOn(unittest.TestCase):
    def test_consent(self):
        for value in [False,None,'true',1,{},[]]:
            self.assertEqual(try_on(json.dumps(dict(request(),user_consent_upload=value)))[0],403)
    def test_reject_unknown(self):
        self.assertEqual(try_on(b'not JSON')[0],400)
        self.assertEqual(try_on(json.dumps(dict(request(),extra='x')))[0],400)
        self.assertEqual(try_on(json.dumps(dict(request(),person='https://invalid.test')))[0],400)
    def test_styles(self):
        with patch('service.fit_ready',return_value=False):
            for style in ('detail','natural'):
                self.assertEqual(try_on(json.dumps(dict(request(),style=style)))[0],503)
            for style in (42,[],{},'unknown'):
                self.assertEqual(try_on(json.dumps(dict(request(),style=style)))[0],400)
    def test_offline(self):
        with patch('service.fit_ready',return_value=False):
            self.assertEqual(try_on(json.dumps(request()))[0],503)
    def test_failure(self):
        with patch('service.fit_ready',return_value=True),patch('service.subprocess.run') as run:
            run.side_effect=subprocess.TimeoutExpired('worker',1)
            self.assertEqual(try_on(json.dumps(request()))[0],504)
            run.side_effect=None
            run.return_value=subprocess.CompletedProcess([],0,stdout=b'not a png')
            self.assertEqual(try_on(json.dumps(request()))[0],422)

if __name__=='__main__':unittest.main()
