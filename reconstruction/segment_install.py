"""Fetch pinned SAM 2.1 weights. No remote model code is used."""
import hashlib, json, subprocess
from pathlib import Path

folder=Path(__file__).resolve().parent/'sam-model'
revision='de431c4043854a71d8101e17995dfe596bf101a5'
url=f'https://huggingface.co/facebook/sam2.1-hiera-tiny/resolve/{revision}/'
sha='48c14467e5cf9e51870511feb72c89688e82dd74523142c0538b663e193ac2a7'

def valid(path):
    if not path.is_file():return False
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()==sha

def download_weights():
    import urllib.request as u
    from concurrent.futures import ThreadPoolExecutor
    import time
    size,step=155908064,8*1024*1024
    def part(start):
        stop=min(start+step,size)
        path=folder/f'sam-{start}.part'
        for i in range(7):
            n=path.stat().st_size if path.exists() else 0
            if n==stop-start:return path
            try:
                req=u.Request(url+'model.safetensors?download=true',headers={'Range':f'bytes={start+n}-{stop-1}'})
                with u.urlopen(req,timeout=45) as r:
                    if r.status!=206 or r.headers.get('Content-Range')!=f'bytes {start+n}-{stop-1}/{size}':raise ValueError('Range mismatch')
                    with path.open('ab') as f:
                        while data:=r.read(65536):f.write(data)
                if path.stat().st_size==stop-start:return path
            except OSError:
                time.sleep(i+1)
        raise RuntimeError(f'Could not fetch bytes at {start}')
    with ThreadPoolExecutor(5) as pool:
        tmp=folder/'sam.assembled'
        with tmp.open('wb') as dst:
            for path in pool.map(part,range(0,size,step)):
                dst.write(path.read_bytes())
                print('Downloaded',dst.tell(),flush=True)
    if not valid(tmp):raise ValueError('SAM 2.1 checksum mismatch')
    tmp.replace(folder/'model.safetensors')
    for i in range(0,size,step):(folder/f'sam-{i}.part').unlink()

def install():
    folder.mkdir(exist_ok=True)
    for name in ['config.json','preprocessor_config.json','processor_config.json','model.safetensors']:
        dest=folder/name
        if name.endswith('.safetensors'):
            if not valid(dest):download_weights()
            continue
        tmp=dest.with_suffix('.partial')
        subprocess.run(['curl.exe','--fail','--silent','--show-error','--location','--retry','4','--retry-all-errors','--max-time','200','--connect-timeout','15','-o',str(tmp),url+name],check=True)
        if name.endswith('.json'):json.loads(tmp.read_bytes())
        elif not valid(tmp):raise ValueError('SAM 2.1 weights do not match pinned checksum')
        tmp.replace(dest)
        print('Verified',name,flush=True)

if __name__=='__main__':install()
