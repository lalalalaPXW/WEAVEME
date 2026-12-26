"""Private noncommercial upper-body try-on, based on yisol/IDM-VTON.
CC BY-NC-SA 4.0. Adaptations include the editor's protected mask and upper
body crop, a box-conditioned pose chart, and streamed attention on 6 GB GPUs.
"""
import contextlib
import gc
import json
import os
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
ROOT=HERE/'idm-models'
if __name__=='__main__':
    sys.path.insert(0,str(HERE))
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',
                      HF_HUB_DISABLE_TELEMETRY='1',DIFFUSERS_VERBOSITY='error')
from xl_runtime import (require_cuda, mapped_model, stage_attention, vae_for,
                        rgb_tensor, latent, decoded, time_condition, png)
from ootd_worker import prepare, sleeve_seed, clean_background

SIZE=(576,768)


def validate_box(box,size=(1600,1600)):
    if not isinstance(box,list) or len(box)!=4 or any(type(x) is not int for x in box):
        return False
    x,y,r,b=box
    return 0<=x<r<=size[0] and 0<=y<b<=size[1] and min(r-x,b-y)>24


def describe(cloth):
    """Use only the garment alpha and dominant hue, never an external captioner."""
    import numpy as np
    from PIL import Image
    if cloth.mode!='RGBA' or not cloth.getbbox():raise ValueError('Empty cutout')
    ref=cloth.crop(cloth.getbbox()).resize((128,128),Image.Resampling.LANCZOS)
    valid=np.asarray(ref.getchannel('A'))>150
    if valid.sum()<240:raise ValueError('Insufficient garment area')
    rgb=np.median(np.asarray(ref)[:,:,:3][valid],axis=0).astype('uint8')
    h,s,v=Image.new('RGB',(1,1),tuple(map(int,rgb))).convert('HSV').getpixel((0,0))
    if v<55:color='black'
    elif s<37:color='white' if v>195 else 'gray'
    elif h<12 or h>239:color='red'
    elif h<30:color='brown' if v<155 else 'orange'
    elif h<48:color='yellow'
    elif h<112:color='green'
    elif h<176:color='blue'
    elif h<208:color='purple'
    else:color='pink'
    outer=valid[:, :17].sum(1)+valid[:,-17:].sum(1)
    sleeve='long sleeve' if np.any(outer[84:]>6) else 'short sleeve'
    return f'{color} {sleeve} top'


def clip(model_class, folder):
    import torch
    return model_class.from_pretrained(str(ROOT/folder),variant='fp16',use_safetensors=True,
        dtype=torch.float16,local_files_only=True).requires_grad_(False).eval().to('cuda')


def encode(cloth,description):
    import torch
    from transformers import (CLIPImageProcessor, CLIPVisionModelWithProjection, CLIPTextModel,
                              CLIPTextModelWithProjection, CLIPTokenizer)
    lines=['low quality, blurry, distorted, malformed clothing',
           'model is wearing a '+description, 'a photo of a '+description]
    parts=[]
    for i,cls in enumerate([CLIPTextModel,CLIPTextModelWithProjection]):
        suffix='_2' if i else ''
        tok=CLIPTokenizer.from_pretrained(str(ROOT/('tokenizer'+suffix)),local_files_only=True)
        ids=tok(lines,padding='max_length',max_length=77,truncation=True,return_tensors='pt')
        model=clip(cls,'text_encoder'+suffix)
        out=model(ids.input_ids.to('cuda'),output_hidden_states=True)
        parts.append(out.hidden_states[-2].clone())
        if i:pooled=out.text_embeds[:2].clone()
        del out,model,tok
        torch.cuda.empty_cache()
    text=torch.cat(parts,-1)
    model=clip(CLIPVisionModelWithProjection,'image_encoder')
    pixels=CLIPImageProcessor()(images=cloth,return_tensors='pt').pixel_values.to('cuda',torch.float16)
    inputs=torch.cat((torch.zeros_like(pixels),pixels))
    features=model(inputs,output_hidden_states=True).hidden_states[-2]
    return text,pooled,features


