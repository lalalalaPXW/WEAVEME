import {useEffect,useRef,useState} from 'react'
import {download,decode} from './media'
import {Movie} from './Movie'

function blob(c:HTMLCanvasElement){
 return new Promise<Blob>((resolve,reject)=>c.toBlob(v=>v?resolve(v):reject(Error('image')),'image/png'))
}
export async function garmentFile(file:File){
 if(file.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error()
 const url=URL.createObjectURL(file)
 try{
  const im=await decode(url)
  if(im.naturalWidth*im.naturalHeight>30000000)throw Error()
  const c=document.createElement('canvas'),k=Math.min(1,1024/Math.max(im.width,im.height))
  c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k))
  c.getContext('2d')!.drawImage(im,0,0,c.width,c.height)
  return await blob(c)
 }finally{URL.revokeObjectURL(url)}
}
export type Outfit={image:Blob,label:string}

export function CloudMirror({initial,outfit,stream,leave}:{initial:Outfit,outfit:Outfit,stream:MediaStream,leave:(why:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const [ready,show]=useState(false),[msg,tell]=useState('正在连接 Decart…'),[left,tick]=useState<number>()
 const [updating,wait]=useState(false),[applied,select]=useState(initial)
 const change=useRef<((image:Blob)=>Promise<void>)|undefined>(undefined)
 const finish=useRef(leave)
 useEffect(()=>{finish.current=leave},[leave])
 useEffect(()=>{
  const abort=new AbortController(),signal=abort.signal
  const source=new MediaStream(stream.getVideoTracks().map(t=>t.clone()))
  const output=document.createElement('video')
  const preview=document.createElement('video')
  preview.muted=true;preview.playsInline=true;preview.srcObject=source
  void preview.play().catch(()=>{})
  const stage=canvas.current!,ctx=stage.getContext('2d')!
  output.muted=true;output.playsInline=true
  let frame=0,timer=0,first=true
  const stop=()=>{
   if(signal.aborted)return
   window.clearInterval(timer);cancelAnimationFrame(frame)
   source.getTracks().forEach(t=>t.stop())
   preview.pause();preview.srcObject=null
   abort.abort();change.current=undefined;output.pause();output.srcObject=null
  }
  function exit(reason:string){if(!signal.aborted){stop();finish.current(reason)}}
  const fail=()=>exit('云端未连接或已断开，已恢复本机试穿。')
  let deadline=0
  const requested=Date.now()
  timer=window.setInterval(()=>{
   const now=Date.now()
   if(!deadline){
    if(now-requested>15000)exit('暂时无法领取云端体验，已恢复本机试穿。')
    return
   }
   const s=Math.ceil((deadline-now)/1000)
   if(first&&s<=10)exit('云端首帧超时，已恢复本机试穿。')
   else if(s<=0)exit('本次云端试穿已结束，已恢复本机试穿。')
   else tick(s)
  },500)
  const hide=()=>{if(document.hidden)exit('页面已隐藏，云端传输已停止。')}
  document.addEventListener('visibilitychange',hide,{signal})
  function draw(){
   if(signal.aborted)return
   const video=first&&(output.readyState<2||!output.videoWidth)?preview:output
   if(video.readyState>=2&&video.videoWidth){
    if(first&&video===output){first=false;show(true);tell('正在接收云端画面');preview.pause();preview.srcObject=null}
    if(stage.width!==video.videoWidth||stage.height!==video.videoHeight){stage.width=video.videoWidth;stage.height=video.videoHeight}
    ctx.setTransform(-1,0,0,1,stage.width,0)
    ctx.drawImage(video,0,0,stage.width,stage.height)
   }
   frame=requestAnimationFrame(draw)
  }
  async function start(){
   if(import.meta.env.MODE!=='demo')throw Error()
   const sdk=await import('./decartLive')
   signal.throwIfAborted()
   change.current=await sdk.connect(source,initial.image,signal,s=>{
    output.srcObject=s;void output.play().catch(fail)
   },tell,fail,seconds=>{
    deadline=Date.now()+seconds*1000
    tick(seconds);tell('正在连接视频…')
   })

  }
  if(document.hidden)hide()
  else {draw();void start().catch(fail)}
  return stop
 },[initial,stream])
 async function swap(){
  if(!change.current||updating)return
  wait(true)
  try{await change.current(outfit.image);select(outfit);tell('已发送新单品，等待画面更新')}
  catch{tell('换款未成功，请重新发送或停止云端试穿。')}
  finally{wait(false)}
 }
 return <div className="cloudView"><canvas ref={canvas}/>
 <div role="status">{ready?'Decart':'相机原画面'} · {msg}{left!==undefined?' · 剩余 '+left+' 秒':''}</div>
 <small>{ready?'上次发送':'试穿参考'} · {applied.label}　AI 可能改动图案与人物细节</small>
 {applied!==outfit&&<button disabled={!ready||updating} className="primary" onClick={()=>void swap()}>发送新单品 · {outfit.label}</button>}
 <div>{ready&&<><Movie canvas={canvas} name="云端试穿"/><button onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,'云端试穿.png')})}>保存云端画面</button></>}
 <button className="primary" onClick={()=>leave('云端传输已停止，已恢复本机试穿。')}>停止云端试穿</button></div>
 </div>
}
