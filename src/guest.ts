/// <reference types="vite/client" />
export const staticSite=import.meta.env.VITE_STATIC===true
// Presentation and service permissions are independent. Pages keeps the public
// start screen and mounts the complete browser editor when a user enters it.
export const playHome=import.meta.env.MODE==='demo'
export const guest=playHome&&!staticSite
// The guest's explicit build action can open the full editor. Keep only
// the one request and never put it in the URL, project or browser storage.
let pending:{id:string,q:string}|undefined
export function stageGarment(id:string,q:string){pending={id,q}}
export function takeGarment(id:string){
 if(pending?.id!==id)return
 const text=pending.q
 pending=undefined
 return text
}
export const inferenceHost=staticSite?'本机服务（需单独启动工作室）':guest?'本站 AI 服务器':'本机'
type Task='live-token'|'advice'|'voice'|'segment'|'extract-pbr'|'reconstruct-3d'|'try-on'

// Public Pages must never contact a visitor's local network.
export async function workstation(path:string,init:RequestInit){
 if(staticSite)throw Error('该操作需要本机服务。请导出工程，按仓库「开发与服务说明」启动本机工作室后导入。')
 return fetch('http://127.0.0.1:7834/'+path,init)
}
export async function inference(task:Task,init:RequestInit){
 if(staticSite)throw Error('该功能需在本机工作室启动推理服务。在线可用规则起稿、配色和动态试衣。')
 if(!guest)return workstation(task,init)
 const headers=new Headers(init.headers)
 headers.set('X-Weaveme-Consent','user_consent_upload=true')
 let response:Response
 try{
  response=await fetch('./ai/'+task,{...init,headers,credentials:task==='live-token'?'same-origin':'omit',redirect:'error',cache:'no-store'})
 }catch(e){
  if(init.signal?.aborted)throw e
  throw Error('无法连接本站 AI 服务，请稍后再试。')
 }
 if(!response.ok){
  const errors:Record<number,string>={403:'本次请求未获允许，请从本站页面发起。',409:'模型正在处理其他请求，请稍后再试。',413:'素材过大，请缩小后重试。',422:'模型未能处理这份输入，请更换内容。',429:'请求较多，请稍后再试。',504:'推理超时，请稍后再试。'}
  throw Error(errors[response.status]??'本站暂未提供此模型，请试用其他工具。')
 }
 return response
}
