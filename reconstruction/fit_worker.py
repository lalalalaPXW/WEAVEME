"""Isolated, offline CatVTON inference. Reads a single validated request via stdin.

Adapted from Zheng et al., CatVTON, https://huggingface.co/spaces/zhengchong/CatVTON
(model/pipeline.py and model/utils.py). CC BY-NC-SA 4.0, research use.
Changes: browser mask, low-memory sequential guidance, local-only loading,
letterbox and original-resolution compositing. No input files or prompt logs.
"""
import os, sys, json, io, base64
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',DIFFUSERS_VERBOSITY='error')
ROOT=Path(__file__).resolve().parent/'fit-models'

def decode(value):
    from PIL import Image
    data=base64.b64decode(value.split(',',1)[1],validate=True)
    with Image.open(io.BytesIO(data),formats=['PNG']) as im:
        if min(im.size)<32 or max(im.size)>1600:raise ValueError('Image dimensions')
        im.load()
        return im.convert('RGBA')

def projection_base(frame, reduced, matte, aligned, x, y):
    """Preserve projected fabric details and initialize exposed regions from neighboring pixels."""
    import numpy as np
    from PIL import Image,ImageFilter,ImageOps
    preview=frame.copy()
    patch=aligned.resize(reduced.size,Image.Resampling.LANCZOS)
    # Avoid seeding the new garment with the old shoulder or hem.
    # Normalize a blurred premultiplied projection by its coverage.
    coverage=patch.getchannel('A')
    radius=max(4,round(reduced.width*.027))
    opacity=np.array(coverage.filter(ImageFilter.GaussianBlur(radius)),dtype=np.float32)
    rgb=Image.new('RGB',patch.size)
    rgb.paste(patch,(0,0),coverage)
    color=np.array(rgb.filter(ImageFilter.GaussianBlur(radius)),dtype=np.float32)
    spread=Image.fromarray((color*255/np.maximum(1,opacity[:,:,None])).clip(0,255).astype('uint8'))
    selection=matte.crop((x,y,x+reduced.width,y+reduced.height))
    fill=Image.fromarray((np.clip((opacity-8)/80,0,1)*np.array(selection)).astype('uint8'))
    # Extensions of the old garment (e.g. a tie) should not seed a
    # second accessory. Initialize those pixels with nearby context.
    outside=ImageOps.invert(selection)
    bg=Image.new('RGB',reduced.size)
    bg.paste(reduced,(0,0),outside)
    blur=ImageFilter.GaussianBlur(radius*2)
    weights=np.asarray(outside.filter(blur),dtype=np.float32)
    context=np.asarray(bg.filter(blur),dtype=np.float32)*255/np.maximum(1,weights[:,:,None])
    margin=np.clip((weights-3)/15,0,1)*np.clip((36-opacity)/30,0,1)*np.asarray(selection)
    preview.paste(Image.fromarray(context.clip(0,255).astype('uint8')),(x,y),Image.fromarray(margin.astype('uint8')))
    preview.paste(spread,(x,y),fill)
    preview.paste(patch,(x,y),coverage)
    return preview


