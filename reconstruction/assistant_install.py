"""Download Qwen data only. Reuse the local resumable weight fetcher."""
from concurrent.futures import ThreadPoolExecutor
import subprocess
import fetch_fit as fetcher

revision='70d244cc86ccca08cf5af4e1e306ecf908b1ad5e'
base=f'https://huggingface.co/Qwen/Qwen3-1.7B/resolve/{revision}/'
folder=fetcher.HERE/'assistant-model'
sizes={'LICENSE':11343,'config.json':726,'generation_config.json':239,
       'tokenizer_config.json':9732,'model.safetensors.index.json':25605}
def config(name):
    path=folder/name
    subprocess.run(['curl.exe','-fsSL','--retry','4','--max-time','90',base+name,'-o',str(path)],check=True)
    if path.stat().st_size!=sizes[name]:raise ValueError(name)

if __name__=='__main__':
    folder.mkdir(exist_ok=True)
    fetcher.ROOT=folder
    fetcher.url_for=lambda name:base+name
    fetcher.SOURCES={
        'tokenizer.json':(11422654,'aeb13307a71acd8fe81861d94ad54ab689df773318809eed3cbe794b4492dae4'),
        'model-00001-of-00002.safetensors':(3441185608,'169ad53ec313c3a34b06c0809216e4fc072cce444a5d4ff2b59690d064130ed5'),
        'model-00002-of-00002.safetensors':(622329984,'912becff8d60672aa8628ef08c05898d9adf17c2ad4ae3caf99b065622fdeff9')}
    with ThreadPoolExecutor(4) as pool:list(pool.map(config,[n for n in sizes if not (folder/n).is_file() or (folder/n).stat().st_size!=sizes[n]]))
    def resume(name):
        for attempt in range(4):
            try:
                return fetcher.fetch(name,jobs=16 if '00001' in name else 4,reverse=attempt%2==1)
            except RuntimeError:
                if attempt==3:raise
    with ThreadPoolExecutor(3) as pool:list(pool.map(resume,fetcher.SOURCES))
