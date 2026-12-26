"""Memory-bounded inference primitives for local XL editing workers.

Construct on the meta device, then bind read-only memory-mapped parameters.
Only the current attention blocks are staged if two full backbones do not fit.
"""
import io
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent


def config(folder):
    return json.loads((folder/'config.json').read_bytes())


def mapped_model(model, path, *, dtype=None):
    import torch
    from safetensors.torch import load_file
    state = load_file(str(path), device='cpu')
    if any(not x.is_floating_point() for x in state.values()):
        raise ValueError('Expected a floating-point diffusion checkpoint')
    model.load_state_dict(state, strict=True, assign=True)
    return model.requires_grad_(False).eval().to(dtype=dtype or torch.float16)


def size_bytes(module):
    return sum(p.numel()*p.element_size() for p in module.parameters())


def stage_attention(*networks, device='cuda', budget=None):
    """Keep the convolutional cores resident. Rebind streamed weights after
    each call, without copying the GPU tensors back over mapped CPU data.
    """
    import torch
    from diffusers.models.attention import BasicTransformerBlock
    blocks = [m for model in networks for m in model.modules() if isinstance(m, BasicTransformerBlock)]
    if budget is None:
        free = torch.cuda.mem_get_info()[0]
        budget = max(0, free - 1770*1024**2)
    total = sum(map(size_bytes, networks))
    streamed = set()
    for block in sorted(blocks, key=size_bytes, reverse=True):
        if total <= budget:
            break
        streamed.add(block)
        total -= size_bytes(block)
    if total > budget:
        raise RuntimeError('Insufficient memory for resident diffusion parameters')

    def stage(block):
        if block not in streamed:
            block._apply(lambda tensor: tensor.to(device=device), recurse=False)
            for child in block.children():
                stage(child)
            return
        host = block.state_dict()
        def upload(module, args):
            module.to(device=device, non_blocking=True)
        def release(module, args, output):
            module.load_state_dict(host, strict=True, assign=True)
        block.register_forward_pre_hook(upload)
        block.register_forward_hook(release, always_call=True)
    for model in networks:
        stage(model)
    print('Streaming', len(streamed), 'of', len(blocks), 'attention blocks, resident MiB',
          total//1024**2, file=sys.stderr)
    return len(streamed)


def require_cuda():
    import torch
    if not torch.cuda.is_available():
        raise RuntimeError('CUDA unavailable')
    torch.set_num_threads(2)


def vae_for(root):
    import torch
    from diffusers import AutoencoderKL
    folder = root/'vae'
    with torch.device('meta'):
        model = AutoencoderKL.from_config(config(folder))
    # SDXL VAE activation peaks can overflow FP16 on solid white backgrounds.
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
    model = mapped_model(model, folder/'diffusion_pytorch_model.fp16.safetensors', dtype=dtype)
    if torch.cuda.mem_get_info()[0]<3200*1024**2:
        model.tile_sample_min_size=512
        model.tile_latent_min_size=64
        model.enable_tiling()
    return model.to('cuda')


def rgb_tensor(image, dtype):
    import torch
    import numpy as np
    src = torch.from_numpy(np.array(image.convert('RGB'))).permute(2,0,1)[None]
    return src.to('cuda', dtype)/127.5-1


def latent(vae, tensor):
    import torch
    sample = vae.encode(tensor.to(dtype=vae.dtype)).latent_dist.mode()
    return (sample*vae.config.scaling_factor).to(torch.float16)


def decoded(vae, state):
    import torch
    from PIL import Image
    decoded = vae.decode(state.to(dtype=vae.dtype)/vae.config.scaling_factor).sample
    if not torch.isfinite(decoded).all():
        raise ValueError('Invalid decoded image')
    rgb = ((decoded[0].permute(1,2,0).float().cpu().numpy()+1)*127.5).clip(0,255).astype('uint8')
    if rgb.std()<2:
        raise ValueError('Empty diffusion output')
    return Image.fromarray(rgb)


def png(image):
    buf=io.BytesIO()
    image.save(buf,format='PNG')
    return buf.getvalue()


def time_condition(pooled, width, height):
    ids=pooled.new_tensor([[height,width,0,0,height,width]])
    return {'time_ids': ids.expand(pooled.shape[0], -1), 'text_embeds': pooled}

