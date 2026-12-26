"""Offline interface tests with generated images and stubs. No server, weights or upstream installs."""
import importlib.util
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location('adapters', Path(__file__).resolve().parents[1]/'vendor/bridges/local_models.py')
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)

class Client:
    def __init__(self, url, verbose):
        assert url == 'http://127.0.0.1:7744' and not verbose

    def predict(self, editor, cloth, prompt, auto, crop, steps, seed, api_name):
        assert not auto and not crop and api_name == '/tryon'
        assert Path(cloth).name == 'cloth.png'
        assert Image.open(editor['background']).size == (768,1024)
        assert Image.open(editor['layers'][0]).getpixel((384,512)) == 255
        return editor['background'],None


class Generator:
    def __init__(self, weights, offload, with_fp16):
        assert offload and with_fp16

    def generate_mask(self, path, category, *args):
        assert category == 'Dresses'
        return {'layers':[np.zeros((90,160,4),dtype='uint8')]},Image.open(path)

    def process(self, person, cloth, info, pose, *args):
        assert pose.shape == (90,160,3)
        assert np.all(info['layers'][0][:,:,3] == 255)
        assert args[-1] == '768x1024'
        return [Image.open(person)]


with TemporaryDirectory() as temp, patch.dict(sys.modules, {
    'gradio_client':SimpleNamespace(Client=Client,handle_file=str),
    'gradio_sd3':SimpleNamespace(FitDiTGenerator=Generator)
}),patch.object(sys,'path',list(sys.path)):
    p=Path(temp)
    bridge.ROOT=p
    Image.new('RGB',(160,90),'green').save(p/'person.png')
    Image.new('L',(160,90),255).save(p/'mask.png')
    Image.new('RGB',(80,130),'blue').save(p/'cloth.png')
    bridge.prepare('magic',p,p/'magic')
    values=np.load(p/'magic/cloth.npy',allow_pickle=False)
    assert values.shape==(1,3,512,384) and values.dtype==np.float32
    assert tuple(values[0,:,1,1])==(-1,-1,1)
    Image.new('RGB',(180,163),'maroon').save(p/'reference.png')
    for name in ('fabric-print','fabric-texture'):
        bridge.prepare(name,p,p/name)
        assert Image.open(p/name/'patch.png').size==(256,256)
    obj=Image.new('RGBA',(120,65))
    for alpha in [255,204]:
        Image.new('RGBA',obj.size,(20,80,120,alpha)).save(p/'cutout.png')
        try:
            bridge.prepare('trellis2',p,p/'invalid')
            raise AssertionError('Invalid image accepted')
        except ValueError:
            assert not (p/'invalid').exists()
    obj.paste((255,0,0,220),(5,15,94,55))
    obj.save(p/'cutout.png')
    bridge.prepare('trellis2',p,p/'obj')
    cropped=Image.open(p/'obj/input.png')
    assert cropped.size==(88,88) and cropped.getpixel((42,42))==(220,0,0)
    assert cropped.getpixel((0,0))==(0,0,0)
    (p/'category.json').write_text('{"kind":"upper"}')
    (p/'prepared').mkdir()
    for filename in ('flux','flux-mask'):
        Image.new('L',(144,128),128).save(p/'prepared'/(filename+'.png'))
    result=bridge.prepare_all(p)
    assert len(result)==9 and result['flux']=='prepared' and result['idm-vton']=='prepared'
    assert all(v=='prepared' for k,v in result.items() if k!='kolors')
    try:
        bridge.prepare_all(p)
        raise AssertionError('Batch overwrite')
    except FileExistsError:
        pass
    print('Batch inputs',result)
    print('Local garment tensor, texture patches and transparent foreground passed.')
    for mode in ('idm','fitdit'):
        dst=p/mode
        dst.mkdir()
        if mode=='idm':
            bridge.idm(7744,'shirt',dst)
        else:
            bridge.fitdit(p,2,dst)
        result=Image.open(dst/'result.png')
        assert result.size==(160,90) and result.getpixel((80,45))==(0,128,0)
    print('Simulated IDM-VTON padding and FitDiT alpha/pose passed. No model was run.')
