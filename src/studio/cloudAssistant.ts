import {cloudAnswer,cloudInput,publicOrigin} from '../contracts/assistant'
import {staticSite} from '../guest'
import type {Action,toolContext} from './studioTools'

// The desktop build can opt in separately. Never enable a file: or dev-server origin.
const origin=(staticSite||import.meta.env.MODE==='studio'&&globalThis.location?.origin==='http://127.0.0.1:7835')&&publicOrigin(import.meta.env.VITE_WEAVEME_AI_ORIGIN)
export const cloudEndpoint=origin?origin+'/ai/assistant':undefined
const options:RequestInit={credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'}

export async function cloudReady(signal:AbortSignal){
 if(!cloudEndpoint)return false
 const result=await fetch(cloudEndpoint+'/status',{...options,signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])})
 if(!result.ok)throw Error()
 return (await result.json()).enabled===true
}

export async function cloudRequest(name:Action|'advice',question:string,current:ReturnType<typeof toolContext>,signal:AbortSignal){
 if(!cloudEndpoint)throw Error('本站暂未开启云端千问。')
 const data=cloudInput.safeParse({name,question,current})
 if(!data.success)throw Error('请核对所选对象，输入 1 至 800 字的设计要求。')
 const errors:Record<number,string>={
  403:'本站暂未获准使用云端千问。',422:'千问返回的内容无法用于本次设计。请尝试简化要求。',
  429:'云端繁忙或已达到用量上限。',503:'本站暂未开启云端千问。',504:'千问响应超时。'
 }
 let response
 try{
  response=await fetch(cloudEndpoint,{...options,method:'POST',
   signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),
   headers:{'Content-Type':'application/json','X-Weaveme-Consent':'bailian-v1'},
   body:JSON.stringify(data.data)})
 }catch{throw Error('暂时无法连接云端千问。')}
 if(!response.ok)throw Error(errors[response.status]??'云端千问暂时不可用。')
 const result:unknown=await response.json().catch(()=>undefined)
 if(name!=='advice')return result
 const answer=cloudAnswer.safeParse(result)
 if(!answer.success)throw Error('本次没有收到有效建议。')
 return answer.data.text
}
