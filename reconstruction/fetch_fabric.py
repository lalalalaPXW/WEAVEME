"""Optional FabricDiffusion checkpoints, downloaded only by explicit CLI invocation.
Data files pinned to revisions in the author's public repositories. Never imports remote code.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import argparse
import hashlib
import shutil
import subprocess
import time

HERE=Path(__file__).resolve().parent
ROOT=HERE/'fabric-models'
MODELS={'texture': ('6aaac0426986e4e5927c879cb6850becde6d3af6',
             {'feature_extractor/preprocessor_config.json': (780, 'c7f2d86b29c96c6db8ae37b12cc51af1b9c7d195'),
              'model_index.json': (715, '0292b38b850a05dcd28aff93acc858d7b3f99da5'),
              'scheduler/scheduler_config.json': (633, '1f04630f07bb57e3d04998087fabc7c7df9aed93'),
              'text_encoder/config.json': (672, 'c0dee53164d7de6989e8e20fcf4392c37a6b072b'),
              'text_encoder/model.safetensors': (246144152, '660c6f5b1abae9dc498ac2d21e1347d2abdb0cf6c0c0c8576cd796491d9a6cdd'),
              'tokenizer/merges.txt': (524619, '76e821f1b6f0a9709293c3b6b51ed90980b3166b'),
              'tokenizer/special_tokens_map.json': (585, 'b5018cd2c0d0f31e08ba78d639e05736101ca08a'),
              'tokenizer/tokenizer_config.json': (704, '1bf819b6621086dc92428e2c9c8bbab39211fd55'),
              'tokenizer/vocab.json': (1059962, '469be27c5c010538f845f518c4f5e8574c78f7c8'),
              'unet/config.json': (1883, 'fa75a95d36f420edbaef9adc0fa6dd360c32a8fa'),
              'unet/diffusion_pytorch_model.safetensors': (1719148344,
                                                           'cd12284963d4d752e6f4a39eb2ba6120c86b9375f69a1264ecdc1801de7f9025'),
              'vae/config.json': (751, '79e11ae2bcb8a5a0f6a9c36a5d0c4936ba53f2a5'),
              'vae/diffusion_pytorch_model.safetensors': (167335342,
                                                          '4fbcf0ebe55a0984f5a5e00d8c4521d52359af7229bb4d81890039d2aa16dd7c')}),
 'print': ('4f0ca6f3fb1b1a947283d0bf5eddbb36ad3eb924',
           {'feature_extractor/preprocessor_config.json': (780, 'c7f2d86b29c96c6db8ae37b12cc51af1b9c7d195'),
            'model_index.json': (713, '43f2e7233d3170cc16f2a880d06e81f2ffa14f3a'),
            'scheduler/scheduler_config.json': (633, '1f04630f07bb57e3d04998087fabc7c7df9aed93'),
            'text_encoder/config.json': (670, '5bcca425507ccadac52a0df45ecac7cf2d5a9baf'),
            'text_encoder/model.safetensors': (246144152, '660c6f5b1abae9dc498ac2d21e1347d2abdb0cf6c0c0c8576cd796491d9a6cdd'),
            'tokenizer/merges.txt': (524619, '76e821f1b6f0a9709293c3b6b51ed90980b3166b'),
            'tokenizer/special_tokens_map.json': (585, 'b5018cd2c0d0f31e08ba78d639e05736101ca08a'),
            'tokenizer/tokenizer_config.json': (704, '1bf819b6621086dc92428e2c9c8bbab39211fd55'),
            'tokenizer/vocab.json': (1059962, '469be27c5c010538f845f518c4f5e8574c78f7c8'),
            'unet/config.json': (1881, '9d3698f956d2780c653672c36b3b2ac10eedefff'),
            'unet/diffusion_pytorch_model.safetensors': (1719148344, '3462ff128f9ae210a6457132525a162290daabd1e6e1d409dd3627ada8c95f65'),
            'vae/config.json': (749, '12398254ae7d1a466f2fe5323f97e159d07b472b'),
            'vae/diffusion_pytorch_model.safetensors': (167335342, '4fbcf0ebe55a0984f5a5e00d8c4521d52359af7229bb4d81890039d2aa16dd7c')})}
def valid(path,info):
    size,digest=info
    if not path.is_file() or path.stat().st_size!=size:return False
    if len(digest)==40:
        return hashlib.sha1(b'blob '+str(size).encode()+bytes([0])+path.read_bytes()).hexdigest()==digest
    with path.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()==digest


def fetch_block(url,path,start,stop,partial):
    size=stop-start
    if path.is_file() and path.stat().st_size==size:return
    # A failed TLS handshake must not truncate earlier successful ranges.
    tmp=path.with_name(path.name+'.resume')
    tail=path.with_name(path.name+'.transfer')
    for trial in range(20):
        done=tmp.stat().st_size if partial and tmp.is_file() else 0
        cmd=['curl.exe','-q','-fsSL','--proto','=https','--connect-timeout','18',
             '--max-time','600','--speed-limit','8192','--speed-time','55']
        if partial:cmd+=['--range',f'{start+done}-{stop-1}']
        result=subprocess.run([*cmd,url,'-o',str(tail),'-w','%{http_code}'],stdout=subprocess.PIPE)
        if partial and result.stdout==b'206' and tail.is_file() and 0<tail.stat().st_size<=size-done:
            with tmp.open('ab') as target, tail.open('rb') as stream:
                shutil.copyfileobj(stream,target)
            tail.unlink()
            if tmp.stat().st_size==size:
                tmp.replace(path)
                return
        elif not partial and not result.returncode and result.stdout==b'200' and tail.stat().st_size==size:
            tail.replace(path)
            return
        else:
            time.sleep(min(10,1+trial))
    raise RuntimeError('Incomplete transfer: '+path.name)


def install(task,workers=6):
    revision,files=MODELS[task]
    base=f'https://huggingface.co/Yuanhao-Harry-Wang/fabric-diffusion-{task}/resolve/{revision}/'
    def file(name):
        info=files[name]
        out=ROOT/task/name
        if valid(out,info):return
        out.parent.mkdir(exist_ok=True,parents=True)
        if out.exists():raise ValueError('Unverified existing file: '+str(out))
        tmp=out.with_name(out.name+'.assembly')
        options=[ROOT/other/name for other in MODELS if other!=task]
        if name.startswith('vae/'):options.append(HERE/'fit-models/vae/diffusion_pytorch_model.fp16.safetensors')
        existing=next((v for v in options if valid(v,info)),None)
        parts=[]
        if valid(tmp,info):
            tmp.replace(out)
            return
        if existing:
            shutil.copyfile(existing,tmp)
        elif info[0]<4000000:
            fetch_block(base+name,tmp,0,info[0],False)
        else:
            step=16*1024**2
            starts=list(range(0,info[0],step))
            parts=[out.with_name(out.name+f'.{s}.part') for s in starts]
            def transfer(i):
                start=starts[i]
                fetch_block(base+name,parts[i],start,min(info[0],start+step),True)
            with ThreadPoolExecutor(workers) as pool:
                for i,_ in enumerate(pool.map(transfer,range(len(parts)))):
                    if i%5==0:print(task,name,i+1,'/',len(parts),flush=True)
            with tmp.open('wb') as target:
                for part in parts:
                    with part.open('rb') as f:shutil.copyfileobj(f,target)
        if not valid(tmp,info):raise ValueError('Digest mismatch: '+str(out))
        tmp.replace(out)
        for part in parts:part.unlink()
        print('Verified',task,name,flush=True)
    with ThreadPoolExecutor(min(5,workers)) as pool:
        list(pool.map(file,[name for name,info in files.items() if info[0]<4000000]))
    for name,info in files.items():
        if info[0]>=4000000:file(name)


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('task',choices=['texture','print','both'])
    cli.add_argument('--workers',type=int,choices=range(1,9),default=6)
    args=cli.parse_args()
    for task in MODELS if args.task=='both' else [args.task]:install(task,args.workers)
