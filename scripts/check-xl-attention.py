"""Offline smoke test of streamed attention and per-step garment features.
Run with reconstruction/fit-env/Scripts/python.exe -I scripts/check-xl-attention.py.
"""
from pathlib import Path
import sys, os
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reconstruction'))
os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1')
import torch
from diffusers.models.attention import BasicTransformerBlock
from xl_runtime import stage_attention, require_cuda
from idm_attention import connect, GarmentCross


def main():
    require_cuda()
    torch.manual_seed(37)
    def block():
        return BasicTransformerBlock(dim=64,num_attention_heads=4,attention_head_dim=16).eval().half()
    with torch.inference_mode():
        from diffusers.models.attention_processor import Attention
        cross=Attention(64,cross_attention_dim=2048,heads=4,dim_head=16)
        processor=GarmentCross(64)
        cross.set_processor(processor)
        cross=cross.eval().half().cuda()
        lengths=[]
        def record(_module,args):lengths.append(args[0].size(1))
        cross.to_k.register_forward_pre_hook(record)
        processor.to_k_ip.register_forward_pre_hook(record)
        cond=torch.randn(2,93,2048,device='cuda',dtype=torch.float16)
        hidden=torch.randn(2,160,64,device='cuda',dtype=torch.float16)
        baseline=cross(hidden,encoder_hidden_states=cond)
        assert lengths==[77,16]
        cond[:,77:]=0
        assert not torch.equal(baseline,cross(hidden,encoder_hidden_states=cond))
        a,b=block(),block()
        item=torch.randn(1,128,64,device='cuda',dtype=torch.float16)
        person=torch.randn(2,128,64,device='cuda',dtype=torch.float16)
        ref=a.to('cuda')(item)
        a.cpu()
        bank=connect(a,b)
        assert stage_attention(a,b,budget=1)==2
        for i in (0,1,0):
            out=a(item+i)
            if not i:torch.testing.assert_close(ref,out,rtol=0,atol=0)
            assert len(bank)==1
            result=b(person)
            assert not bank
            assert torch.isfinite(result).all()
            assert all(p.device.type=='cpu' for m in (a,b) for p in m.parameters())
            if i:
                torch.testing.assert_close(result[0],last[0],rtol=0,atol=0)
                assert not torch.equal(result[1],last[1])
            last=result
        print('CUDA attention parity, per-step garment features and CPU restoration verified')


if __name__=='__main__': main()
