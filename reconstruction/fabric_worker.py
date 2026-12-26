"""Local fabric patch inference, using the published FabricDiffusion sampling method.
https://github.com/humansensinglab/fabric-diffusion
No remote code, text prompts, arbitrary paths or user-provided model settings.
"""
import base64
from io import BytesIO
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
PREFIX = 'data:image/png;base64,'
HEADER = bytes.fromhex('89504e470d0a1a0a0000000d49484452')
SIDE = 256
LIMIT = 512 * 1024


def square(data):
    return data.startswith(HEADER) and data[16:24] == SIDE.to_bytes(4, 'big') * 2


def request(data):
    if len(data) > LIMIT:
        raise ValueError()
    value = json.loads(data)
    if (not isinstance(value, dict) or set(value) != {'user_consent_upload', 'task', 'seed', 'tile'}
            or value['user_consent_upload'] is not True or value['task'] not in ('texture', 'print')
            or type(value['seed']) is not int or not 0 <= value['seed'] < 2**31
            or not isinstance(value['tile'], str) or not value['tile'].startswith(PREFIX)):
        raise ValueError()
    png = base64.b64decode(value['tile'][len(PREFIX):], validate=True)
    if not square(png):
        raise ValueError()
    return value['task'], value['seed'], png


def generate(task, seed, png):
    os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1',
                      DIFFUSERS_VERBOSITY='error', HF_HUB_DISABLE_PROGRESS_BARS='1')
    from PIL import Image
    with Image.open(BytesIO(png), formats=['PNG']) as source:
        if source.size != (SIDE, SIDE) or source.is_animated:
            raise ValueError()
        patch = source.convert('RGB')
        if all(high - low < 3 for low, high in patch.getextrema()):
            raise ValueError()
    import torch
    from diffusers import StableDiffusionInstructPix2PixPipeline

    device = torch.device('cuda')
    rng = torch.Generator(device=device).manual_seed(seed)
    pipe = StableDiffusionInstructPix2PixPipeline.from_pretrained(
        str(ROOT / 'fabric-models' / task), torch_dtype=torch.float16, local_files_only=True,
        use_safetensors=True, low_cpu_mem_usage=False).to(device)
    pipe.set_progress_bar_config(disable=True)
    steps = 20
    with torch.inference_mode():
        start = None
        if task == 'texture':
            # Circular padding only for the repeating fabric, never for isolated motifs.
            for network in (pipe.vae, pipe.unet):
                for layer in network.modules():
                    if isinstance(layer, torch.nn.Conv2d):
                        layer.padding_mode = 'circular'
            schedule = pipe.scheduler
            schedule.set_timesteps(steps, device=device)
            encoded = pipe.prepare_image_latents(pipe.image_processor.preprocess(patch),
                batch_size=1, num_images_per_prompt=1, device=device, dtype=torch.float16,
                do_classifier_free_guidance=False, generator=rng)
            normalized = (encoded - encoded.mean()) / encoded.std().clamp_min(1e-5)
            noise = torch.randn(encoded.shape, generator=rng, device=device, dtype=encoded.dtype)
            start = schedule.add_noise(normalized, noise, schedule.timesteps[:1]) / schedule.init_noise_sigma
        image = pipe('', image=patch, generator=rng, latents=start, num_inference_steps=steps,
                     guidance_scale=7., image_guidance_scale=1.5).images[0]
    if task == 'print':
        import numpy as np
        color = np.asarray(image, dtype=np.float32) / 255.
        opacity = (12. * color - .2).clip(0., 1.).mean(axis=2, keepdims=True)
        ink = ((color - .1) / .9).clip(0., 1.)
        image = Image.fromarray((np.concatenate((ink, opacity), axis=2) * 255).astype('uint8'))
    if image.size != (SIDE, SIDE) or all(b - a < 3 for a, b in image.getextrema()[:3]):
        raise ValueError('No pattern detected')
    print(task, 'peak MiB', torch.cuda.max_memory_allocated() // (1024**2), file=sys.stderr)
    result = BytesIO()
    image.save(result, format='PNG')
    return result.getvalue()


if __name__ == '__main__':
    sys.stdout.buffer.write(generate(*request(sys.stdin.buffer.read(LIMIT+1))))
