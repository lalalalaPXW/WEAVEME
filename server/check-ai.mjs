import assert from 'node:assert/strict'
import {test} from 'node:test'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gateway} from './ai-gateway.mjs'

const origin='https://studio.weaveme.example'
const defaults={WEAVEME_SITE_ORIGIN:origin,WEAVEME_AI_ENABLED:'1',WEAVEME_AI_DAILY_LIMIT:'30',DASHSCOPE_API_KEY:'test-only'}
const advice={name:'advice',question:'墨绿怎样配色？',current:null}
const metal={metal:'#eeddaa',gem:'#007755',cut:'水滴'}
const ring={...metal,kind:'戒指',weight:'纤细'}
const layer={color:'#111111',accent:'#ffffff',size:'保持',density:'保持'}
const cape={shape:'披风',lapel:'翻领',fabric:'粗花呢',trim:'流苏',direction:'偏左',volume:'大摆',length:'长',base:'#445566',lining:'#778899',accent:'#112233'}
const reply=(message,finish_reason='stop')=>Response.json({choices:[{message,finish_reason}]})
const tool=(name,args)=>({type:'function',function:{name,arguments:JSON.stringify(args)}})

// Always inject the upstream transport. Never consult the operator's environment.
async function run(options,verify){
 const requests=[]
 const server=gateway({env:{...defaults,...options.env},timeout:options.timeout,filename:options.filename??':memory:',
  upstream:async(url,init)=>{
   requests.push({url,headers:init.headers,body:JSON.parse(init.body),redirect:init.redirect})
   return options.respond?options.respond(init):reply({content:'配一点金色。'})
  }})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/ai/assistant'
 const post=(body=advice,headers={})=>fetch(url,{method:'POST',headers:{origin,
  'content-type':'application/json','x-weaveme-consent':'bailian-v1',...headers},body:JSON.stringify(body)})
 try{await verify({requests,url,post})}
 finally{await new Promise(resolve=>server.close(resolve))}
}

test('requires an explicit switch, origin, key and positive finite daily limit',async()=>{
 for(const env of [{WEAVEME_AI_ENABLED:undefined},{DASHSCOPE_API_KEY:''},{WEAVEME_SITE_ORIGIN:'*'},
  {WEAVEME_AI_DAILY_LIMIT:'0'},{WEAVEME_AI_DAILY_LIMIT:undefined},{WEAVEME_AI_DAILY_LIMIT:'-1'}]){
  await run({env},async({post,url,requests})=>{
   assert.deepEqual(await (await fetch(url+'/status')).json(),{enabled:false})
   assert.equal((await post()).status,env.WEAVEME_SITE_ORIGIN?403:503)
   assert.equal(requests.length,0)
  })
 }
})

test('pins the Beijing workspace on the server and never falls back to another endpoint',async()=>{
 for(const id of ['ws-example123','llm-example123']){
  await run({env:{WEAVEME_AI_WORKSPACE_ID:id},respond:()=>new Response(null,{status:403})},async({post,requests})=>{
   assert.equal((await post({...advice,workspace:'ws-other'})).status,400)
   assert.equal((await post()).status,502)
   assert.equal(requests.length,1)
   assert.equal(requests[0].url,'https://'+id+'.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions')
   assert.equal(requests[0].redirect,'error')
  })
 }
})

test('invalid workspace configuration disables all inference',async()=>{
 for(const id of ['ws-','ws-example.invalid','ws-x@other','ws-a/path','https://other.example','ws-'+'a'.repeat(61)]){
  await run({env:{WEAVEME_AI_WORKSPACE_ID:id}},async({url,post,requests})=>{
   assert.deepEqual(await (await fetch(url+'/status')).json(),{enabled:false})
   assert.equal((await post()).status,503)
   assert.equal(requests.length,0)
  })
 }
})

test('allows one website, explicit consent and only the expected fields',()=>run({},async({requests,post,url})=>{
 const preflight=await fetch(url,{method:'OPTIONS',headers:{origin}})
 assert.equal(preflight.status,204)
 assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
 assert.deepEqual(await (await fetch(url+'/status',{headers:{origin}})).json(),{enabled:true})
 const foreign=await post(advice,{origin:origin+'.invalid'})
 assert.equal(foreign.status,403)
 assert.equal(foreign.headers.has('access-control-allow-origin'),false)
 assert.equal((await post(advice,{'x-weaveme-consent':''})).status,403)
 assert.equal((await post(advice,{'content-type':'text/plain'})).status,415)
 assert.equal((await post({...advice,question:'长'.repeat(3000)})).status,413)
 for(const extra of [{name:'other'},{model:'qwen-plus'},{question:' '},{question:'x'.repeat(801)},{history:[]},{photo:'x'},{url:'x'},
  {current:metal},{name:'edit_jewel',current:{...metal,notes:'x'}},{name:'style_layer',current:{...layer,size:'加长'}}])
  assert.equal((await post({...advice,...extra})).status,400)
 assert.equal(requests.length,0)
}))

