import {guest,staticSite} from '../guest'
import {mirrorItem,type MirrorItem} from './mirrorItem'
import type {Kind} from './TryImage'
import {cuts} from '../modules/garments'
import {WearActMirror} from './WearActMirror'
import {CloudMirror,garmentFile,type Outfit} from './CloudMirror'
import {useCameraHealth} from './useCameraHealth'
import {LiveTry} from './LiveTry'
import {useEffect,useRef,useState,type PointerEvent} from 'react'
import type {Project} from '../contracts'
import {renderer} from '../modules/surface'
import {dataURL,decode,download} from './media'
import './fitting.css'

type Point={x:number,y:number}
const size=1200
const initial={x:600,y:425,width:620,length:100,tilt:0,yaw:0,opacity:100}
const limit=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
function stop(stream?:MediaStream|null){stream?.getTracks().forEach(t=>t.stop())}

export function Fitting({p,images,back,auto,loading,fabric,snapshot,closet}:{closet:{style:number,color:string,pending:boolean,pick:(i:number)=>void,paint:(hex:string)=>void},snapshot?:(image:import('./TryImage').TryShot)=>void,fabric?:ImageData[],p:Project,images?:ImageData[],auto:boolean,loading:string,back:()=>void}){
 const target=useRef<HTMLCanvasElement>(null),video=useRef<HTMLVideoElement>(null)
 const input=useRef<HTMLInputElement>(null),stream=useRef<MediaStream|null>(null)
 const [camera,live]=useState(false),[photo,setPhoto]=useState<HTMLImageElement|HTMLCanvasElement>()
 const [raw,seeRaw]=useState(false)
 const [lens,setLens]=useState<string>()
 const warning=useCameraHealth(video,camera)
 const [trial,service]=useState('正在检查云端试穿…')
 const [wearAct,provider]=useState(false)
 const available=trial===''
 const host=wearAct?'本站 WearAct 服务':'Decart'
 const [cloud,send]=useState<Outfit>(),[consent,agree]=useState(false)
 const [rack,keep]=useState<MirrorItem[]>([]),[item,wear]=useState<MirrorItem>()
 const [kind,category]=useState<Kind>('upper'),[matte,method]=useState('商品图')
 const cutting=useRef<AbortController|null>(null)
 const [processing,working]=useState(false)
 useEffect(()=>()=>cutting.current?.abort(),[])
 function interrupt(){cutting.current?.abort();working(false);selection.current++}
 function useItem(t:MirrorItem|undefined){
  interrupt();wear(t);upload(undefined);seeRaw(false);tell('');if(!cloud)agree(false)
 }
 async function addItem(f:File){
  interrupt()
  const task=cutting.current=new AbortController()
  working(true);tell('')
  try{
   const next=await mirrorItem(f,kind,matte,task.signal)
   if(task.signal.aborted)return
   keep(old=>[next,...old].slice(0,4));useItem(next)
  }catch(e){if(!task.signal.aborted)tell((e instanceof Error?e.message:'未能提取商品')+' 可换纯色背景或透明图。')}
  finally{if(cutting.current===task)working(false)}
 }
 const [file,upload]=useState<Outfit>(),[outfit,dress]=useState<Outfit>()
 const [preview,showImage]=useState('')
 const selection=useRef(0)
 const realtime=camera&&!!images&&!raw&&!warning
 const online=!!cloud&&realtime
 useEffect(()=>{
  if(!guest||staticSite||!camera||online)return
  const ctrl=new AbortController()
  let timer=0
  async function refresh(){
   try{
    const r=await fetch('./ai/live-status',{cache:'no-store',signal:ctrl.signal,credentials:'same-origin'})
    const v=await r.json()
    if(ctrl.signal.aborted)return
    provider(v.provider==='wearact')
    if(v.provider==='wearact'&&!v.enabled)return service('WearAct 暂未就绪，继续本机跟随。可保存衣物参考图。')
    if(!r.ok||v.state==='error')throw Error()
    if(v.enabled!==true)return service('本站未启用云端视频换装，当前使用本机跟随。')
    if(v.seconds!==30)throw Error()
    if(v.state==='ready')return service('')
    const when=new Date(v.resetAt*1000)
    if(!Number.isFinite(when.getTime()))throw Error()
    const reason=v.state==='used'?'本浏览器已领取本次体验':v.state==='full'?'本站体验名额已用完':'云端连接准备中'
    service(reason+'，可在 '+when.toLocaleString()+' 后重试。本机跟随可继续使用。')
    timer=window.setTimeout(refresh,Math.min(86400000,Math.max(5000,when.getTime()-Date.now()+500)))
   }catch{if(!ctrl.signal.aborted)service('暂时无法查询云端额度，当前使用本机跟随。')}
  }
  service('正在检查云端试穿…')
  void refresh()
  return ()=>{ctrl.abort();window.clearTimeout(timer)}
 },[camera,online])
 useEffect(()=>{
  if(!camera||!images||closet.pending)return
  let active=true
  try{
   const c=document.createElement('canvas');c.width=c.height=768
   renderer(c,p,images)(0,0,1)
   c.toBlob(image=>{if(active&&image)dress({image,label:closet.style<0?'当前作品':cuts[closet.style]})})
  }catch{tell('当前款式无法生成参考图，可改用商品图。')}
  return ()=>{active=false}
 },[p,images,camera,closet.style,closet.pending])
 const reference=file??item??outfit
 useEffect(()=>{
  if(!reference){showImage('');return}
  const src=URL.createObjectURL(reference.image);showImage(src)
  return ()=>URL.revokeObjectURL(src)
 },[reference])
 function endCloud(reason:string){send(undefined);agree(false);tell(reason)}
 useEffect(()=>{
  if(warning&&cloud)endCloud('镜头异常，已停止云端试穿。')
 },[warning,cloud])
 function local(i:number,hex?:string){
  interrupt();wear(undefined);upload(undefined);seeRaw(false);tell('')
  if(hex?closet.color!==hex:closet.style!==i||closet.color!=='')dress(undefined)
  if(hex)closet.paint(hex)
  else closet.pick(i)
  if(!cloud)agree(false)
 }
 async function chooseFile(f:File){
  interrupt();const id=++selection.current
  try{
   const image=await garmentFile(f)
   if(id===selection.current){upload({image,label:'商品图'});tell('商品图只在点击发送时上传。');if(!cloud)agree(false)}
  }catch{if(id===selection.current)tell('请使用 12 MiB 以内的 PNG、JPEG 或 WebP。')}
 }
 const [devices,setDevices]=useState<MediaDeviceInfo[]>([])
 const [status,tell]=useState(''),[pose,place]=useState(initial),[show,display]=useState(true)
 const [mark,calibrate]=useState<Point[]|null>(null)
 const drag=useRef<Point|null>(null),request=useRef(0)
 const [cloth,setCloth]=useState<HTMLCanvasElement>()
 useEffect(()=>{
  if(auto)void openCamera()
  const leave=()=>{closeCamera();tell('相机已关闭。')}
  window.addEventListener('pagehide',leave)
  return ()=>{window.removeEventListener('pagehide',leave);request.current++;stop(stream.current)}
 },[auto])
 function closeCamera(){interrupt();wear(undefined);keep([]);send(undefined);agree(false);upload(undefined);dress(undefined);request.current++;stop(stream.current);stream.current=null;if(video.current)video.current.srcObject=null;live(false)}
 function reset(){place(initial);calibrate(null);display(true);tell('')}
 async function openCamera(device?:string){
  closeCamera()
  const token=request.current
  setLens(device);seeRaw(false)
  const pending=setTimeout(()=>{
   if(request.current!==token)return
   closeCamera()
   tell('相机启动超时，请检查权限或设备占用。可改用本地照片。')
  },20000)
  try{
   if(!navigator.mediaDevices?.getUserMedia){
    tell('当前窗口没有相机接口。请用系统 Edge 或 Chrome 直接打开离线文件，也可选择本地照片。')
    return
   }
   tell('等待相机权限…')
   const source=await navigator.mediaDevices.getUserMedia({video:{deviceId:device?{exact:device}:undefined,facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:720}},audio:false})
   if(token!==request.current){stop(source);return}
   stream.current=source
   source.getVideoTracks()[0]?.addEventListener('ended',()=>{
    if(token===request.current){closeCamera();tell('摄像头已断开，请重新连接后重试。')}
   },{once:true})
   video.current!.srcObject=source
   live(true);tell('正在连接镜头…')
   await video.current!.play()
   if(token!==request.current)return
   tell('')
   void navigator.mediaDevices.enumerateDevices().then(ds=>{if(token===request.current)setDevices(ds.filter(d=>d.kind==='videoinput'))}).catch(()=>{})
  }catch(e){
   if(token!==request.current)return
   closeCamera()
   const name=e instanceof Error?e.name:''
   tell(name==='NotAllowedError'||name==='SecurityError'?'相机访问被拒绝。请检查浏览器和系统相机权限，或改用本地照片。':
    name==='NotFoundError'?'没有检测到摄像头，请连接设备后重试。':
    name==='NotReadableError'?'无法读取摄像头，可能被其他程序占用。请关闭占用程序后重试。':
    '相机启动失败。请用 Edge 或 Chrome 直接打开离线文件重试。')
  }finally{clearTimeout(pending)}
 }
 function capture(target:'adjust'|'photo'|'outfit'='adjust'){
  const v=video.current!
  if(!v.videoWidth)return
  const snap=document.createElement('canvas')
  const scale=target!=='adjust'?Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight)):1
  snap.width=Math.round(v.videoWidth*scale);snap.height=Math.round(v.videoHeight*scale)
  snap.getContext('2d')!.drawImage(v,0,0,snap.width,snap.height)
  const template=item?.project.template??p.template
  const kind=template.photoFit??(template.id==='cut6'?'overall':['cut8','cut9'].includes(template.id)?'lower':'upper')
  closeCamera()
  if(target!=='adjust'&&snapshot){snapshot({photo:snap,garment:target==='outfit'?(item??outfit)?.image:undefined,kind});return}
  setPhoto(snap);reset()
 }
 async function load(file:File){
  closeCamera()
  const token=request.current
  try{
   if(file.size>12*1024*1024)throw Error()
   const image=await decode(dataURL(new Uint8Array(await file.arrayBuffer())))
   if(token===request.current){setPhoto(image);reset()}
  }catch{if(token===request.current)tell('请选择 12 MiB、3000 万像素以内的 PNG、JPEG 或 WebP。')}
 }
 useEffect(()=>{
  if(!images||!photo||camera)return
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const draw=renderer(canvas,p,images,undefined,true)
  draw(pose.yaw*Math.PI/180,0,1)
  setCloth(canvas)
 },[pose.yaw,p,images,photo,camera])
 useEffect(()=>{
  if(!photo||camera)return
  const ctx=target.current!.getContext('2d')!
  const ratio=size/Math.max(photo.width,photo.height),w=photo.width*ratio,h=photo.height*ratio
  ctx.clearRect(0,0,size,size)
  ctx.save()
  ctx.beginPath();ctx.rect((size-w)/2,(size-h)/2,w,h);ctx.clip()
  ctx.drawImage(photo,(size-w)/2,(size-h)/2,w,h)
  if(show&&!mark&&cloth){
   ctx.translate(pose.x,pose.y);ctx.rotate(pose.tilt*Math.PI/180)
   ctx.globalAlpha=pose.opacity/100
   const height=pose.width*pose.length/100
   ctx.drawImage(cloth,-pose.width/2,-height*(.5-.35*.95),pose.width,height)
  }
  if(mark?.length){
   ctx.beginPath();ctx.arc(mark[0].x,mark[0].y,10,0,Math.PI*2)
   ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=3;ctx.stroke()
  }
  ctx.restore()
 },[camera,photo,cloth,pose,mark,show])
 function point(e:PointerEvent<HTMLCanvasElement>){
  const r=e.currentTarget.getBoundingClientRect()
  return {x:(e.clientX-r.left)*size/r.width,y:(e.clientY-r.top)*size/r.height}
 }
 function start(e:PointerEvent<HTMLCanvasElement>){
  if(!photo||!e.isPrimary)return
  const q=point(e)
  if(mark){
   if(!mark.length){calibrate([q]);return}
   const [l,r]=[mark[0],q].sort((a,b)=>a.x-b.x)
   const dx=r.x-l.x,dy=r.y-l.y
   if(dx<60||Math.abs(dy)>dx*.7){tell('肩点过近或倾斜过大，请重新点选。');calibrate([]);return}
   const span=1-2*p.template.regions[0].outline[0][0]
   place({...initial,x:(l.x+r.x)/2,y:(l.y+r.y)/2,width:limit(Math.hypot(dx,dy)/(.95*span),100,2400),tilt:Math.atan2(dy,dx)*180/Math.PI})
   tell('');calibrate(null);display(true);return
  }
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={x:q.x-pose.x,y:q.y-pose.y}
 }
 function save(){
  if(!photo)return
  const ratio=size/Math.max(photo.width,photo.height)
  const out=document.createElement('canvas')
  out.width=Math.round(photo.width*ratio);out.height=Math.round(photo.height*ratio)
  out.getContext('2d')!.drawImage(target.current!,(out.width-size)/2,(out.height-size)/2)
  out.toBlob(blob=>{if(blob)download(blob,'本人试穿预览.png')})
 }
 const sliders=[['width','宽度',100,2400],['length','衣长',55,165],['tilt','倾斜',-40,40],['yaw','衣服转角',-38,38],['opacity','不透明度',15,100]] as const
 return <><div className="fitStage">
 <video muted autoPlay playsInline ref={video} hidden={!camera} style={realtime?{position:'absolute',width:1,height:1,opacity:0,pointerEvents:'none'}:undefined}/>
 {online&&cloud&&wearAct&&<WearActMirror video={video} initial={cloud} outfit={reference??cloud} leave={endCloud}/>}
 {online&&stream.current&&cloud&&!wearAct&&<CloudMirror stream={stream.current} initial={cloud} outfit={reference??cloud} leave={endCloud}/>}
 {realtime&&!online&&images&&<LiveTry fabric={item?.images??fabric??images} video={video} p={item?.project??p} images={item?.images??images}/>}
 <canvas hidden={camera||!photo} ref={target} width={size} height={size} style={{cursor:mark?'crosshair':'move'}} onPointerDown={start}
 onPointerMove={e=>{if(!drag.current||!e.isPrimary)return;const q=point(e);place({...pose,x:limit(q.x-drag.current.x,0,size),y:limit(q.y-drag.current.y,0,size)})}}
 onLostPointerCapture={()=>drag.current=null}/>
 {!photo&&!camera&&<div><h2>实时试穿</h2><p>穿着日常衣物，正对镜头，双肩和下摆完整入镜。</p>
 <button className="primary" onClick={()=>void openCamera()} disabled={status==='等待相机权限…'}>打开相机实时试穿</button><button onClick={()=>input.current?.click()}>选择本地照片</button></div>}
 </div>
 <div className="fitTools"><small>WEAVEME　/　本人试穿</small>
 <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/>
  {camera&&<div className="rack">
 <strong>镜前换款</strong>
 <div>{[-1,0,1,6,10].map(i=><button key={i} aria-pressed={closet.style===i&&!file&&!item} onClick={()=>local(i)}>{i<0?'我的作品':cuts[i]}</button>)}</div>
 {closet.style>=0&&!item&&!file&&<div>{['#234e53','#a83946','#e6dcca','#465775','#222325'].map(c=><button key={c} aria-label={'试穿色 '+c} style={{background:c}} aria-pressed={closet.color===c} onClick={()=>local(closet.style,c)}/>)}</div>}
 <small>{closet.pending?'正在准备版型…':'试穿不改动原稿。'}{online?'切换后点「发送新单品」再更新。':''}</small>
 <div className="itemDrop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)void addItem(f)}}>
 <select aria-label="镜前商品类型" value={kind} onChange={e=>category(e.target.value as Kind)}><option value="upper">上装</option><option value="lower">下装</option><option value="overall">连衣裙</option></select>
 <select aria-label="镜前抠图" value={matte} onChange={e=>method(e.target.value)}>{['商品图','透明图','穿搭照'].map(v=><option key={v}>{v}</option>)}</select>
 <label>＋ 选择或拖入衣服图片<input aria-label="镜前换款图片" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void addItem(f);e.target.value=''}}/></label>
 {processing&&<button onClick={interrupt}>正在提取 · 取消</button>}
 {rack.map((t,i)=><button key={t.project.id} aria-label={'试穿商品 '+(i+1)} aria-pressed={!file&&item===t} onClick={()=>useItem(t)}><img src={t.thumbnail} alt=""/></button>)}
 {item&&<button onClick={()=>{keep(rack.filter(t=>t!==item));useItem(undefined)}}>移除本件</button>}
 <small>{item?'本机预览 · 背面按正面布纹估算，转身和遮挡可能失真。':'最近四件只留在本次相机内。'}</small>
 </div>
 {guest&&!online&&reference&&<button disabled={closet.pending||processing} onClick={()=>download(reference.image,'织我-'+reference.label+'-试穿参考.png')}>保存衣物参考图 PNG</button>}
 {guest&&((available||online)?<div className="remoteOptions">
 <b>{wearAct?'WearAct · 实时视频换装':'云端视频换装 · Decart'}</b>
 <div>{preview&&<img src={preview} alt="待发送衣物参考"/>}<input aria-label="云端试穿商品图" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void chooseFile(f);e.target.value=''}}/></div>
 {file&&<button onClick={()=>{selection.current++;upload(undefined);agree(false)}}>移除商品图</button>}
 {!online&&<><small>每个浏览器每 24 小时可领一次。启动后开始计时，含连接和排队，提前停止或断线不补时。</small><label><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/>同意本次将无声相机视频及选定参考图发送给{host}处理，最长 30 秒。请核对图片中的人物与背景。</label>
 <button className="primary" disabled={!reference||!preview||!consent||!realtime||closet.pending||processing} onClick={()=>{if(!document.hidden){send(reference);tell('')}}}>{wearAct?'开始 WearAct 试穿':'开启云端试穿'}</button></>}
 </div>:<small role="status">{trial}</small>)}
 </div>}
 {camera?<div>{images&&<button disabled={!!warning} onClick={()=>{endCloud('');seeRaw(!raw)}}>{raw?'返回实时试穿':'查看相机原画面'}</button>}{devices.length>1&&<select aria-label="切换试穿镜头" value="" onChange={e=>void openCamera(e.target.value)}><option value="" disabled>切换试穿镜头</option>{devices.map((d,i)=><option key={i} value={d.deviceId}>{d.label||'镜头 '+(i+1)}</option>)}</select>}<button className="primary" onClick={()=>capture()}>定格原照微调</button>{snapshot&&realtime&&!online&&<button className="primary" disabled={!item&&!outfit||closet.pending||processing} onClick={()=>capture('outfit')}>定格试穿当前款</button>}{snapshot&&<button disabled={!!warning} onClick={()=>capture('photo')}>拍照后试商品图</button>}<button onClick={closeCamera}>关闭相机</button></div>:photo?<div>
 <p>{mark?'在照片上点选第 '+(mark.length+1)+' 个肩点。':'点选两肩对齐，拖动衣服微调位置。'}</p>
 <button className="sel" onClick={()=>{calibrate(mark?null:[]);tell('')}}>{mark?'取消对齐':'两肩对齐'}</button>
 <button disabled={!!mark} onClick={()=>display(!show)}>{show?'看原图':'看试穿'}</button>
 {sliders.map(([k,name,min,max])=><label key={k}>{name}<input type="range" min={min} max={max} value={pose[k]} disabled={!show||!!mark} onChange={e=>place({...pose,[k]:+e.target.value})}/><small>{Math.round(pose[k])}{k==='width'?'':k==='length'||k==='opacity'?'%':'°'}</small></label>)}
 <button onClick={reset}>复位</button><button onClick={()=>{closeCamera();setPhoto(undefined);reset()}}>移除照片</button>
 <button className="primary" disabled={!show||!!mark||!cloth} onClick={save}>保存试穿图</button></div>:null}
 <p role="status">{warning||status||(raw?'镜头原画面 · 追踪已暂停':'')}</p>{camera&&<button onClick={()=>void openCamera(lens)}>重启相机</button>}
 {!images&&<p>{loading} 当前未叠加衣物。</p>}
 {status==='等待相机权限…'&&<button onClick={()=>{closeCamera();tell('已取消启动。')}}>取消启动</button>}
 <p>{online?'正在向'+host+'发送无声视频。停止后恢复本机试穿。':camera?'成衣试穿请让双肩、手肘和髋部入镜。戒指近景只需一只手，手背朝向镜头。画面仅本机处理。前景遮挡和布料跟随为近似，不能确认尺码。':'照片只在本机处理，不加入工程。预览无法判断真实松紧或遮挡。'}</p>
 <button onClick={back}>返回三维人台</button></div></>
}