def inputs(p):
    import torch
    import numpy as np
    from PIL import Image
    from dense_chart import guidance
    from fit_worker import decode,projection_base
    batch=prepare(p)
    if not validate_box(p['bodyBox'],batch.person.size):raise ValueError('Body bounds')
    pose=guidance(batch.person,p['bodyBox']).crop(batch.box).resize(SIZE,Image.Resampling.BILINEAR)
    batch.projected=sleeve_seed(batch)
    start=projection_base(batch.frame,batch.frame,batch.selection,batch.projected,0,0)
    start=Image.composite(start,batch.frame,batch.selection)
    text,pooled,features=encode(batch.ref,describe(decode(p['cloth'])))
    def tensor(image):
        return rgb_tensor(image.resize(SIZE,Image.Resampling.LANCZOS),torch.float16)
    mask=np.array(batch.selection.resize(SIZE,Image.Resampling.NEAREST))
    edit=torch.from_numpy(mask)[None,None].to('cuda',torch.float16)/255
    torch.cuda.empty_cache()
    vae=vae_for(ROOT)
    source=tensor(batch.frame)
    current=latent(vae,tensor(start))
    original=latent(vae,source)
    masked=latent(vae,source*(1-edit))
    cloth=latent(vae,tensor(batch.ref))
    body=latent(vae,tensor(pose))
    mask=torch.nn.functional.interpolate(edit,size=body.shape[2:],mode='nearest')
    return batch,text,pooled,features,current,original,masked,cloth,body,mask


def infer(p):
    import torch
    from diffusers import DDPMScheduler
    from PIL import Image
    from idm_attention import network,connect
    require_cuda()
    with torch.inference_mode():
        batch,text,pooled,features,current,original,masked,cloth,body,mask=inputs(p)
        gc.collect()
        torch.cuda.empty_cache()
        def load(garment):
            path=ROOT/('unet_encoder' if garment else 'unet')/'diffusion_pytorch_model.fp16.safetensors'
            return mapped_model(network(ROOT,garment),path)
        source=load(True)
        main=load(False)
        bank=connect(source,main)
        stage_attention(source,main)
        prompt=torch.cat((text[:2],main.encoder_hid_proj(features)),1)
        extra=time_condition(pooled,*SIZE)
        rng=torch.Generator(device='cuda').manual_seed(42)
        schedule=DDPMScheduler.from_pretrained(str(ROOT/'scheduler'),local_files_only=True)
        schedule.set_timesteps(26,device='cuda')
        steps=schedule.timesteps[8:]
        noise=torch.randn(current.shape,generator=rng,dtype=current.dtype,device='cuda')
        state=schedule.add_noise(current,noise,steps[:1])
        for i,step in enumerate(steps):
            source(cloth,step,encoder_hidden_states=text[2:3])
            scaled=schedule.scale_model_input(state,step)
            channels=torch.cat((scaled,mask,masked,body),1).repeat(2,1,1,1)
            plain,dressed=main(channels,step,encoder_hidden_states=prompt,added_cond_kwargs=extra).sample.chunk(2)
            if bank:raise ValueError('Unused garment features')
            prediction=plain+2*(dressed-plain)
            state=schedule.step(prediction,step,state,generator=rng).prev_sample
            upcoming=steps[i+1:i+2]
            background=schedule.add_noise(original,noise,upcoming) if len(upcoming) else original
            state=mask*state+(1-mask)*background
        del source,main
        gc.collect()
        torch.cuda.empty_cache()
        output=decoded(vae_for(ROOT),state)
        print('IDM-VTON steps',len(steps),'peak MiB',torch.cuda.max_memory_allocated()//1024**2,file=sys.stderr)
    frame=output.resize(batch.frame.size,Image.Resampling.LANCZOS)
    return png(batch.compose(clean_background(batch,frame)))


if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):
        result=infer(json.load(sys.stdin.buffer))
    sys.stdout.buffer.write(result)
