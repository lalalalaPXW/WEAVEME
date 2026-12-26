import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {resolve,extname} from 'node:path'
import {open} from 'node:fs/promises'
import {unpackProject} from '../build-server/archive.mjs'

class Problem extends Error{
  constructor(code,message){super(message);this.code=code}
}
function requireValue(condition,code,message){if(!condition)throw new Problem(code,message)}
const digest=value=>createHash('sha256').update(value).digest('hex')
const derive=promisify(scrypt)
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.weaveme':'application/octet-stream','.wasm':'application/wasm','.hdr':'application/octet-stream','.onnx':'application/octet-stream',
  '.task':'application/octet-stream','.tflite':'application/octet-stream'}
const maxArchive=33*1024**2
const limit=512*1024**2
const seconds=12*3600
async function read(req,binary=false){
  const size=Number(req.headers['content-length'])
  requireValue(size>0&&size<=(binary?maxArchive:2048),413,'内容过大或为空')
  requireValue(req.headers['content-type']===(binary?'application/octet-stream':'application/json'),415,'请求格式不符')
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  const body=Buffer.concat(chunks)
  if(binary)return body
  try{const data=JSON.parse(body.toString());if(data&&typeof data==='object')return data}catch{}
  throw new Problem(400,'请求格式错误')
}
async function asset(path,res,root,head){
  const name=['/','/agent'].includes(path)?'/index.html':path
  const type=types[extname(name)]
  requireValue(type&&/^\/(?:index\.html|play\.html|studio\.hdr|(?:assets|photos|previews|pose|depth)\/[a-zA-Z0-9_.-]+)$/.test(name),404,'页面不存在')
  const file=await open(resolve(root,name.slice(1)),'r').catch(()=>null)
  requireValue(file,404,'资源不存在')
  res.writeHead(200,{'Content-Type':type,'Content-Length':(await file.stat()).size,
    'Cache-Control':name.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache'})
  if(head){await file.close();return res.end()}
  const stream=file.createReadStream()
  res.on('close',()=>stream.destroy())
  stream.on('error',()=>res.destroy()).pipe(res)
}
function json(res,value,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(value))
}
export function workspace({file,origin,invite='',root='dist'}){
  const url=new URL(origin)
  const secure=url.protocol==='https:'
  requireValue(url.origin===origin&&(secure||url.hostname==='127.0.0.1'&&url.protocol==='http:'),400,'仅允许本机 HTTP 或独立 HTTPS 站点')
  requireValue(!secure||invite.length>=16,400,'公开部署须设置至少 16 位注册邀请码')
  const db=new DatabaseSync(file)
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt BLOB NOT NULL,pass BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS recovery(user TEXT PRIMARY KEY REFERENCES users(name) ON DELETE CASCADE,hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user TEXT REFERENCES users(name),expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS works(id TEXT PRIMARY KEY,owner TEXT REFERENCES users(name));
    CREATE TABLE IF NOT EXISTS members(work TEXT REFERENCES works(id) ON DELETE CASCADE,user TEXT REFERENCES users(name),PRIMARY KEY(work,user));
    CREATE TABLE IF NOT EXISTS snapshots(work TEXT REFERENCES works(id) ON DELETE CASCADE,v INTEGER NOT NULL,
      name TEXT NOT NULL,author TEXT REFERENCES users(name),stamp INTEGER NOT NULL,data BLOB NOT NULL,PRIMARY KEY(work,v));
  `)
  const get=(sql,...values)=>db.prepare(sql).get(...values)
  const run=(sql,...values)=>db.prepare(sql).run(...values)
  const all=(sql,...values)=>db.prepare(sql).all(...values)
  const cookie=secure?'__Host-weaveme':'weaveme'
  function session(res,value){
    res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?seconds:0)+(secure?'; Secure':''))
  }
  function userOf(req){
    const token=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
    return token&&get('SELECT user,id FROM sessions WHERE id=? AND expires>?',digest(token),Date.now())
  }
  const allowed='(owner=? OR EXISTS(SELECT 1 FROM members m WHERE m.work=works.id AND m.user=?))'
  function access(id,user){
    const row=get('SELECT owner,(SELECT max(v) FROM snapshots WHERE work=id) AS v FROM works WHERE id=? AND '+allowed,id,user,user)
    requireValue(row,404,'工程不存在或无权访问')
    return row
  }
  let attempts=0,reset=0,active=0,uploads=0
  async function passwordHash(password,salt){
    if(Date.now()>reset){reset=Date.now()+60000;attempts=0}
    requireValue(++attempts<=40&&active<3,429,'尝试过于频繁，请稍后重试')
    requireValue(typeof password==='string'&&password.length>=12&&password.length<=128,400,'密码需 12–128 位')
    active++
    try{return await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024**2})}finally{active--}
  }
  function transaction(action){
    db.exec('BEGIN IMMEDIATE')
    try{action();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  }
  async function recover(req,res){
    const {name,code,password}=await read(req)
    requireValue(typeof name==='string'&&typeof code==='string',400,'请填写账号和恢复码')
    const salt=randomBytes(16),pass=await passwordHash(password,salt)
    transaction(()=>{
      requireValue(run('DELETE FROM recovery WHERE user=? AND hash=?',name,digest(code.trim())).changes===1,401,'账号或恢复码无效')
      run('UPDATE users SET salt=?,pass=? WHERE name=?',salt,pass,name)
      run('DELETE FROM sessions WHERE user=?',name)
    })
    json(res,{})
  }
  async function manage(req,res,user,remove){
    const {password,confirm}=await read(req)
    const stored=get('SELECT salt,pass FROM users WHERE name=?',user)
    requireValue(stored,401,'请重新登录')
    const pass=await passwordHash(password,stored.salt)
    requireValue(userOf(req)?.user===user&&timingSafeEqual(pass,stored.pass),401,'密码错误或登录已失效')
    if(!remove){
      const code=randomBytes(24).toString('base64url')
      run('INSERT OR REPLACE INTO recovery(user,hash) VALUES(?,?)',user,digest(code))
      return json(res,{code})
    }
    requireValue(confirm===user,400,'注销需确认当前账号')
    transaction(()=>{
      run('DELETE FROM sessions WHERE user=?',user)
      run('DELETE FROM works WHERE owner=?',user)
      run('DELETE FROM members WHERE user=?',user)
      run('UPDATE snapshots SET author=NULL WHERE author=?',user)
      run('DELETE FROM users WHERE name=?',user)
    })
    session(res,'');json(res,{})
  }
  async function auth(req,res,register){
    const {name,password,code}=await read(req)
    requireValue(typeof name==='string'&&/^[a-z0-9_-]{3,32}$/.test(name)&&typeof password==='string'&&password.length>=12&&password.length<=128,400,'账号用 3–32 位小写字母、数字、下划线或短横。密码需 12–128 位。')
    requireValue(!register||!invite||code===invite,403,'邀请码无效')
    const stored=get('SELECT * FROM users WHERE name=?',name)
    const salt=stored?.salt??randomBytes(16)
    const pass=await passwordHash(password,salt)
    if(register){
      requireValue(run('INSERT OR IGNORE INTO users VALUES(?,?,?)',name,salt,pass).changes,409,'该账号已存在')
    }else requireValue(stored&&timingSafeEqual(stored.pass,pass)&&get('SELECT name FROM users WHERE name=? AND salt=?',name,salt),401,'账号或密码错误')
    const token=randomBytes(32).toString('hex')
    run('DELETE FROM sessions WHERE expires<=?',Date.now())
    run('INSERT INTO sessions VALUES(?,?,?)',digest(token),name,Date.now()+seconds*1000)
    session(res,token)
    json(res,{name})
  }
  async function upload(req,res,user,id,base){
    requireValue(uploads<2,429,'上传繁忙，请稍后重试')
    if(id)access(id,user)
    uploads++
    try{
      const bytes=await read(req,true)
      let project
      try{({project}=await unpackProject(new Uint8Array(bytes)))}catch{throw new Problem(422,'工程或素材校验失败')}
      requireValue(userOf(req)?.user===user,401,'登录已失效')
      db.exec('BEGIN IMMEDIATE')
      try{
        if(!id){
          requireValue(get('SELECT count(*) n FROM works WHERE owner=?',user).n<100,409,'每人最多 100 件工程')
          id=randomUUID()
          run('INSERT INTO works VALUES(?,?)',id,user)
        }
        const {owner,v}=access(id,user)
        requireValue((v??0)===base,409,'已有新版本。请先另存本机副本，再打开最新版本。')
        const next=base+1
        run('DELETE FROM snapshots WHERE work=? AND v<=?',id,next-5)
        const used=get('SELECT coalesce(sum(length(data)),0) n FROM snapshots JOIN works ON work=id WHERE owner=?',owner).n
        requireValue(used+bytes.length<=limit,413,'工程所有者的 512 MiB 空间不足')
        run('INSERT INTO snapshots VALUES(?,?,?,?,?,?)',id,next,project.name||'未命名工程',user,Date.now(),bytes)
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
      json(res,{id,v:base+1})
    }finally{uploads--}
  }
  async function route(req,res){
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','SAMEORIGIN')
    res.setHeader('Referrer-Policy','no-referrer')
    requireValue(req.headers.host===url.host,403,'站点不符')
    const method=req.method,path=req.url.split('?')[0]
    if(!path.startsWith('/api/')){
      requireValue(method==='GET'||method==='HEAD',405,'请求方法不支持')
      return asset(path,res,root,method==='HEAD')
    }
    requireValue(req.headers['x-weaveme']==='1'&&(method==='GET'||req.headers.origin===origin),403,'请求来源无效')
    if(method==='POST'&&['/api/register','/api/login'].includes(path))return auth(req,res,path.endsWith('register'))
    if(method==='POST'&&path==='/api/recover')return recover(req,res)
    const current=userOf(req)
    if(path==='/api/session'&&method==='GET')return json(res,{name:current?.user??'',invite:!!invite})
    requireValue(current,401,'请先登录')
    const {user}=current
    if(method==='POST'&&path==='/api/logout'){
      run('DELETE FROM sessions WHERE id=?',current.id);session(res,'');return json(res,{})
    }
    if(path==='/api/works'&&method==='GET'){
      const works=all('SELECT id,owner FROM works WHERE '+allowed,user,user).map(work=>({...work,
        members:work.owner===user?all('SELECT user FROM members WHERE work=?',work.id).map(m=>m.user):[],
        versions:all("SELECT v,name,stamp,coalesce(author,'已注销账号') AS author FROM snapshots WHERE work=? ORDER BY v DESC",work.id)}))
      return json(res,{name:user,works:works.sort((a,b)=>b.versions[0].stamp-a.versions[0].stamp)})
    }
    requireValue(req.headers['x-account']===user,409,'登录账号已改变，请重新打开同步空间')
    if(method==='POST'&&path==='/api/recovery-code')return manage(req,res,user,false)
    if(method==='DELETE'&&path==='/api/account')return manage(req,res,user,true)
    if(method==='POST'&&path==='/api/works')return upload(req,res,user,null,0)
    const match=/^\/api\/works\/([a-f0-9-]{36})\/(members|[1-9][0-9]{0,9})$/.exec(path)
    requireValue(match,404,'未找到该操作')
    const [,id,action]=match
    const row=access(id,user)
    if(action==='members'&&method==='POST'){
      const {member,grant}=await read(req)
      requireValue(userOf(req)?.user===user,401,'登录已失效')
      requireValue(access(id,user).owner===user,403,'只有所有者能管理成员')
      requireValue(typeof member==='string'&&member!==user&&typeof grant==='boolean'&&get('SELECT name FROM users WHERE name=?',member),400,'请输入其他已注册账号')
      if(grant){
        requireValue(get('SELECT count(*) n FROM members WHERE work=?',id).n<10,409,'协作者已达上限')
        run('INSERT OR IGNORE INTO members VALUES(?,?)',id,member)
      }else run('DELETE FROM members WHERE work=? AND user=?',id,member)
      return json(res,{})
    }
    if(action!=='members'){
      const version=Number(action)
      if(method==='GET'){
        const copy=get('SELECT data FROM snapshots WHERE work=? AND v=?',id,version)
        requireValue(copy,404,'该版本已不在保留范围内')
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':copy.data.length})
        return res.end(copy.data)
      }
      if(method==='PUT')return upload(req,res,user,id,version)
      if(method==='DELETE'){
        requireValue(row.owner===user,403,'仅所有者可删除')
        requireValue(row.v===version,409,'已有新版本，请先刷新')
        run('DELETE FROM works WHERE id=?',id)
        return json(res,{})
      }
    }
    throw new Problem(405,'未知操作')
  }
  const server=createServer({requestTimeout:90000,headersTimeout:15000},(req,res)=>route(req,res).catch(e=>{
    if(res.headersSent)return res.destroy()
    if(e instanceof Problem)return json(res,{error:e.message},e.code)
    console.error('Workspace failure',e.code??e.name)
    json(res,{error:'服务器未能完成操作'},500)
  }))
  server.on('close',()=>db.close())
  return server
}
