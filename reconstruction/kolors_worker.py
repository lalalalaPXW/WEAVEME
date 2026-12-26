"""Local, garment-only Kolors + Canny redesign. One cutout, no wearer.
Uses diffusers' built-in Kolors encoder and the conditioning scheme from
https://github.com/Kwai-Kolors/Kolors/tree/master/controlnet .
"""
import contextlib
import io
import json
import os
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
ROOT=HERE/'kolors-models'
if __name__=='__main__':
    sys.path.insert(0,str(HERE))
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',
                      HF_HUB_DISABLE_TELEMETRY='1',DIFFUSERS_VERBOSITY='error')
from xl_runtime import (config, require_cuda, mapped_model, stage_attention, vae_for,
                        rgb_tensor, latent, decoded, time_condition, png)

MATERIALS=('粗花呢','缎面','牛仔布','天鹅绒','针织','提花织锦','薄纱叠层','立体绗缝')
TRIMS=('素面','错落流苏','不对称褶裥','立体花瓣','金线刺绣','撞色拼接','珍珠钉珠','几何镶边')
COLORS={'雾灰':'#91968f','象牙白':'#efe8d8','墨绿':'#12453c','酒红':'#852643',
        '藏蓝':'#203454','冰蓝':'#88b4cd','炭黑':'#25242b','香槟金':'#c6a36b',
        '鼠尾草绿':'#87a18c','紫罗兰':'#754689','樱粉':'#db98a6','原色':None}
KINDS={'upper':'上衣','lower':'下装','overall':'连衣裙','coat':'厚重宽松的大衣，立体叠层斜襟，宽大翻领，长及脚踝的不对称大摆'}
SIDE=768


def request(data):
    p=json.loads(data) if isinstance(data,(str,bytes)) else data
    if not isinstance(p,dict) or p.get('user_consent_upload') is not True:
        raise PermissionError()
    if set(p)!={'user_consent_upload','cloth','material','trim','color','kind','seed','strength'}:
        raise ValueError('Unexpected fields')
    for key,allowed in [('kind',KINDS),('color',COLORS),('material',MATERIALS),('trim',TRIMS)]:
        if not isinstance(p[key],str) or p[key] not in allowed:raise ValueError(key)
    if type(p['seed']) is not int or not 0<=p['seed']<=999999:raise ValueError('seed')
    if type(p['strength']) is not int or p['strength'] not in (48,64,80):raise ValueError('strength')
    if not isinstance(p['cloth'],str) or not p['cloth'].startswith('data:image/png;base64,iVBORw0KGgo'):
        raise ValueError('cloth')
    return p


def planning(p):
    shade = '原有颜色' if p['color']=='原色' else p['color']
    detail = '简洁无装饰' if p['trim']=='素面' else p['trim']+'装饰，细节精致'
    if p['kind']=='coat' and p['trim']=='错落流苏':
        detail='袖口和肩部垂落着蓬松的'+('灰白和灰绿色' if p['color']=='雾灰' else '同色')+'毛线流苏'
    return ['人像，模特，人体，皮肤，手，脸，衣架，文字，水印，标志，背景杂乱，低分辨率，模糊，变形',
            '一件'+shade+p['material']+KINDS[p['kind']]+'，'+detail+
            '。高端时装设计，衣物正面，单件服装平铺商品摄影，纯白背景，均匀柔光，清晰的织物纹理，无人。']


def prepare(p):
    from PIL import Image,ImageOps
    from fit_worker import decode
    cloth=decode(p['cloth'])
    alpha=cloth.getchannel('A')
    if cloth.size!=(960,960) or not alpha.getbbox() or alpha.getextrema()!=(0,255):
        raise ValueError('Expected extracted garment')
    mask=alpha.resize((SIDE,SIDE),Image.Resampling.LANCZOS)
    rgb=cloth.resize(mask.size,Image.Resampling.LANCZOS).convert('RGB')
    flat=Image.new('RGB',mask.size,'white')
    flat.paste(rgb,(0,0),mask)
    color=COLORS[p['color']]
    if color:
        # Recenter mid-tones using the selected fabric. Preserve seams and folds.
        from PIL import ImageStat, ImageColor
        grey=rgb.convert('L')
        mid=max(16,min(239,ImageStat.Stat(grey,mask.point(lambda v:255 if v>=160 else 0)).median[0]))
        base=ImageColor.getrgb(color)
        dye=ImageOps.colorize(grey,tuple(round(v*.22) for v in base),
                                tuple(round(v+(255-v)*.58) for v in base),base,midpoint=mid)
        rgb=Image.blend(rgb,dye,.94)
    start=Image.new('RGB',mask.size,'white')
    start.paste(rgb,(0,0),mask)
    return flat, start, alpha


def edges(flat,alpha):
    import numpy as np
    import cv2
    from PIL import Image
    # Keep the cutout edge even when white fabric meets a white backdrop.
    mask=np.asarray(alpha.resize(flat.size,Image.Resampling.LANCZOS))
    boundary=cv2.Canny(mask,100,200)
    texture=cv2.Canny(np.asarray(flat),100,200)
    return Image.fromarray(np.maximum(texture,boundary)).convert('RGB')


