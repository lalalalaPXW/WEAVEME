import {z} from 'zod'
import {actions,cloudAnswer,cloudInput,contract,parameters,publicOrigin} from '../src/contracts/assistant.ts'

const path='/ai/assistant'
const maxBytes=8192

// The operator may pin a Beijing workspace. Never take a provider URL from visitors.
function completionEndpoint(workspace){
 let host='dashscope.aliyuncs.com'
 if(workspace!==undefined&&workspace!==''){
  if(typeof workspace!=='string'||workspace.length>63||!/^(?:ws|llm)-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(workspace))return
  host=workspace+'.cn-beijing.maas.aliyuncs.com'
 }
 return 'https://'+host+'/compatible-mode/v1/chat/completions'
}

function completion({name,question,current}){
 const advice=name==='advice'
 const system='你是织我的服装与首饰设计助手小梭。'+(advice
  ? '仅回答服装、面料、配色和首饰设计问题。用简短中文给出可操作的建议，不要声称已修改作品。'
  : '只调用所选设计工具一次。按要求生成可编辑参数，未要求更改的参数保持原值。颜色写成 #RRGGBB。')
 // Free-tier protection is model-specific. Never retry on a different model.
 const body={model:'qwen4-max',enable_thinking:false,stream:false,max_completion_tokens:advice?768:512,
  messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({question,current})}]}
 if(!advice){
  const schema=z.toJSONSchema(parameters[name],{target:'draft-7'})
  delete schema.$schema
  body.tools=[{type:'function',function:{name,description:actions[name],parameters:schema}}]
  body.tool_choice={type:'function',function:{name}}
 }
 return body
}

function parseReply(name,payload){
 const choice=payload.choices?.[0]
 const message=choice?.message
 if(name==='advice'){
  if(choice?.finish_reason!=='stop'||message?.tool_calls?.length)return
  return cloudAnswer.parse({text:message.content})
 }
 const calls=message?.tool_calls
 if(!['tool_calls','stop'].includes(choice?.finish_reason)||!Array.isArray(calls)||calls.length!==1)return
 const call=calls[0]
 if(call.type!=='function'||call.function.name!==name||typeof call.function.arguments!=='string')return
 return contract.parse({name,arguments:JSON.parse(call.function.arguments)})
}

export function settings(env){
 const endpoint=completionEndpoint(env.WEAVEME_AI_WORKSPACE_ID)
 const origin=publicOrigin(env.WEAVEME_SITE_ORIGIN)
 const origins=new Set()
 if(origin){
  origins.add(origin)
  const pages=publicOrigin(env.WEAVEME_AI_PAGES_ORIGIN)
  if(pages&&/^https:\/\/[a-z0-9-]+\.github\.io$/.test(pages))origins.add(pages)
  if(env.WEAVEME_AI_DESKTOP==='1')origins.add('http://127.0.0.1:7835')
 }
 const key=env.DASHSCOPE_API_KEY
 const limit=env.WEAVEME_AI_DAILY_LIMIT
 const enabled=Boolean(endpoint&&origin&&env.WEAVEME_AI_ENABLED==='1'&&key&&/^\S+$/.test(key)&&/^[1-9]\d{0,4}$/.test(limit))
 return {endpoint,origins,key,enabled,limit:Number(limit)}
}

export function stateForGateway(){
 return {pending:0,exhausted:false,minute:-1,visitors:new Map()}
}

function allowVisitor(state,visitor){
 const minute=Math.floor(Date.now()/60000)
 if(minute!==state.minute){state.visitors.clear();state.minute=minute}
 const count=state.visitors.get(visitor)??0
 if(count>=6||state.visitors.size>4096)return false
 state.visitors.set(visitor,count+1)
 return true
}

// The Node and Worker adapters supply only the trusted client address and storage.
export async function serveAI(req,{config,state,budget,visitor,upstream=fetch,timeout=30000}){
 const {origins,endpoint,key,enabled}=config
 const headers=new Headers({'Cache-Control':'no-store','Vary':'Origin','Content-Type':'application/json; charset=utf-8'})
 const send=(status,body)=>new Response(body===undefined?null:JSON.stringify(body),{status,headers})
 const url=new URL(req.url)
 const status=url.pathname===path+'/status'
 if(url.search||!status&&url.pathname!==path)return send(404)
 const from=req.headers.get('origin')
 if(from===null?!status:!origins.has(from))return send(403)
 if(from)headers.set('Access-Control-Allow-Origin',from)
 if(req.method==='OPTIONS'){
  headers.set('Access-Control-Allow-Methods',status?'GET':'POST')
  headers.set('Access-Control-Allow-Headers','Content-Type, X-Weaveme-Consent')
  return send(204)
 }
 if(status){
  if(req.method!=='GET')return send(405)
  const available=enabled&&!!budget&&!state.exhausted&&(!budget.ready||await budget.ready())
  return send(200,{enabled:available})
 }
 if(req.method!=='POST')return send(405)
 if(!enabled||!budget)return send(503)
 if(req.headers.get('x-weaveme-consent')!=='bailian-v1')return send(403)
 if(state.exhausted)return send(429)
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')??''))return send(415)
 if(Number(req.headers.get('content-length'))>maxBytes)return send(413)
 if(!req.body)return send(400)
 const bytes=new Uint8Array(maxBytes)
 let size=0
 for await(const chunk of req.body){
  if(size+chunk.length>maxBytes)return send(413)
  bytes.set(chunk,size)
  size+=chunk.length
 }
 let input
 try{input=cloudInput.parse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size))))}
 catch{return send(400)}
 if(state.exhausted||state.pending>=4||!allowVisitor(state,visitor))return send(429)
 state.pending++
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),timeout)
 const cancel=()=>controller.abort()
 if(req.signal.aborted)cancel()
 else req.signal.addEventListener('abort',cancel,{once:true})
 const signal=controller.signal
 try{
   let reserved
   try{reserved=await budget.take()}catch{return send(503)}
   if(!reserved||state.exhausted)return send(429)
   if(signal.aborted)return send(504)
   const response=await upstream(endpoint,{method:'POST',redirect:'error',signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(completion(input))})
   if(!response.ok){
    if(response.status===403){
     const detail=await response.json().catch(()=>null)
     if((detail?.error?.code??detail?.code)==='AllocationQuota.FreeTierOnly'){
      state.exhausted=true
      await budget.stop?.()
      return send(429)
     }
     return send(502)
    }
    await response.body?.cancel()
    return send(response.status===429?429:502)
   }
   let output
   try{output=parseReply(input.name,await response.json())}
   catch{return send(signal.aborted?504:422)}
   if(!output)return send(422)
   return send(200,output)
 }catch{return send(signal.aborted?504:502)}
 finally{
  req.signal.removeEventListener('abort',cancel)
  state.pending--
  clearTimeout(timer)
 }
}
