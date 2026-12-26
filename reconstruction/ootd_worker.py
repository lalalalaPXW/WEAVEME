"""Local OOTDiffusion HD upper-body inference, no remote loader or file I/O for photos.

Based on the method of Xu et al., https://github.com/levihsu/OOTDiffusion
(CC BY-NC-SA 4.0). This implementation uses the editor's protection mask, a
reversible upper-body crop, the shared SD VAE, and split FP16 inference.
"""
from dataclasses import dataclass
from pathlib import Path
import contextlib, io, json, os, sys

HERE = Path(__file__).resolve().parent
ROOT = HERE/'ootd-models'
SIZE = (768,1024)
if __name__=='__main__':
    sys.path.insert(0,str(HERE))
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',
                      HF_HUB_DISABLE_TELEMETRY='1',DIFFUSERS_VERBOSITY='error')


@dataclass
class Crop:
    person: object
    mask: object
    frame: object
    selection: object
    ref: object
    box: tuple
    projected: object

    def compose(self, image):
        """Reverse the crop exactly. Even the soft transition stays inside the selection."""
        from PIL import Image, ImageFilter, ImageChops
        x,y,right,bottom=self.box
        fitted=image.resize((right-x,bottom-y),Image.Resampling.LANCZOS)
        canvas=self.person.copy()
        canvas.paste(fitted,(x,y))
        soft=self.mask.filter(ImageFilter.GaussianBlur(max(1,(right-x)*.004)))
        return Image.composite(canvas,self.person,ImageChops.multiply(soft,self.mask))


