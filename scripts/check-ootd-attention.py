"""Run with reconstruction/fit-env/Scripts/python.exe. No model download needed."""
from pathlib import Path
from unittest.mock import patch
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reconstruction'))
import torch
from diffusers.models.attention import BasicTransformerBlock
import ootd_worker

def test_pair(normalized=False):
    # Tiny dimension, real diffusers attention. Compare the output for the
    # person tokens with the explicit two-sequence computation in the paper.
    torch.manual_seed(42)
    with torch.inference_mode():
        layer=BasicTransformerBlock(dim=32,num_attention_heads=4,attention_head_dim=8,
                                    cross_attention_dim=16).eval()
        query=torch.randn(2,48,32)
        reference=torch.randn_like(query)
        prompt=torch.randn(2,2,16)
        def complete(state):
            both=torch.cat((state,reference),dim=1)
            tokens=torch.cat((layer.norm1(state),reference),dim=1) if normalized else layer.norm1(both)
            hidden=state+layer.attn1(tokens)[:,:state.shape[1]]
            hidden=hidden+layer.attn2(layer.norm2(hidden),encoder_hidden_states=prompt)
            return hidden+layer.ff(layer.norm3(hidden))
        expected=[complete(q) for q in [query,query+1]]
        with patch.object(ootd_worker,'transformer_map',return_value={'stage':layer}):
            bank={'stage':reference.clone()}
            ootd_worker.attach_outfit(None,bank,normalized=normalized)
            assert not bank
        for i,source in enumerate([query,query+1]):
            actual=layer(source,encoder_hidden_states=prompt)
            torch.testing.assert_close(actual,expected[i],atol=1e-6,rtol=1e-5)
            print('Max attention deviation',float((expected[i]-actual).abs().max()))
        try:
            layer(query[:,:20],encoder_hidden_states=prompt)
        except ValueError:
            print('Dimension mismatch rejected')
        else:
            raise AssertionError('Invalid reference shape')

def test_sleeves():
    from PIL import Image,ImageDraw
    from types import SimpleNamespace
    layer=Image.new('RGBA',(300,300))
    draw=ImageDraw.Draw(layer)
    draw.rectangle((50,30,249,90),fill='red')
    draw.rectangle((105,30,195,249),fill='red')
    draw.rectangle((112,50,162,123),fill='navy')
    mask=Image.new('L',layer.size)
    area=ImageDraw.Draw(mask)
    area.rectangle((50,30,249,135),fill=255)
    area.rectangle((105,30,195,249),fill=255)
    batch=SimpleNamespace(projected=layer,selection=mask)
    result=ootd_worker.sleeve_seed(batch)
    for x in (64,235):
        assert result.getpixel((x,112))==(255,0,0,255)
        assert result.getpixel((x,155))[-1]==0
    assert result.crop((111,50,162,123)).tobytes()==layer.crop((111,50,162,123)).tobytes()
    area.rectangle((50,91,87,135),fill=0)
    assert ootd_worker.sleeve_seed(batch) is layer
    print('Symmetric cuff extension, protected center and one-sided exclusion passed')


def test_spill():
    from PIL import Image,ImageDraw
    from types import SimpleNamespace
    layer=Image.new('RGBA',(128,128),'#9a2036')
    batch=SimpleNamespace(projected=layer)
    bg=Image.new('RGB',layer.size,'#abbacb')
    near=Image.new('L',layer.size,128)
    dev=Image.new('L',layer.size)
    ImageDraw.Draw(dev).rectangle((0,0,32,127),fill=50)
    img=Image.new('RGB',layer.size,'#333333')
    ImageDraw.Draw(img).rectangle((100,0,127,127),fill='#9a2036')
    result=ootd_worker.remove_edge_spill(batch,img.copy(),bg,near,dev)
    assert result.getpixel((12,50))==img.getpixel((12,50))
    assert result.getpixel((64,50))==bg.getpixel((64,50))
    assert result.getpixel((120,50))==img.getpixel((120,50))
    batch.projected=Image.new('RGBA',layer.size,'gray')
    assert ootd_worker.remove_edge_spill(batch,img.copy(),bg,near,dev).tobytes()==img.tobytes()
    print('Spill cleanup, pattern and neutral-color exclusions passed')


if __name__=='__main__':
    test_sleeves()
    test_spill()
    test_pair()
    test_pair(normalized=True)
