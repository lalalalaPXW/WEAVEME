"""Optional MagicClothing inpainting weights, CC BY-NC-SA 4.0, and SD 1.5 text encoder.
Uses WEAVEME's local inpainting UNet and VAE. No external Python code is downloaded.
"""
import argparse
from pathlib import Path
from fetch_ootd import install_files

ROOT = Path(__file__).resolve().parent / 'magic-models'
FILES = {'oms_diffusion_inpaint_100000_notext.safetensors': ('https://huggingface.co/ShineChen1024/MagicClothing/resolve/02ab703ffb2d5cb7ac8167cb807240e00de7ff52/early_access/oms_diffusion_inpaint_100000_notext.safetensors',
                                                     3438118560,
                                                     '0d335411e8304da21de37715d4c48d4939b09ceac75b41c573f4781209ae2e7c'),
 'text_encoder/config.json': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/text_encoder/config.json',
                              617,
                              '4d3e873ab5086ad989f407abd50fdce66db8d657'),
 'text_encoder/model.fp16.safetensors': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/text_encoder/model.fp16.safetensors',
                                         246144864,
                                         '77795e2023adcf39bc29a884661950380bd093cf0750a966d473d1718dc9ef4e'),
 'tokenizer/merges.txt': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/tokenizer/merges.txt',
                          524619,
                          '76e821f1b6f0a9709293c3b6b51ed90980b3166b'),
 'tokenizer/special_tokens_map.json': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/tokenizer/special_tokens_map.json',
                                       472,
                                       '2c2130b544c0c5a72d5d00da071ba130a9800fb2'),
 'tokenizer/tokenizer_config.json': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/tokenizer/tokenizer_config.json',
                                     806,
                                     '5ba7bf706515bc60487ad0e1816b4929b82542d6'),
 'tokenizer/vocab.json': ('https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/tokenizer/vocab.json',
                          1059962,
                          '469be27c5c010538f845f518c4f5e8574c78f7c8')}


def install(workers=6):
    install_files(ROOT, FILES, workers)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--workers', type=int, choices=range(1, 9), default=6)
    install(cli.parse_args().workers)
