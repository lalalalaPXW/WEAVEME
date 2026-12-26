"""Private local upper-body try-on using MagicClothing's no-text inpainting extractor.

Based on the method of https://github.com/ShineChen1024/MagicClothing
(CC BY-NC-SA 4.0). Use a projected garment, editor mask and sequential loading.
No external prompts or photos on disk.
"""
import contextlib
import io
import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE/'magic-models'
BASE = HERE/'fit-models'
if __name__ == '__main__':
    sys.path.insert(0, str(HERE))
    os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1',
                      HF_HUB_DISABLE_TELEMETRY='1', DIFFUSERS_VERBOSITY='error')

from ootd_worker import (prepare, sleeve_seed, transformer_map, load_unet,
                         attach_outfit, clean_background)


def capture_reference(model, cloth, prompt):
    """Cache the normalized input tokens of each spatial attention layer.
    Use zero reference tokens for the unconditional branch.
    """
    import torch
    bank = {}
    hooks = []
    def capture(name):
        def save(_module, args):
            tokens = args[0]
            bank[name] = torch.cat((torch.zeros_like(tokens), tokens))
        return save
    try:
        for name, block in transformer_map(model).items():
            hooks.append(block.attn1.register_forward_pre_hook(capture(name)))
        model(cloth, 0, encoder_hidden_states=prompt)
    finally:
        for hook in hooks:
            hook.remove()
    return bank


def infer(data):
    batch = prepare(data)
    import numpy as np
    import torch
    from PIL import Image, ImageOps
    from diffusers import AutoencoderKL, UniPCMultistepScheduler
    from transformers import CLIPTextModel, CLIPTokenizer
    from fit_worker import decode, projection_base
    from fetch_fit import UNET

    if not torch.cuda.is_available():
        raise RuntimeError('CUDA unavailable')
    dtype = torch.float16
    device = 'cuda'
    size = (576, 768)
    def tensor(image):
        pixels = np.array(image.resize(size, Image.Resampling.LANCZOS))
        return torch.from_numpy(pixels).permute(2,0,1)[None].to(device,dtype)/127.5-1

    batch.projected = sleeve_seed(batch)
    if 'base' in data:
        previous = decode(data['base']).convert('RGB')
        if previous.size != batch.person.size:
            raise ValueError('Previous result dimensions differ')
        # Both engines use the same crop. An existing upper-body result
        # supplies the sleeve and collar shape for a lighter second pass.
        previous = Image.composite(previous, batch.person, batch.mask)
        start = previous.crop(batch.box).resize(batch.frame.size, Image.Resampling.LANCZOS)
        skip, guidance = 18, 1.65
    else:
        start = projection_base(batch.frame, batch.frame, batch.selection, batch.projected, 0, 0)
        start = Image.composite(start, batch.frame, batch.selection)
        skip, guidance = 10, 2.5
    cloth = decode(data['cloth'])
    cloth = ImageOps.contain(cloth.crop(cloth.getbbox()), size, Image.Resampling.LANCZOS)
    reference = Image.new('RGB', size, (127,)*3)
    reference.paste(cloth, tuple((d-v)//2 for d,v in zip(size, cloth.size)), cloth)

    with torch.inference_mode():
        tokenizer = CLIPTokenizer.from_pretrained(str(ROOT/'tokenizer'), local_files_only=True)
        text = CLIPTextModel.from_pretrained(str(ROOT/'text_encoder'), variant='fp16',
            use_safetensors=True, local_files_only=True, dtype=dtype).eval().to(device)
        ids = tokenizer([''], padding='max_length', max_length=tokenizer.model_max_length,
                        return_tensors='pt').input_ids
        prompt = text(ids.to(device)).last_hidden_state
        del text, tokenizer
        vae = AutoencoderKL.from_pretrained(str(BASE/'vae'), variant='fp16', use_safetensors=True,
            local_files_only=True, torch_dtype=dtype, low_cpu_mem_usage=False).eval().to(device)
        def encode(rgb):
            return vae.encode(rgb).latent_dist.mode()*vae.config.scaling_factor
        area = np.array(batch.selection.resize(size, Image.Resampling.NEAREST))
        area = torch.from_numpy(area)[None,None].to(device,dtype)/255
        source = tensor(batch.frame)
        context = encode(source*(1-area))
        outfit = encode(tensor(reference))
        initial = encode(tensor(start))
        original = encode(source)
        mask = torch.nn.functional.interpolate(area, size=context.shape[-2:], mode='nearest')
        vae.to('cpu')
        torch.cuda.empty_cache()

        config = BASE/'unet/config.json'
        extractor = load_unet(config, ROOT/'oms_diffusion_inpaint_100000_notext.safetensors', extractor=True)
        bank = capture_reference(extractor, outfit, prompt)
        del extractor
        torch.cuda.empty_cache()
        model = load_unet(config, BASE/UNET)
        attach_outfit(model, bank, normalized=True)
        prompt = prompt.repeat(2,1,1)
        schedule = UniPCMultistepScheduler.from_pretrained(str(BASE/'scheduler'), local_files_only=True)
        schedule.set_timesteps(32, device=device)
        schedule.set_begin_index(skip)
        steps = schedule.timesteps[skip:]
        random = torch.Generator(device=device).manual_seed(42)
        noise = torch.randn(initial.shape, generator=random, dtype=dtype, device=device)
        state = schedule.add_noise(initial, noise, steps[:1])
        for i, step in enumerate(steps):
            scaled = schedule.scale_model_input(state, step)
            inputs = torch.cat((scaled, mask, context), dim=1).repeat(2,1,1,1)
            plain, dressed = model(inputs, step, encoder_hidden_states=prompt).sample.chunk(2)
            state = schedule.step(plain+guidance*(dressed-plain), step, state).prev_sample
            upcoming = steps[i+1:i+2]
            outside = schedule.add_noise(original, noise, upcoming) if len(upcoming) else original
            state = state*mask + outside*(1-mask)
        del model
        torch.cuda.empty_cache()
        output = vae.to(device).decode(state/vae.config.scaling_factor).sample
        if not torch.isfinite(output).all():
            raise ValueError('Non-finite output')
        pixels = ((output[0].permute(1,2,0).float().cpu().numpy()+1)*127.5).clip(0,255).astype('uint8')
        print('MagicClothing inpaint',len(steps),'steps, peak MiB',
              torch.cuda.max_memory_allocated()//1024**2, file=sys.stderr)
    result = io.BytesIO()
    frame = Image.fromarray(pixels).resize(batch.frame.size, Image.Resampling.LANCZOS)
    batch.compose(clean_background(batch, frame)).save(result, format='PNG')
    return result.getvalue()


if __name__ == '__main__':
    with contextlib.redirect_stdout(sys.stderr):
        output = infer(json.load(sys.stdin.buffer))
    sys.stdout.buffer.write(output)
