import {createDecartClient,models} from '@decartai/sdk'
import {inference} from '../guest'

// Only a short-lived token for this origin and model leaves the broker.
export async function connect(source:MediaStream,image:Blob,signal:AbortSignal,
 receive:(stream:MediaStream)=>void,status:(s:string)=>void,fail:()=>void,issued:(seconds:number)=>void){
 const response=await inference('live-token',{method:'POST',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({consent:'decart-video-and-garment'})})
 const {apiKey,seconds}=await response.json()
 signal.throwIfAborted()
 if(typeof apiKey!=='string'||!apiKey||seconds!==30)throw Error('token')
 issued(seconds)
 const client=createDecartClient({apiKey})
 const model=models.realtime('lucy-vton-3.6')
 const live=await client.realtime.connect(source,{
  model,initialState:{image},
  onRemoteStream:s=>{if(!signal.aborted)receive(s)},
  onQueuePosition:q=>{if(!signal.aborted)status('云端排队 · 当前位置 '+q.position)}
 })
 if(signal.aborted){live.disconnect();signal.throwIfAborted()}
 signal.addEventListener('abort',()=>live.disconnect(),{once:true})
 live.on('error',()=>{if(!signal.aborted)fail()})
 live.on('connectionChange',s=>{
  if(signal.aborted)return
  if(s==='disconnected')fail()
  else if(s==='reconnecting')status('正在重新连接…')
  else if(s==='generating')status('云端生成中 · 首帧返回前请稍候')
 })
 return (image:Blob)=>live.set({image})
}
