import {serveAI,settings,stateForGateway} from './ai-runtime.mjs'

// One row across every isolate. No visitor identifiers or design content in D1.
const reserve=`INSERT INTO assistant_usage (id,day,calls,total,stopped)
 VALUES (1,?,1,1,0)
 ON CONFLICT(id) DO UPDATE SET day=excluded.day,
 calls=CASE WHEN day=excluded.day THEN calls+1 ELSE 1 END,total=total+1
 WHERE stopped=0 AND total < ? AND (day < excluded.day OR (day=excluded.day AND calls < ?))
 RETURNING total`

function usage(db,limit,total,expires){
 const today=()=>new Date().toISOString().slice(0,10)
 return {
  async ready(){
   if(Date.now()>=expires)return false
   const row=await db.prepare('SELECT stopped,total,day,calls FROM assistant_usage WHERE id=1').first()
   return !row||(!row.stopped&&row.total<total&&(row.day<today()||row.day===today()&&row.calls<limit))
  },
  async take(){
   if(Date.now()>=expires)return false
   return !!await db.prepare(reserve).bind(today(),total,limit).first()
  },
  async stop(){await db.prepare('UPDATE assistant_usage SET stopped=1 WHERE id=1').run()}
 }
}

export function createWorker(upstream){
 const state=stateForGateway()
 return {async fetch(request,env){
  const config=settings(env)
  const expires=Date.parse(env.WEAVEME_AI_STOP_AT)
  const total=Number(env.WEAVEME_AI_TOTAL_LIMIT)
  const valid=env.DB&&Number.isSafeInteger(total)&&total>0&&total<=99999&&Date.now()<expires
  const budget=valid?usage(env.DB,config.limit,total,expires):null
  const visitor=request.headers.get('CF-Connecting-IP')||'shared'
  try{return await serveAI(request,{config,budget,state,visitor,upstream})}
  catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
 }}
}

export default createWorker()
