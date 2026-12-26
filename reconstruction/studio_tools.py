"""Local model adapters. Expose only one predefined design function per request."""
import http.client
import json
import re
import subprocess
from assistant_api import ROOT, fit_python
from atelier import ENUMS
PORTS={'lmstudio':1234,'ollama':11434}
JEWELS=['戒指','吊坠','胸针','项链','耳钉','耳坠']
def choice(values,description=''):
    return {'type':'string','enum':list(values),'description':description}
def color(name):
    return {'type':'string','pattern':'^#[0-9A-Fa-f]{6}$','description':name+'，例如 #165948'}
TOOLS={
    'build_garment':('制作整件新衣服，生成衣身、叠层、衣领和装饰。',
        {**{k:choice(v) for k,v in ENUMS.items()},'base':color('衣身'),'lining':color('里襟和流苏'),'accent':color('领饰')}),
    'design_jewel':('创建一件带有主石的独立首饰，金属和宝石各用一个色号。',
        {'kind':choice(JEWELS),'metal':color('金属色'),'gem':color('主石色'),'cut':choice(['圆形','菱形','水滴'],'主石形状'),
         'weight':choice(['纤细','适中','厚实'],'金属粗细')}),
    'edit_jewel':('修改选中首饰的金属色、宝石色或切形，未指定的项目保留原值。',
        {'metal':color('金属色'),'gem':color('主石色'),'cut':choice(['圆形','菱形','水滴'])}),
    'style_layer':('修改选中叠层的配色、疏密和宽度。未指定的色号保留原值。',
        {'color':color('主色'),'accent':color('辅色'),'size':choice(['保持','加长','缩短'],'穗长或饰边宽'),
         'density':choice(['保持','加密','稀疏'])})
}
def schema(name):
    desc,props=TOOLS[name]
    return {'type':'function','function':{'name':name,'description':desc,'parameters':{
        'type':'object','properties':props,'required':list(props),'additionalProperties':False}}}

def valid_args(name,args):
    props=TOOLS[name][1]
    return isinstance(args,dict) and set(args)==set(props) and all(isinstance(v,str) and (
        v in props[k]['enum'] if 'enum' in props[k] else re.fullmatch(props[k]['pattern'],v)) for k,v in args.items())

def complete(provider,model,messages,tool):
    if provider=='builtin':
        payload=dict(question=messages[1]['content'],project='',reference='',history='',tool='studio',
                     studioSystem=messages[0]['content'],studioTools=[tool])
        job=subprocess.run([str(fit_python),'-I',str(ROOT/'advice_worker.py')],cwd=ROOT,
                           input=json.dumps(payload).encode(),stdout=subprocess.PIPE,timeout=150)
        if job.returncode:raise OSError('Local worker unavailable')
        text=json.loads(job.stdout)['text'].strip()
        if text.startswith('<tool_call>') and text.endswith('</tool_call>'):
            text=text[len('<tool_call>'):-len('</tool_call>')]
        return json.loads(text)
    # Fixed loopback ports, no proxy, redirects, secrets, remote URLs or supplied schemas.
    conn=http.client.HTTPConnection('127.0.0.1',PORTS[provider],timeout=145)
    try:
        body=dict(model=model,messages=messages,tools=[tool],temperature=0,stream=False,max_tokens=1024)
        conn.request('POST','/v1/chat/completions',json.dumps(body).encode(),{'Content-Type':'application/json'})
        reply=conn.getresponse()
        if reply.status!=200:raise OSError('Local provider unavailable')
        data=reply.read(65537)
        if len(data)>65536:raise ValueError('Too long')
        calls=json.loads(data)['choices'][0]['message']['tool_calls']
        if len(calls)!=1 or calls[0]['type']!='function':raise ValueError('Expected one function')
        result=calls[0]['function']
        return {'name':result['name'],'arguments':json.loads(result['arguments'])}
    finally:conn.close()

def invoke(data):
    try:
        req=json.loads(data)
        if set(req)!={'provider','model','name','question','current'}:return 400,b''
        provider,model,name,q,current=(req[k] for k in ('provider','model','name','question','current'))
        if not isinstance(q,str) or not q.strip() or len(q)>800 or name not in TOOLS:return 400,b''
        if provider=='builtin':
            if model!='':return 400,b''
        elif (provider not in PORTS or not isinstance(model,str) or
              not re.fullmatch(r'[A-Za-z0-9][\w.:-]{0,95}',model) or 'cloud' in model.lower()):return 400,b''
        if name in ('style_layer','edit_jewel'):
            if not valid_args(name,current):return 400,b''
        elif current is not None:return 400,b''
        tool=schema(name)
        system='你是织我设计师。只调用一次 '+name+'，运用所给工具完成用户的设计意图。填写所有字段，枚举值逐字照用。色号必须为 # 加六位十六进制数字。不解释，不输出代码。'
        content=('当前参数 '+json.dumps(current,ensure_ascii=False)+'。' if current else '')+'设计要求 '+q
    except (ValueError,TypeError,KeyError,RecursionError):return 400,b''
    try:
        call=complete(provider,model,[{'role':'system','content':system},{'role':'user','content':content}],tool)
        if set(call)!={'name','arguments'} or call['name']!=name or not valid_args(name,call['arguments']):
            return 422,b''
        return 200,json.dumps(call).encode()
    except (subprocess.TimeoutExpired,TimeoutError):return 504,b''
    except (OSError,http.client.HTTPException):return 503,b''
    except (ValueError,TypeError,IndexError,KeyError,AttributeError,RecursionError):return 422,b''