test('advice sends no project context, sends credentials only upstream and returns plain text',()=>run({},async({post,requests})=>{
 const result=await post()
 assert.deepEqual(await result.json(),{text:'配一点金色。'})
 assert.equal(requests.length,1)
 const {url,headers,body,redirect}=requests[0]
 assert.equal(url,'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
 assert.equal(headers.Authorization,'Bearer test-only')
 assert.equal(redirect,'error')
 assert.equal(body.tools,undefined)
 assert.equal(body.enable_thinking,false)
 assert.equal(body.model,'qwen4-max')
 assert.equal(body.max_completion_tokens,768)
 assert.deepEqual(JSON.parse(body.messages[1].content),{question:advice.question,current:null})
}))

test('each operation exposes only its selected function and validates the response',async()=>{
 for(const [name,current,args] of [['design_jewel',null,ring],['edit_jewel',metal,metal],['build_garment',null,cape],['style_layer',layer,layer]]){
  await run({respond:()=>reply({tool_calls:[tool(name,args)]},'tool_calls')},async({post,requests})=>{
   const result=await post({name,question:'测试设计',current})
   assert.equal(result.status,200)
   assert.deepEqual(await result.json(),{name,arguments:args})
   const {body}=requests[0]
   assert.equal(body.model,'qwen4-max')
   assert.equal(body.enable_thinking,false)
   assert.equal(body.max_completion_tokens,512)
   assert.equal(body.tools.length,1)
   assert.equal(body.tool_choice.function.name,name)
   const fn=body.tools[0].function
   assert.equal(fn.name,name)
   assert.equal(fn.parameters.additionalProperties,false)
   assert.deepEqual(fn.parameters.required.sort(),Object.keys(args).sort())
   assert.deepEqual(JSON.parse(body.messages[1].content).current,current)
  })
 }
})

test('rejects missing, extra, mismatched, malformed and truncated calls',async()=>{
 const good=tool('design_jewel',ring)
 for(const calls of [[],[good,good],[tool('edit_jewel',metal)],[tool('design_jewel',{...ring,metal:'red'})],
  [tool('design_jewel',{...ring,text:'untrusted'})],[{type:'function',function:{name:'design_jewel',arguments:'{'}}]]){
  await run({respond:()=>reply({tool_calls:calls})},async({post})=>{
   assert.equal((await post({...advice,name:'design_jewel'})).status,422)
  })
 }
 await run({respond:()=>reply({content:'incomplete'},'length')},async({post})=>assert.equal((await post()).status,422))
})

test('free-tier exhaustion stops advice and tools without retries or switching models',async()=>{
 for(const error of [{code:'AllocationQuota.FreeTierOnly'},{error:{code:'AllocationQuota.FreeTierOnly'}}]){
  await run({respond:()=>Response.json(error,{status:403})},async({post,url,requests})=>{
   const res=await post()
   assert.equal(res.status,429)
   assert.equal(await res.text(),'')
   assert.deepEqual(await (await fetch(url+'/status')).json(),{enabled:false})
   assert.equal((await post({...advice,name:'design_jewel'})).status,429)
   assert.equal(requests.length,1)
   assert.equal(requests[0].body.model,'qwen4-max')
  })
 }
})

test('the gateway masks errors and never retries a timeout',async()=>{
 for(const [respond,status] of [[()=>new Response('test-only',{status:401}),502],[()=>new Response('test-only',{status:429}),429],
  [()=>new Response('test-only',{status:403}),502],
  [({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('timeout')))),504]]){
  await run({respond,timeout:25},async({post,requests})=>{
   const r=await post()
   assert.equal(r.status,status)
   assert.equal(await r.text(),'')
   assert.equal(requests.length,1)
  })
 }
})

test('global daily reservations survive errors, concurrent requests and restart without storing prompts',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'weaveme-gateway-'))
 const filename=join(dir,'quota.sqlite')
 const options={filename,env:{WEAVEME_AI_DAILY_LIMIT:'1'},respond:()=>new Response(null,{status:503})}
 try{
  await run(options,async({post,requests})=>{
   const replies=await Promise.all([post(),post(),post()])
   assert.deepEqual(replies.map(r=>r.status).sort(),[429,429,502])
   assert.equal(requests.length,1)
  })
  await run(options,async({post,requests})=>{
   assert.equal((await post()).status,429)
   assert.equal(requests.length,0)
  })
  const bytes=readFileSync(filename)
  for(const term of [advice.question,'test-only','127.0.0.1'])assert.equal(bytes.includes(term),false)
 }finally{rmSync(filename,{force:true});rmdirSync(dir)}
})

test('limits burst requests independently of client-supplied forwarding headers',()=>run({},async({requests,post})=>{
 for(let i=0;i<7;i++){
  const result=await post(advice,{'x-real-ip':'192.0.2.'+(i+1)})
  assert.equal(result.status,i<6?200:429)
 }
 assert.equal(requests.length,6)
}))
