import {useEffect,useRef,useState,type RefObject} from 'react'
import {download} from './media'
import {Movie} from './Movie'
import type {Outfit} from './CloudMirror'
import {cameraFrame} from './wearactFrame'

function png(image:Blob){
 return new Promise<string>((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=()=>reject(Error('image'))
  reader.readAsDataURL(image)
 })
}

export function WearActMirror({video,initial,outfit,leave}:{video:RefObject<HTMLVideoElement|null>,initial:Outfit,outfit:Outfit,leave:(why:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const [current,select]=useState(initial),[ready,show]=useState(false)
 const [message,tell]=useState('连接中 · 当前为相机原画面'),[left,tick]=useState(30)
 const [compare,peek]=useState(false),[lag,report]=useState('')
 const original=useRef<HTMLCanvasElement>(null),recording=useRef(false)
 const submit=useRef<((next:Outfit)=>void)|undefined>(undefined)
 const finish=useRef(leave)
 useEffect(()=>{finish.current=leave},[leave])
 useEffect(()=>{
  const input=video.current!,stage=canvas.current!
  if(!input.videoWidth||document.hidden){finish.current('请先让相机画面稳定。');return}
  const {width,height,x,y,w,h}=cameraFrame(input.videoWidth,input.videoHeight)
  stage.width=width;stage.height=height
  const capture=document.createElement('canvas')
  capture.width=width;capture.height=height
  const grab=capture.getContext('2d')!,ctx=stage.getContext('2d')!
  ctx.setTransform(-1,0,0,1,width,0)
  const url=new URL('./ai/wearact',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  const socket=new WebSocket(url)
  let timer=0,play=0,closed=false,sending=false,active=false,received=0,version=0
  let next=initial,deadline=0,lastFrame=0,waiting=Date.now(),decoded=false
  let seq=0,sourceSeq=0,reported=0
  const sources=new Map<number,{image:Blob,at:number}>()
  const queue:{result:Blob,source?:{image:Blob,at:number}}[]=[]
  function stop(){
   if(closed)return
   closed=true
   submit.current=undefined
   window.clearInterval(timer);window.clearInterval(play)
   document.removeEventListener('visibilitychange',hide)
   if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'stop'}))
   socket.close()
   queue.length=0;sources.clear()
  }
  function exit(reason:string){if(!closed){stop();finish.current(reason+' 已恢复本机试穿。')}}
  function hide(){if(document.hidden)exit('页面已隐藏，视频已停止发送。')}
  function fail(){exit('WearAct 未连接或已断开。')}
  async function send(item:Outfit,first=false){
   if(!first&&!active)return
   active=false;version++;queue.length=0;sources.clear();next=item;show(false);peek(false);report('');waiting=Date.now()
   tell(first?'正在准备服装 · 相机原画面':'正在换款 · 相机原画面')
   const ref_image=await png(item.image)
   if(closed)return
   if(!deadline)deadline=Date.now()+30000
   socket.send(JSON.stringify({type:first?'start':'change_garment',consent:'wearact-video-and-garment',ref_image,width,height}))
  }
  socket.onopen=()=>{void send(initial,true).catch(fail)}
  submit.current=item=>{void send(item).catch(fail)}
  socket.onclose=()=>deadline&&Date.now()>=deadline-300?exit('本次体验已结束。'):fail()
  socket.onerror=fail
  socket.onmessage=({data})=>{
   if(closed)return
   if(data instanceof Blob){
    if(!active)return
    queue.push({result:data,source:sources.get(sourceSeq)})
    sourceSeq=0
    if(queue.length>10)queue.shift()
    socket.send(JSON.stringify({type:'ack',recv:++received}))
    return
   }
   try{
    const msg=JSON.parse(data)
    if(msg.type==='frame'){sourceSeq=msg.seq;return}
    if(msg.type==='started'){
     received=msg.base||0;active=true;lastFrame=0;waiting=Date.now()
     tell('等待生成 · 相机原画面')
    }else if(msg.type==='queue_position')tell('排队中 · 前方 '+msg.ahead+' 位')
    else if(msg.type==='busy')exit('当前体验额度不可用。')
    else if(msg.type==='garment_change_rejected')exit('服务未能切换服装。')
    else fail()
   }catch{fail()}
  }
  function captureFrame(){
   if(closed)return
   const now=Date.now()
   if(deadline){
    if(now>=deadline)return exit('本次体验已结束。')
    tick(Math.ceil((deadline-now)/1000))
   }
   if(!lastFrame&&now-waiting>18000)return exit('等待画面超时。')
   if(active&&lastFrame&&now-lastFrame>6000)return exit('视频流暂停。')
   if(input.readyState<2)return
   if(!lastFrame||!active)ctx.drawImage(input,x,y,w,h,0,0,width,height)
   if(!active||sending||socket.readyState!==WebSocket.OPEN||socket.bufferedAmount>350000)return
   const epoch=version
   sending=true
   grab.drawImage(input,x,y,w,h,0,0,width,height)
   capture.toBlob(blob=>{
    sending=false
    if(blob&&active&&!closed&&epoch===version&&socket.readyState===WebSocket.OPEN){
     sources.set(++seq,{image:blob,at:now})
     sources.delete(seq-66)
     socket.send(blob)
    }
   },'image/jpeg',.85)
  }
  async function render(){
   if(decoded||closed||!queue.length)return
   const epoch=version
   decoded=true
   try{
    const {result,source}=queue.shift()!
    const [bitmap,before]=await Promise.all([createImageBitmap(result),source&&original.current?createImageBitmap(source.image):null])
    try{
     if(!closed&&epoch===version&&active){
      ctx.drawImage(bitmap,0,0,width,height)
      const other=original.current
      if(other){
       const o=other.getContext('2d')!
       o.setTransform(-1,0,0,1,width,0)
       o.clearRect(0,0,width,height)
       if(before)o.drawImage(before,0,0,width,height)
      }
      if(!lastFrame){show(true);select(next);tell('视频换装 · '+width+' × '+height)}
      lastFrame=Date.now()
      if(lastFrame-reported>500){
       report(source?'往返约 '+Math.max(0,lastFrame-source.at)+' ms':'原帧暂不可用')
       reported=lastFrame
      }
     }
    }finally{bitmap.close();before?.close()}
   }catch{fail()}finally{decoded=false}
  }
  document.addEventListener('visibilitychange',hide)
  timer=window.setInterval(captureFrame,1000/22)
  play=window.setInterval(()=>void render(),1000/22)
  return stop
 },[video,initial])
 return <div className="cloudView wearMirror">
 <div className="wearFrames">
 {compare&&<canvas ref={original} width={canvas.current?.width} height={canvas.current?.height} aria-label="相机对应帧"/>}
 <canvas ref={canvas} aria-label="WearAct 视频画面"/>
 </div>
 <div role="status">WearAct · {message} · 剩余 {left} 秒</div>
 {ready&&<><small>{compare?'左为原画面，右为生成结果 · ':''}{current.label} · {lag} · 细节与尺码仅供参考</small>
 <div>{current!==outfit&&<button className="primary" onClick={()=>recording.current?tell('请先停止并保存录像再换款'):submit.current?.(outfit)}>发送新单品 · {outfit.label}</button>}
 <button onClick={()=>peek(!compare)}>{compare?'收起对比':'并排对比'}</button>
 <Movie canvas={canvas} recording={recording} name="WearAct 试穿"/>
 <button onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,'WearAct 试穿.png')})}>保存生成画面</button></div></>}
 <button className="primary" onClick={()=>leave('已停止视频传输，恢复本机试穿。')}>停止 WearAct</button>
 </div>
}
