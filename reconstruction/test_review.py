"""Round-trips of local adapter output formats. No external model is launched."""
import importlib.util
from pathlib import Path
from PIL import Image, ImageDraw
import json
import struct
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('local_models',Path(__file__).resolve().parents[1]/'vendor/bridges/local_models.py')
bridge=importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


def mesh(links=False):
    doc={'asset':{'version':'2.0'},'meshes':[{'primitives':[]}],'buffers':[{'byteLength':4}]}
    if links:doc['images']=[{'uri':'file:///untrusted.png'}]
    blob=json.dumps(doc).encode('utf8')
    blob+=b' '*(-len(blob)%4)
    return struct.pack('<4sIII4s',b'glTF',2,len(blob)+32,len(blob),b'JSON')+blob+struct.pack('<I4sI',4,b'BIN\x00',0)


class Review(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.p=Path(tmp.name)
        for name in ('ootd','fitdit','idm-vton','kolors','trellis2','flux'):
            (self.p/('result-'+name)).mkdir()
        (self.p/'category.json').write_text('{"kind":"upper"}')
        Image.new('RGB',(128,128),'navy').save(self.p/'person.png')
        mask=Image.new('L',(128,128))
        ImageDraw.Draw(mask).rectangle((22,31,105,92),fill=255)
        mask.save(self.p/'mask.png')

    def test_local_outputs(self):
        for name,size in [('ootd',(128,128)),('fitdit',(768,1024)),('idm-vton',(768,1024)),('kolors',(512,640))]:
            Image.new('RGB',size,'red').save(self.p/('result-'+name)/'result.png')
        (self.p/'result-trellis2/object.glb').write_bytes(mesh())
        (self.p/'prepared').mkdir()
        Image.new('RGB',(128,128),'navy').save(self.p/'prepared/flux.png')
        (self.p/'prepared/flux-mask.png').write_bytes((self.p/'mask.png').read_bytes())
        Image.new('RGB',(128,128),'red').save(self.p/'result-flux/result.png')
        results=bridge.collect_all(self.p)
        self.assertEqual(len(results),6)
        for name in ('ootd','fitdit','idm-vton','flux'):
            with Image.open(self.p/'reviewed'/results[name]) as image:
                self.assertEqual(image.size,(128,128))
                self.assertEqual(image.getpixel((0,0)),(0,0,128))
                self.assertEqual(image.getpixel((64,64)),(255,0,0))
        self.assertEqual((self.p/'reviewed/trellis2.glb').read_bytes(),mesh())
        with self.assertRaises(FileExistsError):bridge.collect_all(self.p)

    def test_invalid_outputs_do_not_replace_other_results(self):
        (self.p/'result-trellis2/object.glb').write_bytes(mesh(True))
        Image.new('RGB',(60,60)).save(self.p/'result-fitdit/result.png')
        with self.assertRaises(ValueError):bridge.collect_all(self.p)
        self.assertFalse((self.p/'reviewed').exists())
        Image.new('RGB',(512,512)).save(self.p/'result-kolors/result.png')
        results=bridge.collect_all(self.p)
        self.assertEqual(results['kolors'],'kolors.png')
        self.assertTrue(results['trellis2'].startswith('rejected'))
        self.assertTrue(results['fitdit'].startswith('rejected'))
        self.assertFalse((self.p/'reviewed/trellis2.glb').exists())

