"""IDM-VTON spatial and image conditioning for the stock diffusers XL blocks.

The reference implementation is https://github.com/yisol/IDM-VTON
(CC BY-NC-SA 4.0). Each denoising step uses fresh garment features.
"""
import torch
from torch import nn
from torch.nn import functional as F
from diffusers.models.attention import BasicTransformerBlock


def attend(query,key,value,heads):
    def split(t):
        return t.reshape(t.shape[0],t.shape[1],heads,-1).transpose(1,2)
    result=F.scaled_dot_product_attention(split(query),split(key),split(value))
    return result.transpose(1,2).reshape(query.shape)


class ImageQueries(nn.Module):
    def __init__(self,width):
        super().__init__()
        self.norm1=nn.LayerNorm(width)
        self.norm2=nn.LayerNorm(width)
        self.to_q=nn.Linear(width,width,bias=False)
        self.to_kv=nn.Linear(width,2*width,bias=False)
        self.to_out=nn.Linear(width,width,bias=False)

    def forward(self,visual,state):
        normalized=self.norm2(state)
        keys,values=self.to_kv(torch.cat((self.norm1(visual),normalized),1)).chunk(2,-1)
        return self.to_out(attend(self.to_q(normalized),keys,values,20))


class ImageTokens(nn.Module):
    def __init__(self):
        super().__init__()
        width=1280
        self.latents=nn.Parameter(torch.empty(1,16,width))
        self.proj_in=nn.Linear(width,width)
        self.proj_out=nn.Linear(width,2048)
        self.norm_out=nn.LayerNorm(2048)
        def block():
            return nn.ModuleList([ImageQueries(width),nn.Sequential(
                nn.LayerNorm(width),nn.Linear(width,width*4,bias=False),
                nn.GELU(),nn.Linear(width*4,width,bias=False))])
        self.layers=nn.ModuleList(block() for _ in range(4))

    def forward(self,embeddings):
        visual=self.proj_in(embeddings)
        tokens=self.latents.expand(len(visual),-1,-1)
        for mix,mlp in self.layers:
            tokens=tokens+mix(visual,tokens)
            tokens=tokens+mlp(tokens)
        return self.norm_out(self.proj_out(tokens))


class GarmentCross(nn.Module):
    """IDM IPAttnProcessor2_0 splits 77 caption and 16 learned image tokens."""
    def __init__(self,channels):
        super().__init__()
        self.to_k_ip=nn.Linear(2048,channels,bias=False)
        self.to_v_ip=nn.Linear(2048,channels,bias=False)

    def forward(self,attn,hidden_states,encoder_hidden_states=None,attention_mask=None,**kwargs):
        if attention_mask is not None or encoder_hidden_states is None:
            raise ValueError('Unexpected IDM cross attention layout')
        query=attn.to_q(hidden_states)
        if encoder_hidden_states.shape[1]!=93:
            raise ValueError('Expected CLIP text and 16 image tokens')
        text_features,photo_features=encoder_hidden_states.split((77,16),dim=1)
        text=attend(query,attn.to_k(text_features),attn.to_v(text_features),attn.heads)
        photo=attend(query,self.to_k_ip(photo_features),self.to_v_ip(photo_features),attn.heads)
        return attn.to_out[1](attn.to_out[0](text+photo))


def network(root,garment):
    from diffusers import UNet2DConditionModel
    from diffusers.models.embeddings import TimestepEmbedding
    from xl_runtime import config
    cfg=config(root/('unet_encoder' if garment else 'unet'))
    with torch.device('meta'):
        cfg.update(encoder_hid_dim=None,encoder_hid_dim_type=None)
        model=UNet2DConditionModel.from_config(cfg)
        if garment:
            # Serialized with the garment model, unused by its forward pass.
            model.add_embedding=TimestepEmbedding(2816,1280)
        else:
            model.encoder_hid_proj=ImageTokens()
            for block in model.modules():
                if isinstance(block,BasicTransformerBlock):
                    cross=block.attn2
                    cross.set_processor(GarmentCross(cross.to_k.out_features))
    return model


def connect(garment,wearer):
    """Keep self-attention queries local to the wearer. Appending only K/V
    yields the same retained tokens with fewer temporary activations.
    """
    def groups(net):
        return {k:m for k,m in net.named_modules() if isinstance(m,BasicTransformerBlock)}
    source,target=groups(garment),groups(wearer)
    if not source or source.keys()!=target.keys():
        raise ValueError('Mismatched garment and person networks')
    bank={}
    def capture(name):
        def record(_module,args):
            if name in bank:raise ValueError('Unexpected feature reuse')
            bank[name]=args[0]
        return record
    def combine(name):
        def extend(_module,args,kwargs):
            item=bank.pop(name)
            query=args[0]
            if query.size(0)!=2 or item.shape!=query[:1].shape or kwargs.get('encoder_hidden_states') is not None:
                raise ValueError('Unexpected guidance branch layout')
            ref=torch.cat((torch.zeros_like(item),item))
            kwargs['encoder_hidden_states']=torch.cat((query,ref),dim=1)
            return args,kwargs
        return extend
    for name,block in source.items():
        block.attn1.register_forward_pre_hook(capture(name))
        target[name].attn1.register_forward_pre_hook(combine(name),with_kwargs=True)
    return bank

