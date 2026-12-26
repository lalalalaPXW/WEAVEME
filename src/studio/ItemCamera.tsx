import {useEffect,useRef,useState} from 'react'
import {deskMatte} from './deskMatte'
import {isolate} from './photoShape'
import {useCameraHealth} from './useCameraHealth'

function surface(n:number){
 const c=document.createElement('canvas')
 c.width=c.height=n
 return c.getContext('2d',{willReadFrequently:true})!
}
function view(v:HTMLVideoElement,g:CanvasRenderingContext2D){
 if(v.readyState<2||!v.videoWidth)throw Error('相机还没有输出画面。')
 const w=v.videoWidth,h=v.videoHeight,d=Math.min(w,h)
 g.drawImage(v,(w-d)/2,(h-d)/2,d,d,0,0,g.canvas.width,g.canvas.height)
 return pixels(g)
}
function pixels(g:CanvasRenderingContext2D){return g.getImageData(0,0,g.canvas.width,g.canvas.height)}
type Desk={full:ImageData,preview:ImageData}
export function ItemCamera({done,cancel}:{done:(f:File,m:Uint8ClampedArray)=>void,cancel:()=>void}){
 const video=useRef<HTMLVideoElement>(null),overlay=useRef<HTMLCanvasElement>(null)
 const [attempt,retry]=useState(0),[device,pick]=useState(''),[options,list]=useState<MediaDeviceInfo[]>([])
 const [ready,start]=useState(false),[message,say]=useState(''),[issue,fail]=useState('')
 const [desk,remember]=useState<Desk>(),[threshold,adjust]=useState(32)
 const [busy,setBusy]=useState(false)
 const warning=useCameraHealth(video,ready)
 useEffect(()=>{
  const v=video.current!
  let stream:MediaStream|undefined,closed=false
  function stop(){
   closed=true
   clearTimeout(timeout)
   if(stream){for(const t of stream.getTracks()){t.onended=null;t.stop()}}
   v.srcObject=null
  }
  function error(msg:string){if(!closed){stop();fail(msg);start(false)}}
  const timeout=setTimeout(()=>error('等待相机超时。请检查系统权限、隐私挡板或切换镜头。'),20000)
  start(false);fail('');say('');remember(undefined)
  async function open(){
   if(!navigator.mediaDevices?.getUserMedia)return error('此环境不能打开相机，请使用本机版或 HTTPS。')
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    ...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'environment'}}),
    width:{ideal:1920},height:{ideal:1080}
   }})
   if(closed){for(const t of stream.getTracks())t.stop();return}
   stream.getVideoTracks()[0].onended=()=>error('镜头已断开。请切换镜头或重试。')
   v.srcObject=stream
   void navigator.mediaDevices.enumerateDevices().then(all=>{if(!closed)list(all.filter(t=>t.kind==='videoinput'))}).catch(()=>{})
   await v.play()
   if(closed)return
   clearTimeout(timeout);start(true)
  }
  void open().catch(e=>error(e.name==='NotAllowedError'?'未获相机权限。请在系统和浏览器中允许访问摄像头。':e.name==='NotFoundError'?'未找到镜头。请重新连接设备。':'无法读取镜头，请关闭占用相机的软件后重试。'))
  return stop
 },[attempt,device])

 useEffect(()=>{
  if(!ready)return
  const n=240,small=surface(n),g=overlay.current!.getContext('2d')!
  const tint=g.createImageData(n,n)
  const timer=setInterval(()=>{
   try{
    const src=view(video.current!,small)
    const mask=desk?deskMatte(src,desk.preview,threshold):isolate(src,threshold)
    for(let i=0;i<mask.length;i++){
     const edge=mask[i]>128&&(mask[i-1]<128||mask[i+1]<128||mask[i-n]<128||mask[i+n]<128)
     tint.data[i*4]=edge?70:8;tint.data[i*4+1]=edge?255:20;tint.data[i*4+2]=edge?184:23
     tint.data[i*4+3]=edge?220:(255-mask[i])*.47
    }
    g.putImageData(tint,0,0)
   }catch{g.clearRect(0,0,n,n)}
  },160)
  return ()=>clearInterval(timer)
 },[ready,threshold,desk])
 function capture(reference:boolean){
  try{
   const g=surface(960),full=view(video.current!,g)
   if(reference){
    const small=surface(240)
    small.drawImage(g.canvas,0,0,240,240)
    remember({full,preview:pixels(small)})
    say('空景已记录。请保持机位和光线，把实物放入取景框。')
    return
   }
   const mask=desk?deskMatte(full,desk.full,threshold):isolate(full,threshold)
   let count=0
   for(const value of mask)if(value>128)count++
   if(count<120||count>.97*mask.length){say('未能区分主体与背景。请调整阈值，或重新采集空景。');return}
   setBusy(true)
   const stream=video.current!.srcObject
   g.canvas.toBlob(blob=>{
    if(!stream||video.current?.srcObject!==stream)return
    setBusy(false)
    if(!blob){say('照片编码失败，请重拍。');return}
    done(new File([blob],'实物拍摄.png',{type:'image/png'}),mask)
   })
  }catch(e){say((e as Error).message)}
 }
 return <>
 <div style={{position:'relative',width:'100%',aspectRatio:'1',background:'#eae9e5'}}>
 <video muted autoPlay playsInline ref={video} style={{width:'100%',height:'100%',display:'block',objectFit:'cover'}}/>
 <canvas aria-label="取景轮廓" ref={overlay} width="240" height="240" style={{position:'absolute',inset:0,width:'100%',height:'100%',background:'transparent',pointerEvents:'none',display:ready?'block':'none'}}/>
 {!ready&&<p style={{position:'absolute',inset:'40% 8%',textAlign:'center'}}>{issue||'正在连接相机…'}</p>}</div>
 <fieldset style={{border:0,minWidth:0,maxHeight:'64vh',overflow:'auto'}}>
 <h3>实物取景</h3>
 <select aria-label="拍摄镜头" value={device} style={{width:'100%'}} onChange={e=>pick(e.target.value)} disabled={busy}><option value="">系统推荐镜头</option>{options.filter(t=>t.deviceId).map((t,i)=><option key={t.deviceId} value={t.deviceId}>{t.label||'镜头 '+(i+1)}</option>)}</select>
 <p>平铺实物，四周留出空白。绿线标出提取边界，暗区将被移除。仅在本机处理。</p>
 <button disabled={!ready||busy} onClick={()=>capture(true)}>{desk?'重采空背景':'采集空背景'}</button>
 {desk&&<button onClick={()=>{remember(undefined);say('')}}>清除空景</button>}
 <p>花纹桌面请先拍空景再摆放实物。移动镜头后需重采。</p>
 <label>去底阈值 {threshold}<input type="range" min="3" max="155" value={threshold} onChange={e=>adjust(+e.target.value)}/></label>
 <button className="primary" disabled={!ready||busy||!!warning} onClick={()=>capture(false)}>拍下实物</button>
 <button onClick={()=>retry(n=>n+1)} disabled={busy}>重启相机</button>
 <button onClick={cancel}>取消拍摄</button>
 <p role="status">{warning||message}</p></fieldset></>
}