def infer(payload):
    if payload.get('user_consent_upload') is not True:raise PermissionError()
    from PIL import Image,ImageFilter,ImageOps
    import torch
    import numpy as np
    from diffusers import AutoencoderKL, DDIMScheduler, UNet2DConditionModel
    from safetensors.torch import load_file
    if not torch.cuda.is_available():raise RuntimeError('CUDA not available')
    person=decode(payload['person']).convert('RGB')
    cloth=decode(payload['cloth'])
    mask=decode(payload['mask']).convert('L')
    # A projected garment can contain stretched sleeves and shoulders.
    # Only anchor the diffusion to it when explicitly preserving details.
    aligned=decode(payload['aligned']) if 'aligned' in payload and payload.get('style')=='detail' else None
    if aligned is not None and aligned.size!=person.size:raise ValueError('Projection size')
    if person.size!=mask.size or not mask.getbbox() or not cloth.getbbox():raise ValueError('Masks')
    device='cuda'
    dtype=torch.float16
    rng=torch.Generator(device=device).manual_seed(42)
    target=(768,1024) if torch.cuda.mem_get_info()[0]>2950*1024**2 else (576,768)
    # Preserve the entire photo; square crops would otherwise cut off arms and feet.
    reduced=ImageOps.contain(person,target,Image.Resampling.LANCZOS)
    x,y=[(a-b)//2 for a,b in zip(target,reduced.size)]
    frame=Image.new('RGB',target,(127,127,127))
    frame.paste(reduced,(x,y))
    matte=Image.new('L',target)
    matte.paste(mask.resize(reduced.size,Image.Resampling.NEAREST),(x,y))
    cloth=ImageOps.contain(cloth.crop(cloth.getbbox()),target,Image.Resampling.LANCZOS)
    ref=Image.new('RGB',target,'white')
    ref.paste(cloth,tuple((a-b)//2 for a,b in zip(target,cloth.size)),cloth)
    def tensor(image):
        a=torch.from_numpy(np.array(image)).to(device=device,dtype=dtype)/255
        return a[None,None] if a.ndim==2 else (a.permute(2,0,1)[None]*2-1)
    def load(cls,name):
        return cls.from_pretrained(str(ROOT/name),variant='fp16',torch_dtype=dtype,
            local_files_only=True,use_safetensors=True,low_cpu_mem_usage=False).eval()
    class SkipText(torch.nn.Module):
        def forward(self,attn,hidden_states,encoder_hidden_states=None,attention_mask=None,**kw):
            return hidden_states
    with torch.inference_mode():
        vae=load(AutoencoderKL,'vae').to(device)
        vae.tile_sample_min_size=512
        vae.tile_latent_min_size=64
        if torch.cuda.mem_get_info()[0]<2800*1024**2:vae.enable_tiling()
        area=(tensor(matte)>.5).to(dtype)
        def encode(img):
            return vae.encode(img).latent_dist.sample(generator=rng)*vae.config.scaling_factor
        src=encode(tensor(frame)*(1-area))
        outfit=encode(tensor(ref))
        # Start the denoising trajectory near the fitted design. Its UV texture
        # anchors hue and motif placement, especially for saturated garments.
        if aligned is not None:
            preview=projection_base(frame,reduced,matte,aligned,x,y)
            initial=encode(tensor(preview))
        vae.to('cpu')
        torch.cuda.empty_cache()
        net=load(UNet2DConditionModel,'unet')
        net.set_attn_processor({k:(v if k.endswith('attn1.processor') else SkipText())
                                for k,v in net.attn_processors.items()})
        blocks=torch.nn.ModuleList(m for name,m in net.named_modules() if name.endswith('.attn1'))
        weights=load_file(str(ROOT/'mix-48k-1024/attention/model.safetensors'))
        # Upstream indexes every child of attn1. Module counts vary by
        # diffusers version, so map each saved attention root by ordinal.
        roots=sorted({int(k.split('.')[0]) for k in weights})
        if len(roots)!=len(blocks):raise ValueError('Unexpected CatVTON attention count')
        remap={str(v):str(i) for i,v in enumerate(roots)}
        blocks.load_state_dict({remap[k.split('.')[0]]+'.'+k.split('.',1)[1]:v
                                for k,v in weights.items()},strict=True)
        del weights,blocks
        net.to(device)
        schedule=DDIMScheduler.from_pretrained(str(ROOT/'scheduler'),local_files_only=True)
        schedule.set_timesteps(50 if aligned is not None else 24,device=device)
        selected=torch.nn.functional.interpolate(area,size=src.shape[-2:],mode='nearest')
        edit=torch.cat((selected,torch.zeros_like(selected)),dim=2)
        conditions=[torch.cat((src,c),dim=2) for c in (torch.zeros_like(outfit),outfit)]
        z=torch.randn(conditions[0].shape,dtype=dtype,device=device,generator=rng)*schedule.init_noise_sigma
        steps=schedule.timesteps
        if aligned is not None:
            steps=steps[28:]
            anchor=torch.cat((initial,outfit),dim=2)
            z=schedule.add_noise(anchor,z,steps[:1])
        for t in steps:
            noisy=schedule.scale_model_input(z,t)
            def predict(condition):
                return net(torch.cat((noisy,edit,condition),dim=1),t,encoder_hidden_states=None).sample
            baseline=predict(conditions[0])
            estimate=baseline+2.5*(predict(conditions[1])-baseline)
            z=schedule.step(estimate,t,z,eta=1.0,generator=rng).prev_sample
        del net
        torch.cuda.empty_cache()
        vae.to(device)
        result=vae.decode(z[:,:,:src.shape[2]]/vae.config.scaling_factor).sample
        pixels=(result[0].permute(1,2,0).float().cpu().numpy()*127.5+127.5).clip(0,255).astype('uint8')
    output=Image.fromarray(pixels).crop((x,y,x+reduced.width,y+reduced.height)).resize(person.size,Image.Resampling.LANCZOS)
    blend=mask.filter(ImageFilter.GaussianBlur(max(1,person.width*.003)))
    blend=Image.composite(blend,Image.new('L',mask.size),mask)
    buf=io.BytesIO()
    Image.composite(output,person,blend).save(buf,format='PNG')
    return buf.getvalue()

if __name__=='__main__':
    import contextlib
    with contextlib.redirect_stdout(sys.stderr):
        image=infer(json.load(sys.stdin.buffer))
    sys.stdout.buffer.write(image)
