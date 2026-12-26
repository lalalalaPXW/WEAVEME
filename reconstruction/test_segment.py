import unittest, base64, json, io
from PIL import Image, ImageDraw
from unittest.mock import patch
from service import segment, ROOT, fit_python, models_ready

class TestSegment(unittest.TestCase):
    def setUp(self):
        im=Image.new('RGB',(960,960),'white')
        g=ImageDraw.Draw(im)
        g.ellipse((85,225,545,685),fill='#863515')
        g.rectangle((650,300,890,695),fill='#15157c')
        buf=io.BytesIO()
        im.save(buf,'PNG')
        self.data=dict(image='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode(),points=[[345,400,1],[745,500,0]],user_consent_upload=True)
    def test_optional_weights(self):
        with patch('service.ROOT',ROOT/'no-models'):
            self.assertFalse(models_ready())
            self.assertEqual(segment(json.dumps(self.data).encode())[0],503)
    def test_inputs(self):
        with patch('service.subprocess.run') as run:
            for points in [[],[[0,0,0]],[[True,2,1]],[[960,0,1]],[[1,1,1]]*25]:
                self.assertEqual(segment(json.dumps(dict(self.data,points=points)))[0],400)
            self.assertEqual(segment(json.dumps(dict(self.data,user_consent_upload=False)))[0],403)
            run.assert_not_called()
    @unittest.skipUnless(fit_python.is_file() and (ROOT/'sam-model/model.safetensors').exists(),'SAM model not installed')
    def test_real_weights(self):
        status,data=segment(json.dumps(self.data).encode())
        self.assertEqual(status,200)
        im=Image.open(io.BytesIO(data))
        self.assertEqual(im.size,(960,960))
        self.assertGreater(im.getpixel((345,400)),200)
        self.assertLess(im.getpixel((745,500)),30)
        self.assertLess(im.getpixel((25,20)),30)
        status,data=segment(json.dumps(dict(self.data,alternatives=True)).encode())
        self.assertEqual(status,200)
        packed=Image.open(io.BytesIO(data))
        self.assertEqual(packed.height,960)
        self.assertIn(packed.width,(960,1920,2880))
        self.assertGreater(packed.getpixel((345,400)),200)
        self.assertLess(packed.getpixel((745,500)),30)
