import {useEffect,useRef,useState} from 'react'
import {AssetList} from './ArchiveCheck'
import {packProject,unpackProject} from '../modules/project-delivery'
import type {Project} from '../contracts'

type Version={name:string,author:string,stamp:number,v:number}
type Work={id:string,owner:string,members:string[],versions:Version[]}
type Link={id:string,v:number}
type Files=Record<string,Uint8Array>
type Props={project:Project,files:Files,open:(p:Project,data:Files)=>boolean|Promise<boolean>}
async function api(path:string,account='',method='GET',data?:object,signal?:AbortSignal){
 const content=data instanceof Uint8Array?new Uint8Array(data):data?JSON.stringify(data):undefined
 const response=await fetch('/api/'+path,{method,body:content,credentials:'same-origin',redirect:'error',cache:'no-store',
  signal:signal?AbortSignal.any([signal,AbortSignal.timeout(90000)]):AbortSignal.timeout(90000),
  headers:{'X-Weaveme':'1','X-Account':account,'Content-Type':typeof content==='string'?'application/json':'application/octet-stream'}})
 if(!response.ok){
  const reason=await response.json().catch(()=>({}))
  throw Error(reason.error||'同步服务不可用。请检查网络或从工作室服务打开。')
 }
 return response
}
const key=(user:string,id:string)=>'weaveme:sync:'+user+':'+id
function link(user:string,id:string):Link|undefined{
 try{return JSON.parse(localStorage.getItem(key(user,id))||'null')??undefined}catch{return}
}
export function Workspace({project,files,open}:Props){
 const [account,setAccount]=useState(''),[code,requireCode]=useState(false)
 const [works,list]=useState<Work[]>([]),[busy,pending]=useState(true),[message,tell]=useState('')
 const [register,signup]=useState(false),[ready,connect]=useState(false)
 const [recovering,recover]=useState(false),[secret,reveal]=useState('')
 const mounted=useRef(false)
 const current=link(account,project.id)
 async function refresh(signal?:AbortSignal){
  const session=await (await api('session','','GET',undefined,signal)).json()
  const data=session.name?await (await api('works','','GET',undefined,signal)).json():{works:[],name:''}
  if(signal?.aborted)return
  if(data.name!==account)reveal('')
  connect(true);requireCode(session.invite);setAccount(data.name);list(data.works)
 }
 async function run(action:()=>Promise<void>,signal?:AbortSignal){
  pending(true);tell('')
  try{await action()}catch(e){
   if(!signal?.aborted)tell(e instanceof Error&&!(e instanceof TypeError||e instanceof DOMException)?e.message:'无法连接同步服务。本机工程保留，可刷新查看服务器版本。')
  }finally{if(!signal?.aborted)pending(false)}
 }
 useEffect(()=>{
  mounted.current=true
  const ctrl=new AbortController()
  void run(()=>refresh(ctrl.signal),ctrl.signal)
  return ()=>{mounted.current=false;ctrl.abort()}
 },[])
 async function upload(existing?:Work){
  if(!confirm('将「'+project.name+'」完整工程和原始素材发送至 '+location.host+'？'+(existing?'该工程协作者可下载新版本。':'新工程仅你的账号可访问。')+'请确认素材使用权限。'))return
  const bytes=await packProject(project,files)
  if(!mounted.current)return
  const path=existing?'works/'+existing.id+'/'+current!.v:'works'
  const result=await (await api(path,account,existing?'PUT':'POST',bytes)).json() as Link
  try{localStorage.setItem(key(account,project.id),JSON.stringify(result))}
  catch{throw Error('已上传，但本机无法记录关联。刷新并打开最新版本后继续。')}
  await refresh()
  tell('已保存到同步空间 · 版本 '+result.v)
 }
 async function get(work:Work,v:number){
  const response=await api('works/'+work.id+'/'+v,account)
  const data=await unpackProject(new Uint8Array(await response.arrayBuffer()))
  const id=crypto.randomUUID()
  if(!mounted.current)return
  if(await open({...data.project,id,revision:0},data.files)&&v===work.versions[0].v){
   try{localStorage.setItem(key(account,id),JSON.stringify({id:work.id,v}))}catch{alert('本机无法记录版本关联，已打开独立副本。')}
  }
 }
 async function share(work:Work,member:string,grant:boolean){
  if(!confirm(grant?'允许 '+member+' 下载最近版本、全部素材和提交新版本？':'移除 '+member+' 的权限？对方已下载的副本仍会保留。'))return
  await api('works/'+work.id+'/members',account,'POST',{member,grant})
  await refresh()
 }
 return <div className="workspace">
 <p>当前工程 · <b>{project.name}</b>　{project.assets.length} 项素材</p>
 <AssetList p={project}/>
 <p>手动同步，保留最近 5 版。打开时生成本机副本，历史版本独立保存。登录和退出都不会清除本机作品或对话，请使用自己的浏览器资料。</p>
 <div role="status" aria-live="polite">{busy?'正在连接…':message}</div>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 {!ready?<button onClick={()=>run(()=>refresh())}>重新连接</button>:!account?
 <form key={String(register)+String(recovering)} onSubmit={e=>{
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget))
  void run(async()=>{
   if(recovering){
    await api('recover','','POST',fields)
    recover(false);tell('已重置密码。请重新登录并生成新的恢复码。');return
   }
   await api(register?'register':'login','','POST',fields);signup(false);await refresh()
  })
 }}>
 <div className="row">
 <input required name="name" aria-label="同步账号" placeholder="账号 · 小写英文或数字" autoComplete="username" pattern={'[a-z0-9_\\-]{3,32}'} maxLength={32}/>
 <input required name="password" aria-label="同步密码" type="password" placeholder={recovering?'新密码 · 至少 12 位':'密码 · 至少 12 位'} autoComplete={register||recovering?'new-password':'current-password'} minLength={12} maxLength={128}/>
 {recovering&&<input required type="password" name="code" autoComplete="off" aria-label="一次性恢复码" placeholder="此前保存的恢复码"/>}
 {register&&code&&<input required name="code" aria-label="邀请码" placeholder="邀请码" autoComplete="off"/>}
 <button className="primary">{recovering?'重置密码':register?'注册并登录':'登录'}</button>
 {!recovering&&<button type="button" onClick={()=>{signup(!register);tell('')}}>{register?'已有账号':'创建账号'}</button>}
 {!register&&<button type="button" onClick={()=>{recover(!recovering);tell('')}}>{recovering?'返回登录':'忘记密码'}</button>}</div>
 {recovering&&<p>需要预先保存的恢复码。重置会使所有已登录设备退出，当前恢复码随即失效。</p>}
 <small>账号由 3–32 位小写字母、数字、下划线或短横组成。请保管好密码。</small></form>:
 <>
 <div className="row"><b>{account}</b><button onClick={()=>run(()=>refresh())}>刷新列表</button>
 <button onClick={()=>run(async()=>{await api('logout',account,'POST');reveal('');setAccount('');list([])})}>退出账号</button>
 <button className="primary" onClick={()=>run(()=>upload())}>上传为新工程</button></div>
 <details onToggle={e=>{if(!e.currentTarget.open)reveal('')}}><summary>账号管理 · 恢复码与注销</summary>
 <p>提前生成一次性恢复码并保存在安全位置。每次重生成都会废弃旧码。</p>
 <form onSubmit={e=>{
  e.preventDefault()
  const form=e.currentTarget,fields=Object.fromEntries(new FormData(form))
  form.reset();reveal('')
  void run(async()=>{const result=await (await api('recovery-code',account,'POST',fields)).json();reveal(result.code)})
 }}>
 <input name="password" required type="password" aria-label="生成恢复码的当前密码" placeholder="当前密码" autoComplete="current-password" minLength={12} maxLength={128}/>
 <button>生成恢复码</button>
 {secret&&<p>仅本次显示　<code style={{userSelect:'all',overflowWrap:'anywhere'}}>{secret}</code><button type="button" onClick={()=>reveal('')}>隐藏恢复码</button></p>}
 </form>
 <details><summary>永久注销账号</summary>
 <p>删除此账号拥有的全部同步工程和所有服务器版本。其他人拥有的工程保留你的提交，作者名改为已注销账号。浏览器副本、他人下载及既有备份不会清除。</p>
 <form onSubmit={e=>{
  e.preventDefault()
  if(!confirm('永久注销 '+account+' 并删除该账号拥有的全部同步工程？此操作无法撤销。'))return
  const fields=Object.fromEntries(new FormData(e.currentTarget));e.currentTarget.reset()
  void run(async()=>{await api('account',account,'DELETE',fields);reveal('');list([]);setAccount('');signup(false);tell('同步账号已注销。本机文件仍然保留。')})
 }}>
 <input required name="confirm" aria-label="确认注销账号" autoComplete="off" placeholder="输入当前账号"/>
 <input required name="password" type="password" aria-label="注销时的当前密码" placeholder="当前密码" autoComplete="current-password" minLength={12} maxLength={128}/>
 <button>永久注销</button></form></details></details>
 {!works.length&&<p>还没有同步工程，上传后可邀请其他已注册账号协作。</p>}
 {works.map(work=>{
  const head=work.versions[0],linked=current?.id===work.id
  return <article key={work.id} style={{borderTop:'1px solid #ddd',marginTop:18,paddingTop:12}}>
   <div className="row"><b style={{flex:1,overflowWrap:'anywhere'}}>{head.name} · 版本 {head.v}</b>
   <small>{work.owner===account?'我创建的':'来自 '+work.owner}　{head.author} · {new Date(head.stamp).toLocaleString()}</small>
   <button onClick={()=>run(()=>get(work,head.v))}>打开最新版本</button>
   {linked&&current.v===head.v&&<button className="primary" onClick={()=>run(()=>upload(work))}>提交新版本</button>}</div>
   {linked&&current.v!==head.v&&<p>当前副本基于版本 {current.v}，请先保留本机副本，再打开最新版本。也可以上传为新工程。</p>}
   {work.versions.length>1&&<details><summary>历史版本</summary>{work.versions.slice(1).map(t=>
     <button key={t.v} onClick={()=>run(()=>get(work,t.v))}>打开独立副本 · 版本 {t.v} · {t.author} · {new Date(t.stamp).toLocaleString()}</button>)}</details>}
   {account===work.owner&&<details><summary>协作与管理 · {work.members.length} 人</summary>
    <form className="row" onSubmit={e=>{e.preventDefault();const member=String(new FormData(e.currentTarget).get('member'));void run(()=>share(work,member,true))}}>
    <input name="member" required aria-label="协作账号" placeholder="对方的注册账号"/><button>邀请协作</button></form>
    {work.members.map(m=><button key={m} onClick={()=>run(()=>share(work,m,false))}>移除 {m}</button>)}
    <button onClick={()=>run(async()=>{
     if(!confirm('永久删除同步空间里的「'+head.name+'」和全部服务器版本？本机副本保留。'))return
     await api('works/'+work.id+'/'+head.v,account,'DELETE');await refresh()
    })}>删除服务器工程</button>
   </details>}
  </article>
 })}
 </>}
 </fieldset>
 </div>
}
