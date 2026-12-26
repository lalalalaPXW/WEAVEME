import http.client, unittest, threading, json
from unittest.mock import patch
from demo import Site

class DemoTest(unittest.TestCase):
    def setUp(self):
        self.site=Site(0,'https://demo.example')
        threading.Thread(target=self.site.serve_forever,kwargs={'poll_interval':.03},daemon=True).start()
        self.addCleanup(self.site.server_close)
        self.addCleanup(self.site.shutdown)
    def send(self,path='/ai/advice',payload=b'{}',**headers):
        c=http.client.HTTPConnection(*self.site.server_address,timeout=4)
        try:
            h={'Content-Type':'application/json','Origin':self.site.origin,'X-Weaveme-Consent':'user_consent_upload=true'}
            c.request('POST',path,payload,{**h,**headers})
            res=c.getresponse()
            self.assertEqual(res.getheader('Cache-Control'),'no-store')
            return res.status,res.read()
        finally:c.close()
    def test_public_routes(self):
        self.assertEqual(self.send('/api/register')[0],404)
        self.assertEqual(self.send('/ai/try-on')[0],503)
        self.assertEqual(self.send(Origin='https://other.example')[0],403)
        self.assertEqual(self.send(**{'X-Weaveme-Consent':''})[0],403)
        self.assertEqual(self.send(payload=b'x'*32769)[0],413)
        self.assertEqual(self.send()[0],403)
    def test_model_only(self):
        with patch('demo.infer',return_value=(200,b'{"text":"ok"}')) as worker:
            data=json.dumps({'question':'test'}).encode()
            self.assertEqual(self.send(payload=data),(200,b'{"text":"ok"}'))
            worker.assert_called_once_with('advice',data,False)
            with self.site.worker:self.assertEqual(self.send()[0],409)
            for _ in range(22):self.send()
            self.assertEqual(self.send()[0],429)
