import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {isIP} from 'node:net'
import {Readable} from 'node:stream'
import {settings,stateForGateway,serveAI} from './ai-runtime.mjs'

// Reserve before dispatch. Timeouts and malformed replies may still be billable.
function quota(file,limit){
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY, calls INTEGER NOT NULL)')
 const reserve=db.prepare(`INSERT INTO daily(day,calls) VALUES (?,1)
  ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls < ? RETURNING calls`)
 return {
  take:()=>!!reserve.get(new Date().toISOString().slice(0,10),limit),
  close:()=>db.close()
 }
}

export function gateway({env,filename,upstream=fetch,timeout=30000}){
 const config=settings(env)
 const budget=config.enabled?quota(filename,config.limit):null
 const state=stateForGateway()
 async function handle(req,res){
  const controller=new AbortController()
  res.once('close',()=>controller.abort())
  // Trust X-Real-IP only behind a local reverse proxy that overwrites it.
  const ip=req.headers['x-real-ip']
  const visitor=env.WEAVEME_AI_TRUST_PROXY==='1'&&isIP(ip)?ip:req.socket.remoteAddress
  const request=new Request('http://localhost'+req.url,{headers:req.headers,method:req.method,
   signal:controller.signal,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})})
  const result=await serveAI(request,{config,budget,state,visitor,upstream,timeout})
  res.writeHead(result.status,Object.fromEntries(result.headers))
  res.end(await result.text())
 }
 const server=createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
  handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(503);res.end()})
 })
 server.once('close',()=>budget?.close())
 return server
}