def prepare(data):
    from PIL import Image, ImageOps
    from fit_worker import decode
    if data.get('user_consent_upload') is not True:
        raise PermissionError()
    person=decode(data['person']).convert('RGB')
    cloth=decode(data['cloth'])
    mask=decode(data['mask']).convert('L')
    aligned=decode(data['aligned'])
    if aligned.size!=person.size or not aligned.getbbox():raise ValueError('Projection size mismatch or empty layer')
    if mask.size!=person.size or not cloth.getbbox():
        raise ValueError('Size mismatch or empty clothing')
    hard=mask.point(lambda value: 255 if value>=127 else 0)
    bounds=hard.getbbox()
    if not bounds or hard.getextrema()[0]==255:
        raise ValueError('Missing edit area or protected area')
    l,t,r,b=bounds
    w,h=person.size
    # Keep the full width of the sleeves, leave context above and below.
    # Do not squeeze a tall full-body photo into an upper-body checkpoint.
    # Stop adding context once a tight portrait already fills the frame.
    minimum=max((r-l+2)//3,(b-t+3)//4)
    wanted=round(max((r-l)*1.25/3,(b-t)*1.75/4))
    unit=max(16,minimum,min(wanted,max(w//3,h//4),round(min(w/3,h/4)*1.1)))
    width,height=unit*3,unit*4
    def origin(center,dim,length):
        return min(max(round(center-length/2),min(0,dim-length)),max(0,dim-length))
    x=origin((l+r)/2,w,width)
    y=origin((t+b)/2-(b-t)*.04,h,height)
    box=(x,y,x+width,y+height)
    frame=Image.new('RGB',(width,height),(127,)*3)
    frame.paste(person,(-x,-y))
    frame=frame.resize(SIZE,Image.Resampling.LANCZOS)
    selection=hard.crop(box).resize(SIZE,Image.Resampling.NEAREST)
    ref=Image.new('RGB',SIZE,'white')
    item=ImageOps.contain(cloth.crop(cloth.getbbox()),SIZE,Image.Resampling.LANCZOS)
    ref.paste(item,tuple((total-used)//2 for total,used in zip(SIZE,item.size)),item)
    projected=aligned.crop(box).resize(SIZE,Image.Resampling.LANCZOS)
    if not projected.getbbox():raise ValueError('Projection outside the selection')
    return Crop(person,mask,frame,selection,ref,box,projected)


def sleeve_seed(batch):
    """If both projected cuffs end well before the original short sleeves,
    extend only the fabric seed inside the editable area. Don't stretch
    lettering on the chest or grow a sleeve along a protruding accessory.
    """
    import numpy as np
    from PIL import Image
    layer=batch.projected
    alpha=np.asarray(layer.getchannel('A'))>127
    mask=np.asarray(batch.selection)>127
    box=layer.getchannel('A').point(lambda a:255 if a>127 else 0).getbbox()
    if not box:return layer
    x,y,r,b=box
    w,h=r-x,b-y
    if min(w,h)<96:return layer
    # Measure the cuff across an outer strip instead of one noisy column.
    bands=[slice(x,x+int(.15*w)),slice(r-int(.15*w),r)]
    def end(region,band):
        rows=np.where(region[:,band].sum(axis=1)>.065*w)[0]
        return rows[-1] if len(rows) else -1
    ends=[(end(alpha,s),end(mask,s)) for s in bands]
    if any(not (.18*h<a-y<.55*h and .07*h<c-a<.36*h and c-y<.73*h) for a,c in ends):
        return layer
    xx,yy=np.meshgrid(np.arange(layer.width),np.arange(layer.height))
    stretch=np.zeros_like(xx,dtype=float)
    for (a,c),distance in zip(ends,(xx-x,r-xx)):
        side=np.clip((.32*w-distance)/(.14*w),0,1)
        stretch+=side*np.clip((yy-y)/(c-y),0,1)*(c-a)
    sx=np.rint(xx+stretch*.24*np.sign((x+r)/2-xx)).astype(int).clip(0,layer.width-1)
    sy=np.rint(yy-stretch).astype(int).clip(0,layer.height-1)
    pixels=np.asarray(layer)[sy,sx].copy()
    pixels[:,:,3]*=mask
    extra=Image.fromarray(pixels)
    return Image.alpha_composite(extra,layer)


def clean_background(batch, image):
    # On narrow mask extensions far from the new silhouette (e.g. a tie
    # on sky) borrow nearby background color. Do not repaint the garment.
    from PIL import Image,ImageOps,ImageFilter,ImageMath,ImageChops
    blur=ImageFilter.GaussianBlur(24)
    exterior=ImageOps.invert(batch.selection)
    context=Image.new('RGB',image.size)
    context.paste(batch.frame,(0,0),exterior)
    nearby=exterior.filter(blur)
    denominator=nearby.point(lambda x:max(1,x))
    def normalize(channel):
        return ImageMath.lambda_eval(lambda v:v['rgb']*255/v['weight'],
                                     rgb=channel,weight=denominator).convert('L')
    background=Image.merge('RGB',tuple(normalize(c) for c in context.filter(blur).split()))
    alpha=batch.projected.getchannel('A')
    support=alpha.filter(ImageFilter.GaussianBlur(10))
    mix=ImageChops.multiply(nearby.point(lambda v:(v-16)*6),support.point(lambda v:(48-v)*7))
    # Do not extrapolate across high-contrast details, e.g. neck and jaw.
    residual=ImageChops.difference(background,batch.frame).convert('L')
    deviation=normalize(ImageChops.multiply(residual,exterior).filter(blur))
    mix=ImageChops.multiply(mix,deviation.point(lambda v:(20-v)*20))
    mix=ImageChops.multiply(mix,ImageOps.invert(alpha))
    image.paste(background,(0,0),mix)
    return remove_edge_spill(batch,image,background,nearby,deviation)


def remove_edge_spill(batch,image,background,nearby,deviation):
    """Suppress neutral remnants at the edge of a colored garment on a
    uniform backdrop. Stay off patterned areas and low-contrast fabrics."""
    try:
        import numpy as np
    except ImportError:
        return image  # PIL-only cleanup for installations without the GPU stack
    from PIL import Image,ImageFilter
    rgb=np.asarray(batch.projected,dtype=np.float32)
    samples=rgb[rgb[:,:,3]>192,:3]
    if len(samples)<512:return image
    samples=samples[::max(1,len(samples)//5000)]
    axis=np.median(samples,axis=0)
    axis-=axis.mean()
    length=np.linalg.norm(axis)
    if length<28:return image
    axis/=length
    if np.quantile(samples@axis,.1)<.4*length:return image
    confidence=np.clip((np.asarray(nearby,dtype=float)-33)/40,0,1)
    confidence*=np.clip((12-np.asarray(deviation,dtype=float))/5,0,1)
    signal=np.asarray(image,dtype=np.float32)@axis
    relative=np.clip((.42*length-signal)/(.3*length),0,1)
    # Blend, don't threshold individual compression or denoising specks.
    matte=Image.fromarray((confidence*relative*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.8))
    image.paste(background,(0,0),matte)
    return image


def transformer_map(net):
    from diffusers.models.attention import BasicTransformerBlock
    blocks={name:m for name,m in net.named_modules() if isinstance(m,BasicTransformerBlock)}
    if len(blocks)!=16:
        raise ValueError('Unexpected OOTD architecture')
    return blocks


def attach_outfit(net, bank, *, normalized=False):
    """Only person queries survive spatial attention. Build joint keys/values
    in the try-on block's own LayerNorm basis. All other layers stay stock."""
    import torch
    blocks=transformer_map(net)
    if blocks.keys()!=bank.keys():
        raise ValueError('Outfit layer map mismatch')
    def hook(reference):
        def extend(_module,args,kwargs):
            query=args[0]
            if kwargs.get('encoder_hidden_states') is not None or query.shape!=reference.shape:
                raise ValueError('Unexpected self-attention input')
            kwargs['encoder_hidden_states']=torch.cat((query,reference),dim=1)
            return args,kwargs
        return extend
    for name,block in blocks.items():
        ref=bank.pop(name)
        if not normalized:ref=block.norm1(ref)
        block.attn1.register_forward_pre_hook(hook(ref),with_kwargs=True)


def load_unet(config, weights, *, extractor=False):
    """Map checkpoint tensors just once and keep only the active model on GPU."""
    import torch
    from diffusers import UNet2DConditionModel
    from safetensors.torch import load_file
    cfg=json.loads(config.read_text(encoding='utf-8'))
    if extractor:cfg['in_channels']=4
    with torch.device('meta'):
        model=UNet2DConditionModel.from_config(cfg)
        if extractor:
            # MagicClothing's extractor ends at the last feature block.
            model.conv_norm_out=None
            model.conv_out=torch.nn.Identity()
    model.load_state_dict(load_file(str(weights)),strict=True,assign=True)
    return model.eval().to(device='cuda',dtype=torch.float16)


def infer(data):
    batch=prepare(data)
    import numpy as np
    import torch
    from PIL import Image
    from diffusers import AutoencoderKL, UniPCMultistepScheduler
    from transformers import CLIPImageProcessor, CLIPModel
    if not torch.cuda.is_available():
        raise RuntimeError('CUDA unavailable')
    dtype=torch.float16
    device='cuda'
    def tensor(im):
        return torch.from_numpy(np.array(im)).permute(2,0,1)[None].to(device,dtype)/127.5-1
    def network(folder):
        path=ROOT/folder
        return load_unet(path/'config.json',path/'diffusion_pytorch_model.safetensors')
    with torch.inference_mode():
        processor=CLIPImageProcessor.from_pretrained(str(ROOT/'clip'),local_files_only=True)
        clip=CLIPModel.from_pretrained(str(ROOT/'clip'),local_files_only=True,
                                       use_safetensors=True,dtype=dtype).eval().to(device)
        pixels=processor(images=batch.ref,return_tensors='pt').pixel_values.to(device,dtype)
        vision=clip.visual_projection(clip.vision_model(pixel_values=pixels).pooler_output)
        # Empty CLIP prompt, with the projected garment replacing EOS.
        tokens=clip.text_model(input_ids=torch.tensor([[49406,49407]],device=device)).last_hidden_state
        prompt=torch.cat((tokens[:,:1],vision[:,None]),dim=1).repeat(2,1,1)
        del clip,pixels,vision,tokens
        torch.cuda.empty_cache()
        vae=AutoencoderKL.from_pretrained(str(HERE/'fit-models/vae'),variant='fp16',
            use_safetensors=True,local_files_only=True,torch_dtype=dtype,low_cpu_mem_usage=False).eval().to(device)
        if torch.cuda.mem_get_info()[0]<3200*1024**2:
            vae.tile_sample_min_size=512
            vae.tile_latent_min_size=64
            vae.enable_tiling()
        source=tensor(batch.frame)
        area=torch.from_numpy(np.array(batch.selection))[None,None].to(device,dtype)/255
        from fit_worker import projection_base
        projected=batch.projected=sleeve_seed(batch)
        start=projection_base(batch.frame,batch.frame,batch.selection,projected,0,0)
        start=Image.composite(start,batch.frame,batch.selection)
        initial=vae.encode(tensor(start)).latent_dist.mode()*vae.config.scaling_factor
        original=vae.encode(source).latent_dist.mode()*vae.config.scaling_factor
        context=vae.encode(source*(1-area)-area/255).latent_dist.mode()
        outfit=vae.encode(tensor(batch.ref)).latent_dist.mode()
        vae.to('cpu')
        torch.cuda.empty_cache()
        mask=torch.nn.functional.interpolate(area,size=original.shape[-2:],mode='nearest')
        # Cache the unnormalized spatial features before self-attention by
        # module name. Reference and null-garment branches share one pass.
        garment=network('unet_garm')
        bank={}
        def capture(name):
            def save(_module,args):
                bank[name]=args[0]
            return save
        for name,block in transformer_map(garment).items():
            block.norm1.register_forward_pre_hook(capture(name))
        del block
        garment(torch.cat((outfit,torch.zeros_like(outfit))),0,encoder_hidden_states=prompt)
        del garment
        torch.cuda.empty_cache()
        model=network('unet_vton')
        attach_outfit(model,bank)
        schedule=UniPCMultistepScheduler.from_pretrained(str(ROOT/'scheduler'),local_files_only=True)
        schedule.set_timesteps(32,device=device)
        schedule.set_begin_index(12)
        steps=schedule.timesteps[12:]
        random=torch.Generator(device=device).manual_seed(42)
        noise=torch.randn(original.shape,generator=random,dtype=dtype,device=device)
        state=schedule.add_noise(initial,noise,steps[:1])
        for i,step in enumerate(steps):
            scaled=schedule.scale_model_input(state,step)
            inputs=torch.cat((scaled,context),dim=1).repeat(2,1,1,1)
            dressed,plain=model(inputs,step,encoder_hidden_states=prompt).sample.chunk(2)
            state=schedule.step(plain+2*(dressed-plain),step,state).prev_sample
            upcoming=steps[i+1:i+2]
            background=schedule.add_noise(original,noise,upcoming) if len(upcoming) else original
            state=state*mask+background*(1-mask)
        del model
        torch.cuda.empty_cache()
        output=vae.to(device).decode(state/vae.config.scaling_factor).sample
        if not torch.isfinite(output).all():
            raise ValueError('Non-finite output')
        pixels=((output[0].permute(1,2,0).float().cpu().numpy()+1)*127.5).clip(0,255).astype('uint8')
        print('OOTDiffusion HD, 20 steps, peak MiB',torch.cuda.max_memory_allocated()//1024**2,
              'crop',batch.box,file=sys.stderr)
    result=io.BytesIO()
    batch.compose(clean_background(batch, Image.fromarray(pixels))).save(result,format='PNG')
    return result.getvalue()


if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):
        output=infer(json.load(sys.stdin.buffer))
    sys.stdout.buffer.write(output)
