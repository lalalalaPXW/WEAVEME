"""Optional private-use OOTDiffusion HD model data. Download only on CLI request.
No executable files. Share the existing CatVTON VAE. Upstream attribution in docs.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import argparse
import shutil
from fetch_fabric import valid, fetch_block

ROOT = Path(__file__).resolve().parent / 'ootd-models'
FILES = {'clip/config.json': ('https://huggingface.co/openai/clip-vit-large-patch14/resolve/32bd64288804d66eefd0ccbe215aa642df71cc41/config.json',
                      4519,
                      '2c19f6666e0e163c7954df66cb901353fcad088e'),
 'clip/model.safetensors': ('https://huggingface.co/openai/clip-vit-large-patch14/resolve/32bd64288804d66eefd0ccbe215aa642df71cc41/model.safetensors',
                            1710540580,
                            'a2bf730a0c7debf160f7a6b50b3aaf3703e7e88ac73de7a314903141db026dcb'),
 'clip/preprocessor_config.json': ('https://huggingface.co/openai/clip-vit-large-patch14/resolve/32bd64288804d66eefd0ccbe215aa642df71cc41/preprocessor_config.json',
                                   316,
                                   '5a12a1eb250987a4eee0e3e7d7338c4b22724be1'),
 'scheduler/scheduler_config.json': ('https://huggingface.co/levihsu/OOTDiffusion/resolve/c79f9dd0585743bea82a39261cc09a24040bc4f9/checkpoints/ootd/scheduler/scheduler_config.json',
                                     687,
                                     '7167f0c6a461868e4422cce9ccf8483a0607bc9a'),
 'unet_garm/config.json': ('https://huggingface.co/levihsu/OOTDiffusion/resolve/c79f9dd0585743bea82a39261cc09a24040bc4f9/checkpoints/ootd/ootd_hd/checkpoint-36000/unet_garm/config.json',
                           1873,
                           'b795897d96b07f6c789388f719f9849f454d5a32'),
 'unet_garm/diffusion_pytorch_model.safetensors': ('https://huggingface.co/levihsu/OOTDiffusion/resolve/c79f9dd0585743bea82a39261cc09a24040bc4f9/checkpoints/ootd/ootd_hd/checkpoint-36000/unet_garm/diffusion_pytorch_model.safetensors',
                                                   3438167536,
                                                   'dea03c6b3339f13e1432711608d5c7ac83fcb9b14a430aee52b0015834ba41da'),
 'unet_vton/config.json': ('https://huggingface.co/levihsu/OOTDiffusion/resolve/c79f9dd0585743bea82a39261cc09a24040bc4f9/checkpoints/ootd/ootd_hd/checkpoint-36000/unet_vton/config.json',
                           1873,
                           '5ebc38835f37f33909fd67fe10ce4576e9f687bf'),
 'unet_vton/diffusion_pytorch_model.safetensors': ('https://huggingface.co/levihsu/OOTDiffusion/resolve/c79f9dd0585743bea82a39261cc09a24040bc4f9/checkpoints/ootd/ootd_hd/checkpoint-36000/unet_vton/diffusion_pytorch_model.safetensors',
                                                   3438213624,
                                                   'a3587b5025565060842eac78c74f87fc06d8b82c2b51d9938a492d42858679fe')}

def install(workers=6):
    install_files(ROOT, FILES, workers)


def install_files(root, files, workers=6):
    for name, (url, size, digest) in sorted(files.items(), key=lambda item: item[1][1]):
        target = root / name
        if valid(target, (size, digest)):
            continue
        if target.exists():
            raise ValueError('Existing file failed verification: '+name)
        target.parent.mkdir(exist_ok=True, parents=True)
        tmp = target.with_suffix(target.suffix+'.assembly')
        parts = []
        if size < 4_000_000:
            fetch_block(url, tmp, 0, size, False)
        else:
            step = 16 * 1024**2
            parts = [target.with_name(target.name+f'.{i}.part') for i in range(0, size, step)]
            def transfer(index):
                start = index * step
                fetch_block(url, parts[index], start, min(size, start+step), True)
            with ThreadPoolExecutor(max_workers=workers) as pool:
                for i, _ in enumerate(pool.map(transfer, range(len(parts)))):
                    if i % 5 == 0:
                        print(name, i+1, '/', len(parts), flush=True)
            with tmp.open('wb') as dst:
                for part in parts:
                    with part.open('rb') as src:
                        shutil.copyfileobj(src, dst)
        if not valid(tmp, (size, digest)):
            raise ValueError('Digest mismatch: '+name)
        tmp.replace(target)
        for part in parts:
            part.unlink()
        print('Verified', name, flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workers',type=int,choices=range(1,9),default=6)
    install(parser.parse_args().workers)
