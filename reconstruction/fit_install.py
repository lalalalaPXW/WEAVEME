"""Install in a project-local environment only. Requires 64-bit Windows Python 3.12."""
import argparse, sys, subprocess, venv, time
from concurrent.futures import ThreadPoolExecutor
from fetch_fit import TORCH,UNET,ADAPTER,VAE,HERE,CONFIG,fetch,path_for
env=HERE/'fit-env'
python=env/'Scripts/python.exe'

def install(fabric_only=False,ootd_only=False,magic_only=False,idm_only=False,kolors_only=False):
    if sum((fabric_only,ootd_only,magic_only,idm_only,kolors_only))>1:raise ValueError('Choose one optional installer')
    if sys.version_info[:2]!=(3,12) or sys.platform!='win32':
        raise SystemExit('This CUDA installer needs Windows x64 Python 3.12.')
    if not python.exists():venv.create(env,with_pip=True)
    shared_only=fabric_only or idm_only or kolors_only
    extras=['opencv-python-headless==4.12.0.88'] if idm_only or kolors_only else []
    if kolors_only:extras.append('sentencepiece==0.2.1')
    if ootd_only:fetch('vae/config.json')
    elif not shared_only:
        for name in CONFIG:fetch(name)
    def task(name):
        for attempt in range(3):
            try:
                fetch(name,5 if name==TORCH else 4)
                return
            except (OSError, RuntimeError) as e:
                if attempt==2:raise
                print('Retrying',e,flush=True)
                time.sleep(10)
    packages=[TORCH] if shared_only else [TORCH,VAE] if ootd_only else [UNET,TORCH,VAE] if magic_only else [ADAPTER,UNET,TORCH,VAE]
    with ThreadPoolExecutor(3) as pool:list(pool.map(task,packages))
    subprocess.run([str(python),'-m','pip','install','--disable-pip-version-check','--find-links',str(env/'wheels'),
        '--only-binary=:all:','--progress-bar','off','--retries','8','--timeout','90',str(path_for(TORCH)),
        'diffusers==0.32.2','huggingface_hub==0.34.6','transformers==4.56.2','pillow==11.3.0','numpy==2.2.6','safetensors==0.5.3',*extras],check=True)
    subprocess.run([str(python),'-I','-c','import torch,diffusers; print(torch.cuda.get_device_name())'],check=True)

    if idm_only:
        import fetch_dense,fetch_idm
        fetch_dense.install()
        fetch_idm.install()
    if kolors_only:
        import fetch_kolors
        fetch_kolors.install()
    if magic_only:
        from fetch_magic import install as install_magic
        install_magic()
    if ootd_only:
        from fetch_ootd import install as install_ootd
        install_ootd()
    if fabric_only:
        from fetch_fabric import install as install_fabric
        for task_name in ('texture','print'):
            install_fabric(task_name)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    task=cli.add_mutually_exclusive_group()
    task.add_argument('--ootd-only',action='store_true',help='Install OOTDiffusion HD, CLIP, shared VAE and CUDA runtime for local upper-body try-on')
    task.add_argument('--fabric-only',action='store_true',help='Install the shared CUDA runtime and both FabricDiffusion models, skipping try-on checkpoints')
    task.add_argument('--magic-only',action='store_true',help='Install MagicClothing inpainting, shared SD 1.5 inpainting and CUDA runtime')
    task.add_argument('--idm-only',action='store_true',help='Install IDM-VTON FP16 and DensePose for noncommercial local use')
    task.add_argument('--kolors-only',action='store_true',help='Install Kolors and Canny for local garment redesign')
    options=cli.parse_args()
    install(**vars(options))