def encode(lines):
    import torch
    from safetensors import safe_open
    from diffusers.pipelines.kolors.text_encoder import ChatGLMConfig,ChatGLMModel
    from diffusers.pipelines.kolors.tokenizer import ChatGLMTokenizer
    folder=ROOT/'text_encoder'
    tok=ChatGLMTokenizer(vocab_file=str(ROOT/'tokenizer/tokenizer.model'))
    ids=tok(lines,padding='max_length',max_length=256,truncation=True,return_tensors='pt').to('cuda')
    cfg=ChatGLMConfig.from_dict(config(folder))
    with torch.device('meta'):
        model=ChatGLMModel(cfg,empty_init=False).eval()
    # No remote code or auto_map. Only one GLM layer needs to fit in memory.
    from fetch_kolors import FILES
    index=json.loads((folder/'model.safetensors.index.fp16.json').read_bytes())['weight_map']
    if set(index)!=set(model.state_dict()):raise ValueError('Encoder index does not match model')
    with contextlib.ExitStack() as stack:
        opened={}
        for name in sorted(set(index.values())):
            if 'text_encoder/'+name not in FILES or not name.endswith('.safetensors'):
                raise ValueError('Invalid shard path')
            opened[name]=stack.enter_context(safe_open(str(folder/name),framework='pt',device='cpu'))
        def mount(layer,prefix):
            state={k:opened[index[prefix+k]].get_tensor(prefix+k) for k in layer.state_dict()}
            layer.load_state_dict(state,strict=True,assign=True)
            return layer.to('cuda',dtype=torch.float16)
        hidden=mount(model.embedding,'embedding.')(ids.input_ids)
        attn=model.get_masks(ids.input_ids,None,padding_mask=ids.attention_mask)
        rotary=mount(model.rotary_pos_emb,'rotary_pos_emb.')(256)[ids.position_ids].transpose(0,1).contiguous()
        for i,layer in enumerate(model.encoder.layers):
            previous=hidden
            mount(layer,'encoder.layers.'+str(i)+'.')
            hidden,_=layer(hidden,attn,rotary,use_cache=False)
            layer.to_empty(device='meta')
        prompt=previous.permute(1,0,2).contiguous()
        pool=hidden[-1].clone()
    if not torch.isfinite(prompt).all() or not torch.isfinite(pool).all():
        raise ValueError('Non-finite GLM condition')
    return prompt,pool


def render(p):
    import torch
    from PIL import Image
    from diffusers import UNet2DConditionModel, ControlNetModel, EulerDiscreteScheduler
    flat,start,alpha=prepare(p)
    require_cuda()
    with torch.inference_mode():
        prompt,pool=encode(planning(p))
        cond=time_condition(pool,SIDE,SIDE)
        edge=rgb_tensor(edges(flat,alpha),torch.float16).add(1).mul(.5).repeat(2,1,1,1)
        vae=vae_for(ROOT)
        initial=latent(vae,rgb_tensor(start,vae.dtype))
        del vae
        torch.cuda.empty_cache()
        with torch.device('meta'):
            main=UNet2DConditionModel.from_config(config(ROOT/'unet'))
            control=ControlNetModel.from_config(config(ROOT/'controlnet'))
        main=mapped_model(main,ROOT/'unet/diffusion_pytorch_model.fp16.safetensors')
        control=mapped_model(control,ROOT/'controlnet/diffusion_pytorch_model.safetensors')
        stage_attention(control,main)
        # In diffusers 0.32.2 ControlNet declares a text projector but the
        # stock forward skips it. The Kolors backbone applies its own internally.
        hints=control.encoder_hid_proj(prompt)
        schedule=EulerDiscreteScheduler.from_pretrained(str(ROOT/'scheduler'),local_files_only=True)
        schedule.set_timesteps(25,device='cuda')
        offset=25-p['strength']//4
        steps=schedule.timesteps[offset:]
        schedule.set_begin_index(offset)
        rng=torch.Generator(device='cuda').manual_seed(p['seed'])
        noise=torch.randn(initial.shape,device='cuda',dtype=initial.dtype,generator=rng)
        state=schedule.add_noise(initial,noise,steps[:1])
        for i,t in enumerate(steps):
            inputs=schedule.scale_model_input(state,t).repeat(2,1,1,1)
            residuals={}
            if i+1<=.9*len(steps):
                blocks,mid=control(inputs,t,encoder_hidden_states=hints,controlnet_cond=edge,
                    conditioning_scale=.68,added_cond_kwargs=cond,return_dict=False)
                residuals=dict(down_block_additional_residuals=blocks,mid_block_additional_residual=mid)
            empty,dressed=main(inputs,t,encoder_hidden_states=prompt,added_cond_kwargs=cond,
                               **residuals).sample.chunk(2)
            state=schedule.step(empty+5*(dressed-empty),t,state).prev_sample
        del main,control
        import gc
        gc.collect()
        torch.cuda.empty_cache()
        output=decoded(vae_for(ROOT),state)
        print('Kolors Canny steps',len(steps),'peak MiB',torch.cuda.max_memory_allocated()//1024**2,file=sys.stderr)
    output=output.resize(alpha.size,Image.Resampling.LANCZOS)
    canvas=Image.new('RGBA',alpha.size)
    canvas.paste(output,(0,0),alpha.point(lambda a:255 if a else 0))
    canvas.putalpha(alpha)
    return png(canvas)


if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):
        result=render(request(sys.stdin.buffer.read()))
    sys.stdout.buffer.write(result)
