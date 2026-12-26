from pathlib import Path
import subprocess,concurrent.futures,re,hashlib
root=Path(__file__).parent/'models'
root.mkdir(exist_ok=True)
def fetch(name):
 url='https://huggingface.co/dcharlot65-aurasense/triposr-onnx-web/resolve/main/'+name+'_fp16.onnx'
 meta=subprocess.check_output(['curl.exe','--retry','4','-fsSI','--max-time','40',url]).decode()
 size=int(re.search(r'(?i)x-linked-size: *(\d+)',meta)[1])
 digest=re.search(r'(?i)x-linked-etag: *"([a-f0-9]{64})"',meta)[1]
 verified=root/(name+'.verified.onnx')
 if verified.exists() and verified.stat().st_size==size and hashlib.file_digest(verified.open('rb'),'sha256').hexdigest()==digest:return
 step=8*1024*1024
 def chunk(i):
  path=root/(name+str(i)+'.part')
  end=min(i+step,size)
  if path.exists() and path.stat().st_size==end-i:return path
  for retry in range(6):
   r=subprocess.run(['curl.exe','-fsSL','--max-time','420','--range',f'{i}-{end-1}',url,'-o',str(path)])
   if not r.returncode and path.stat().st_size==end-i:return path
  raise ValueError(i)
 with concurrent.futures.ThreadPoolExecutor(6) as pool:
  paths=list(pool.map(chunk,range(0,size,step)))
 out=root/(name+'.download')
 h=hashlib.sha256()
 with out.open('wb') as f:
  for p in paths:
   data=p.read_bytes();h.update(data);f.write(data)
 if digest!=h.hexdigest():raise ValueError('hash')
 out.replace(verified)
 for p in paths:p.unlink()
 print(name,size,flush=True)
for name in ['encoder','backbone','decoder']:fetch(name)
