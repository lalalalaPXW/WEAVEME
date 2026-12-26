import json, io, base64, unittest
from unittest.mock import patch
from service import extract_pbr, ROOT
import sys
sys.path.insert(0, str(ROOT / "lib"))
from PIL import Image
import numpy as np


def tiles(n=128):
    # Synthetic matte calibration chart with opposite signed x/y slopes.
    y,x=np.mgrid[0:n,0:n]*np.pi*2/n
    nx,ny=.30*np.sin(x*8),.26*np.cos(y*6)
    nz=1/np.sqrt(1+nx**2+ny**2)
    result=[]
    for offset in (-nx,nx,-ny,ny):
        linear=np.stack([.10*nz,.19*nz,.26*nz],axis=-1)*(1+offset[...,None])
        rgb=(255*(1.055*linear**(1/2.4)-.055)).round().astype(np.uint8)
        buf=io.BytesIO()
        Image.fromarray(rgb).save(buf,'PNG')
        result.append('data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode())
    return result,nx,ny


class Swatch(unittest.TestCase):
    def test_authorization_and_inputs(self):
        data={'tiles':tiles()[0], 'strength':.4,'user_consent_upload':True}
        with patch('service.subprocess.run') as run:
            for value in (1,None,[],False,'true'):
                self.assertEqual(extract_pbr(json.dumps(dict(data,user_consent_upload=value)))[0],403)
            for fields in ({'strength':1.3},{'tiles':[]},{'tiles':['bad']},{'source':'test'}):
                self.assertEqual(extract_pbr(json.dumps({**data,**fields}))[0],400)
            run.assert_not_called()

    def test_four_light_directions_and_single_frame(self):
        raw,nx,ny=tiles()
        for inputs in [raw,raw[:1]]:
            status,body=extract_pbr(json.dumps(dict(tiles=inputs,strength=.5,user_consent_upload=True)).encode())
            self.assertEqual(status,200)
            result=json.loads(body)
            print('PBR',len(inputs),'frames',result['device'])
            maps={k:np.array(Image.open(io.BytesIO(base64.b64decode(v.split(',')[1])))) for k,v in result['maps'].items()}
            self.assertEqual(set(maps),{'normal','roughness','height','baseColor'})
            for item in maps.values(): self.assertEqual(item.shape[:2],(128,128))
            if len(inputs)==4:
                normal=maps['normal'].astype(float)/127.5-1
                self.assertLess(abs(normal[:,:,0]/normal[:,:,2]-nx).mean(),.02)
                self.assertLess(abs(normal[:,:,1]/normal[:,:,2]-ny).mean(),.02)
                self.assertLess(maps['baseColor'].std(axis=(0,1)).max(),2)
                self.assertGreater(maps['height'].std(),12)

if __name__=='__main__':unittest.main()

