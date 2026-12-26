import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {workspace} from './workspace.mjs'

test('shared studio from registration to recovery and revocation',async t=>{
 const file=join(mkdtempSync(join(tmpdir(),'weaveme-test-')),'test.sqlite')
 const origin='http://127.0.0.1:7835',invite=randomUUID()
 assert.throws(()=>workspace({file,origin:'https://example.com'}))
 assert.throws(()=>workspace({file,origin:'http://example.com'}))
 async function start(){
  const server=workspace({file,origin,invite})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return server
 }
 let server=await start()
 t.after(()=>server.close())
 // Test against an ephemeral port with the configured site's Host, as behind the HTTPS proxy.
 const {request}=await import('node:http')
 async function api(user,path,method='GET',data,overrides={}){
  const body=Buffer.isBuffer(data)?data:JSON.stringify(data)
  const headers={host:'127.0.0.1:7835',origin,'x-weaveme':'1','x-account':user.name,cookie:user.cookie||'',
   'content-type':Buffer.isBuffer(data)?'application/octet-stream':'application/json','content-length':Buffer.byteLength(body||''),...overrides}
  return new Promise((resolve,reject)=>{
   request({hostname:'127.0.0.1',port:server.address().port,path,method,headers},res=>{
    const chunks=[]
    res.on('data',c=>chunks.push(c))
    res.on('end',()=>{
     const cookie=res.headers['set-cookie']?.[0]
     if(cookie){assert.match(cookie,/HttpOnly; SameSite=Strict/);user.cookie=cookie.split(';')[0]}
     const data=Buffer.concat(chunks)
     resolve({status:res.statusCode,data,json:res.headers['content-type'].startsWith('application/json')?JSON.parse(data.toString()):undefined})
    })
   }).on('error',reject).end(body)
  })
 }
 const alice={name:'alice'},bob={name:'bob'}
 const password=randomUUID()
 const sample=readFileSync('src/studio/samples/chain.weaveme')
 const status=async (p,n)=>{const r=await p;assert.equal(r.status,n,r.json?.error);return r.json}
 await status(api(alice,'/api/works'),401)
 await status(api(alice,'/api/login','POST',{}, {origin:'https://example.org'}),403)
 await status(api(alice,'/api/register','POST',{name:'alice',password}),403)
 for(const user of [alice,bob])await status(api(user,'/api/register','POST',{name:user.name,password,code:invite}),200)
 await status(api(alice,'/api/works','POST',Buffer.from('invalid')),422)
 await status(api(alice,'/api/works','POST',sample,{'x-account':'bob'}),409)
 const {id,v}=await status(api(alice,'/api/works','POST',sample),200)
 const filePath='/api/works/'+id+'/'
 assert.equal(v,1)
 await status(api(bob,filePath+1),404)
 await status(api(alice,filePath+'members','POST',{member:'bob',grant:true}),200)
 assert.deepEqual((await api(bob,filePath+1)).data,sample)
 const race=await Promise.all([alice,bob].map(user=>api(user,filePath+1,'PUT',sample)))
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
 await status(api(bob,filePath+2,'DELETE'),403)
 await status(api(bob,filePath+'members','POST',{member:'alice',grant:false}),403)
 for(let i=2;i<=5;i++)await status(api(bob,filePath+i,'PUT',sample),200)
 await status(api(bob,filePath+1),404)
 await status(api(bob,filePath+2),200)
 await status(api(alice,filePath+'members','POST',{member:'bob',grant:false}),200)
 await status(api(bob,filePath+6),404)
 await status(api(bob,filePath+6,'PUT',sample),404)
 await status(api(alice,'/api/logout','POST'),200)
 await status(api(alice,'/api/works'),401)
 server.close()
 await once(server,'close')
 server=await start()
 await status(api(alice,'/api/login','POST',{name:'alice',password}),200)
 const {works}=await status(api(alice,'/api/works'),200)
 assert.deepEqual(works[0].versions.map(t=>t.v),[6,5,4,3,2])
 const prior={...bob}
 const one=await status(api(bob,'/api/recovery-code','POST',{password}),200)
 const two=await status(api(bob,'/api/recovery-code','POST',{password}),200)
 const next=randomUUID()
 const reset=code=>api(bob,'/api/recover','POST',{name:'bob',password:next,code})
 await status(reset(one.code),401)
 await status(reset(two.code),200)
 await status(reset(two.code),401)
 await status(api(prior,'/api/works'),401)
 await status(api(bob,'/api/login','POST',{name:'bob',password:next}),200)
 await status(api(bob,'/api/works','POST',sample),200)
 await status(api(bob,'/api/account','DELETE',{password:next,confirm:'alice'}),400)
 await status(api(bob,'/api/account','DELETE',{password:next,confirm:'bob'}),200)
 await status(api(bob,'/api/works'),401)
 assert.equal((await status(api(alice,'/api/works'),200)).works[0].versions[0].author,'已注销账号')
 await status(api(bob,'/api/register','POST',{name:'bob',password,code:invite}),200)
 assert.deepEqual((await status(api(bob,'/api/works'),200)).works,[])
 await status(api(alice,filePath+5,'DELETE'),409)
 await status(api(alice,filePath+6,'DELETE'),200)
 assert.equal((await status(api(alice,'/api/works'),200)).works.length,0)
})
