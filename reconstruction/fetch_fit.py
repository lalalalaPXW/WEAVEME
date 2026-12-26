"""Resumable, pinned data files for the optional CatVTON research preview."""
import hashlib, subprocess, time, sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

HERE=Path(__file__).resolve().parent
ROOT=HERE/'fit-models'
ADAPTER='mix-48k-1024/attention/model.safetensors'
UNET='unet/diffusion_pytorch_model.fp16.safetensors'
VAE='vae/diffusion_pytorch_model.fp16.safetensors'
TORCH='torch-2.6.0+cu124-cp312-cp312-win_amd64.whl'
# Checked against upstream LFS blob metadata and the PyTorch cu124 index.
SOURCES={
 ADAPTER:(198303368,'a1fc093f1b6744623079e6f4e7313411f524e388c4b7467df1e0e7f577cba23a'),
 UNET:(1719154104,'24b788b4a777748377cc20364eea4ae113c8c42f4468c16bc8c02fdae5492af9'),
 VAE:(167335342,'4fbcf0ebe55a0984f5a5e00d8c4521d52359af7229bb4d81890039d2aa16dd7c'),
 TORCH:(2532302369,'3313061c1fec4c7310cf47944e84513dcd27b6173b72a349bb7ca68d0ee6e9c0')
}
CONFIG={'scheduler/scheduler_config.json':'3a6a9a51b8ea8eb2b0c55e2811e608f2eca3ffd2',
 'unet/config.json':'432f2ef043de459ffb66e7e49d22131fc596a5d5',
 'vae/config.json':'25c63fb3a9303446a3c9bae3a90afc818641984f'}
def path_for(name):
    return (HERE/'fit-env/wheels' if name==TORCH else ROOT)/name
def url_for(name):
    if name==TORCH:return 'https://download-r2.pytorch.org/whl/cu124/'+name.replace('+','%2B')
    repo='zhengchong/CatVTON' if name==ADAPTER else 'stable-diffusion-v1-5/stable-diffusion-inpainting'
    return 'https://huggingface.co/'+repo+'/resolve/main/'+name

def verified(name):
    path=path_for(name)
    if not path.is_file():return False
    if name in CONFIG:
        data=path.read_bytes()
        return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==CONFIG[name]
    size,digest=SOURCES[name]
    if path.stat().st_size!=size:return False
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()==digest

def download(name,part,start,stop):
    length=stop-start
    if part.exists() and part.stat().st_size==length:return
    # Keep only bytes from HTTP 206 responses; interrupted transfers resume
    # at the next byte. Publish complete files only after digest verification.
    new=part.with_suffix('.partial')
    tail=part.with_suffix('.range')
    for attempt in range(10):
        done=new.stat().st_size if new.exists() else 0
        if done==length:break
        r=subprocess.run(['curl.exe','-fsL','--connect-timeout','25','--max-time','300',
            '--range',f'{start+done}-{stop-1}',url_for(name),'-o',str(tail),'-w','%{http_code}'],stdout=subprocess.PIPE)
        if r.stdout==b'206' and tail.exists() and 0<tail.stat().st_size<=length-done:
            with new.open('ab') as f:f.write(tail.read_bytes())
            tail.unlink()
        else:
            time.sleep(min(15,attempt+1))
    if not new.is_file() or new.stat().st_size!=length:raise RuntimeError(f'Incomplete {part}')
    new.replace(part)

def fetch(name,jobs=4,reverse=False):
    if verified(name):return
    path=path_for(name)
    path.parent.mkdir(exist_ok=True,parents=True)
    if name in CONFIG:
        subprocess.run(['curl.exe','-fsSL','--retry','5','--retry-all-errors','--max-time','90',url_for(name),'-o',str(path)],check=True)
        if not verified(name):raise ValueError(name)
        return
    size,digest=SOURCES[name]
    step=8388608
    starts=list(range(0,size,step))
    parts={i:path.with_name(name.split('/')[-1]+'.'+str(i)+'.part') for i in starts}
    def part(i):download(name,parts[i],i,min(size,i+step))
    with ThreadPoolExecutor(jobs) as pool:
        for i,_ in enumerate(pool.map(part,starts[::-1] if reverse else starts)):
            if i%10==0:print(name,i+1,'/',len(parts),flush=True)
    tmp=path.with_suffix('.assembly')
    sha=hashlib.sha256()
    with tmp.open('wb') as dst:
        for piece in parts.values():
            data=piece.read_bytes()
            dst.write(data)
            sha.update(data)
    if sha.hexdigest()!=digest:raise ValueError('File digest mismatch '+name)
    tmp.replace(path)
    for piece in parts.values():piece.unlink()
    print('Verified',name,flush=True)

if __name__=='__main__':
    for name in CONFIG:fetch(name)
    for name in [ADAPTER,VAE,UNET,TORCH]:
        if name==TORCH and '--torch' not in sys.argv:continue
        fetch(name)
