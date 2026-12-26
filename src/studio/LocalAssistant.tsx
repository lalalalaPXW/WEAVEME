import {guest,inferenceHost,inference} from '../guest'
import {useEffect,useRef,useState} from 'react'
import type {Project} from '../contracts'
import {ringDescription} from '../contracts/ringSeats'
import {designFacts,references} from './designAnswers'
import {study} from './lessons'
import {lookup} from './assistantRules'

async function local(path:'voice'|'advice',body:BodyInit,signal:AbortSignal){
 const response=await inference(path,{method:'POST',body,signal,
  credentials:'omit',redirect:'error',headers:{'Content-Type':path==='voice'?'application/octet-stream':'application/json',
  'X-Weaveme-Local':path,'X-Weaveme-Consent':'user_consent_upload=true'}})
 if(!response.ok)throw Error(response.status===409?'本机服务忙，请稍后再试。':response.status===422?'没有识别到有效内容。':response.status===503?'本机模型不可用，请检查安装。':'本机处理失败，请重试。')
 const data=await response.json()
 if(typeof data.text!=='string'||!data.text.trim())throw Error('没有得到可用内容。')
 return data.text.slice(0,1600) as string
}

export function safeHistory(history:string[]){
 if(history.length%2)return []
 const recent=history.slice(-4)
 const clean:string[]=[]
 for(let i=0;i+1<recent.length;i+=2){
  const pair=recent.slice(i,i+2)
  if(pair.some(v=>/待核验 · 用户笔记|已加入本机知识库|本机笔记编号|本机改稿记录|私有笔记/.test(v)))continue
  clean.push(...pair)
 }
 return clean
}
export function includeTurn(history:string[],i:number){
 if(i%2||i<0||i>=history.length-4||history.length%2)return history
 const picked=safeHistory(history.slice(i,i+2))
 return picked.length===2?['[引用旧对话，仅作背景] '+picked[0],picked[1],...history.slice(-2)]:history
}
export function contextFor(p:Project,target:string,history:string[],question:string,memory='',colors:string[]=[]){ 
 const notes=[...references(question,history).map(([name,,body])=>name+' · '+body),...study(question).map(([,name,,body])=>name+' · '+body),...lookup(question).map(([name,,body])=>name+' · '+body)].slice(0,3)
 const sorted=p.parts.slice().sort((a,b)=>Number(b.id===target)-Number(a.id===target))
 const selected=sorted[0]
 const project=['修订 '+p.revision,memory?'本线程偏好（用户输入） '+memory.slice(0,140):'',colors.length?'参考图本机提取色号 '+colors.filter(s=>/^#[a-f0-9]{6}$/i.test(s)).slice(0,8).join(' '):'','面料 '+(p.costs?.fabric||'待确认'),'工艺 '+(p.costs?.process||'待确认'),
  selected?.ringSet&&selected.band?ringDescription(selected):selected?.kind==='brooch'&&!selected.rails?'':designFacts(p,target).slice(0,610),
  ...sorted.map(t=>[t.id===target?'选中':'',t.label||t.kind,t.color,t.locked?'锁定':''].join(' '))].join('\n').slice(0,1200)
 return {question,history:safeHistory(history).map((s,i)=>(i%2?'小梭：':'提问：')+s.slice(0,210)).join('\n'),project,
  reference:notes.join('\n').slice(0,900),user_consent_upload:true}
}

export async function advise(p:Project,target:string,history:string[],q:string,signal:AbortSignal,memory='',colors:string[]=[]){
 const input=contextFor(p,target,history,q,memory,colors)
 const answer=await local('advice',JSON.stringify(input),signal)
 return inferenceHost+' Qwen3 · 生成建议，待核对\n'+answer+'\n\n参考 · 当前工程修订 '+p.revision+(input.reference?'\n工作室资料\n'+input.reference:'\n没有匹配到工作室资料。')
}

export function Dictate({fill}:{fill:(text:string)=>void}){
 const [state,set]=useState(''),[error,report]=useState('')
 const active=useRef<{controller:AbortController,recorder?:MediaRecorder,timer?:number}|undefined>(undefined)
 function stop(){
  const job=active.current
  if(!job)return
  clearTimeout(job.timer)
  if(job.recorder?.state==='recording')job.recorder.stop()
  job.recorder?.stream.getTracks().forEach(t=>t.stop())
 }
 function cancel(){
  active.current?.controller.abort()
  stop()
  active.current=undefined
 }
 useEffect(()=>cancel,[])
 async function start(){
  if(active.current)return
  report('')
  const controller=new AbortController(),signal=controller.signal
  active.current={controller}
  set('等待麦克风权限')
  let stream:MediaStream|undefined
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(signal.aborted){stream.getTracks().forEach(t=>t.stop());return}
   const recorder=new MediaRecorder(stream)
   const chunks:Blob[]=[]
   recorder.ondataavailable=e=>chunks.push(e.data)
   active.current.recorder=recorder
   await new Promise<void>((resolve,reject)=>{
    recorder.onstop=()=>resolve()
    recorder.onerror=()=>reject(Error('录音失败'))
    recorder.start()
    active.current!.timer=window.setTimeout(stop,29000)
    set('录音中')
   })
   if(signal.aborted)return
   set('正在转写')
   const context=new OfflineAudioContext(1,1,16000)
   const buffer=await context.decodeAudioData(await new Blob(chunks).arrayBuffer())
   const channel=buffer.getChannelData(0).subarray(0,480000)
   if(channel.length<3200)throw Error('录音过短，请重试。')
   const pcm=Int16Array.from(channel,n=>Math.round(Math.max(-1,Math.min(1,n))*32767))
   const result=await local('voice',pcm.buffer,AbortSignal.any([signal,AbortSignal.timeout(55000)]))
   if(!signal.aborted)fill(result)
  }catch(e){
   if(!signal.aborted)report(e instanceof Error&&!(e instanceof DOMException||e instanceof TypeError)?e.message:'请检查麦克风权限与转写服务。')
  }finally{
   stream?.getTracks().forEach(t=>t.stop())
   if(!signal.aborted){cancel();set('')}
  }
 }
 return <div className="row"><button disabled={!!state&&state!=='录音中'} onClick={()=>{if(state)stop();else if(!guest||confirm('录音结束后会将本段音频交给本站 AI 服务器转写。开始录音？'))void start()}}>{state==='录音中'?'结束并转写':state||'语音输入'}</button>
 {state&&<button onClick={()=>{cancel();set('')}}>取消录音与转写</button>}
 <small role="status">{error||'最长 29 秒，仅交'+inferenceHost+' Whisper 转写。填入后请核对再发送。'}</small></div>
}
