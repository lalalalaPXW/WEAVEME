import json, sys, subprocess, os
from pathlib import Path

ROOT=Path(__file__).resolve().parent
default_python=ROOT/('fit-env/Scripts/python.exe' if sys.platform=='win32' else 'fit-env/bin/python')
fit_python=Path(os.environ.get('WEAVEME_FIT_PYTHON') or default_python).resolve()
LIMITS={'question':800,'history':900,'project':1200,'reference':900}
def assistant(path,data):
    if path=='/advice':
        try: body=json.loads(data)
        except (ValueError,RecursionError):return 400,b''
        if not isinstance(body,dict) or body.pop('user_consent_upload',None) is not True:return 403,b''
        if 'tool' in body and body.pop('tool') not in ('palette','brief','garment','paper','engine','rails'):return 400,b''
        if (set(body)!=set(LIMITS) or any(not isinstance(body[k],str) or len(body[k])>size for k,size in LIMITS.items())
            or not body['question'].strip()):return 400,b''
        if not all((ROOT/'assistant-model'/file).is_file() for file in
                   ('tokenizer.json','model-00001-of-00002.safetensors','model-00002-of-00002.safetensors')):return 503,b''
        cmd=[str(fit_python),'-I',str(ROOT/'advice_worker.py')]
    elif path=='/voice':
        if not 6400<=len(data)<=960000 or len(data)%2:return 400,b''
        cmd=[sys.executable,'-P',str(ROOT/'voice_worker.py')]
    else:return 404,b''
    try:
        run=subprocess.run(cmd,cwd=ROOT,input=data,stdout=subprocess.PIPE,timeout=150 if path=='/advice' else 45)
        if run.returncode:return 503,b''
        result=json.loads(run.stdout)
        if not isinstance(result,dict) or not isinstance(result.get('text'),str) or not result['text'].strip():return 422,b''
        return 200,json.dumps({'text':result['text'][:1600]}).encode()
    except subprocess.TimeoutExpired:return 504,b''
    except (OSError,ValueError):return 503,b''
