import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createWorker} from './ai-worker.mjs'

const origin='https://studio.weaveme.example'
const endpoint='https://service.weaveme.example/ai/assistant'
function setup(t,respond){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync(new URL('./migrations/0000_assistant_usage.sql',import.meta.url),'utf8'))
 t.after(()=>db.close())
 const DB={prepare(sql){
  const stmt=db.prepare(sql)
  let args=[]
  return {bind(...values){args=values;return this},async first(){return stmt.get(...args)??null},async run(){stmt.run(...args)}}
 }}
 const env={DB,WEAVEME_SITE_ORIGIN:origin,DASHSCOPE_API_KEY:'test-only',WEAVEME_AI_ENABLED:'1',
  WEAVEME_AI_DAILY_LIMIT:'3',WEAVEME_AI_TOTAL_LIMIT:'4',WEAVEME_AI_STOP_AT:'2099-01-01T00:00:00Z'}
 let count=0
 const instance=()=>createWorker(async(url,init)=>{
  count++
  assert.equal(JSON.parse(init.body).model,'qwen4-max')
  return respond?respond():Response.json({choices:[{finish_reason:'stop',message:{content:'金色点缀。'}}]})
 })
 const status=async()=> (await instance().fetch(new Request(endpoint+'/status'),env)).json()
 const send=(site=origin)=>instance().fetch(new Request(endpoint,{method:'POST',headers:{origin:site,
  'x-weaveme-consent':'bailian-v1','content-type':'application/json'},
  body:JSON.stringify({name:'advice',question:'墨绿配色',current:null})}),env)
 return {send,status,env,db,calls:()=>count}
}

test('separate workers share daily and lifetime counters with no prompt or address storage',async t=>{
 const {send,status,db,calls}=setup(t)
 assert.deepEqual(await status(),{enabled:true})
 assert.equal((await send('https://foreign.example')).status,403)
 const results=await Promise.all(Array.from({length:6},()=>send()))
 assert.deepEqual(results.map(r=>r.status).sort(),[200,200,200,429,429,429])
 assert.equal(results[0].headers.get('access-control-allow-origin'),origin)
 assert.deepEqual(await status(),{enabled:false})
 db.exec("UPDATE assistant_usage SET day='2000-01-01'")
 assert.equal((await send()).status,200)
 assert.equal((await send()).status,429)
 assert.equal(calls(),4)
 const row=db.prepare('SELECT * FROM assistant_usage').get()
 assert.deepEqual({...row},{id:1,day:new Date().toISOString().slice(0,10),calls:1,total:4,stopped:0})
})

test('official mirrors require opt-in and share the main site quota',async t=>{
 const {send,env,calls}=setup(t)
 const pages='https://design.example.github.io',desktop='http://127.0.0.1:7835'
 const mirror='https://design.github.io'
 for(const site of [mirror,desktop])assert.equal((await send(site)).status,403)
 env.WEAVEME_AI_DESKTOP='1'
 env.WEAVEME_AI_PAGES_ORIGIN=pages
 assert.equal((await send(pages)).status,403)
 env.WEAVEME_AI_PAGES_ORIGIN=mirror
 for(const site of ['null','http://localhost:7835','http://127.0.0.1:7834',mirror+'.example.com','https://other.github.io']){
  const res=await send(site)
  assert.equal(res.status,403)
  assert.equal(res.headers.has('access-control-allow-origin'),false)
 }
 for(const site of [origin,mirror,desktop]){
  const res=await send(site)
  assert.equal(res.status,200)
  assert.equal(res.headers.get('access-control-allow-origin'),site)
 }
 assert.equal((await send(origin)).status,429)
 assert.equal(calls(),3)
})

test('the free-tier stop signal persists across isolates',async t=>{
 const {send,status,calls}=setup(t,()=>Response.json({error:{code:'AllocationQuota.FreeTierOnly'}},{status:403}))
 assert.equal((await send()).status,429)
 assert.deepEqual(await status(),{enabled:false})
 assert.equal((await send()).status,429)
 assert.equal(calls(),1)
})

test('missing storage, key, expiry, switch or limits never dispatches',async t=>{
 const {send,status,env,calls}=setup(t)
 for(const key of Object.keys(env)){
  const prev=env[key]
  delete env[key]
  assert.deepEqual(await status(),{enabled:false})
  assert.ok([403,503].includes((await send()).status))
  env[key]=prev
 }
 env.WEAVEME_AI_STOP_AT='2000-01-01T00:00:00Z'
 assert.equal((await send()).status,503)
 env.WEAVEME_AI_STOP_AT='2099-01-01T00:00:00Z'
 env.DB={prepare(){throw Error('storage unavailable')}}
 assert.equal((await send()).status,503)
 assert.equal(calls(),0)
})
