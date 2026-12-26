import {useCameraHealth} from './useCameraHealth'
import {memo,useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {skeleton} from '../../vendor/bridges/hand'
import {airView} from './airView'
import type {Control} from './BoardTools'
import {handTracker} from './LiveTry'
import {trackHands,type Hand,type Sample} from './gestures'
import {handTarget} from './handTransform'
import {canDrawOpening} from './airInlay'
import {airActions} from './airActions'
import {Canvas} from './Canvas'
import type {Batch,Project} from '../contracts'
import './hands.css'

export function HandCamera({onFrame}:{onFrame:(hands:Hand[],now:number)=>void}){
 const video=useRef<HTMLVideoElement>(null),handler=useRef(onFrame)
 const overlay=useRef<HTMLCanvasElement>(null)
 const [offline,markOffline]=useState(false)
 const warning=useCameraHealth(video,!offline)
 const [retry,again]=useState(0),[device,choose]=useState(''),[devices,list]=useState<MediaDeviceInfo[]>([])
 const [status,tell]=useState('等待相机授权…')
 useLayoutEffect(()=>{handler.current=onFrame})
 useEffect(()=>{
  let active=true,frame=0,time=-1,stream:MediaStream|undefined,tracker:Awaited<ReturnType<typeof handTracker>>|undefined
  const v=video.current!
  const track=trackHands()
  let lastFrame=0
  function trace(hands:Hand[]){
   const canvas=overlay.current
   if(!canvas)return
   const c=canvas.getContext('2d')!
   if(canvas.width!==v.videoWidth||canvas.height!==v.videoHeight){
    canvas.width=v.videoWidth;canvas.height=v.videoHeight
   }
   c.clearRect(0,0,canvas.width,canvas.height)
   for(const h of hands){
    const {width:w,height:y}=canvas
    if(h.joints)skeleton(c,h.joints,h.middlePinch?'#ffd789':h.fist?'#e4e6ed':h.pinch<.32?'#ff9e50':'#65f3d5')
    c.lineWidth=y*.006;c.strokeStyle='#fff';c.fillStyle=h.pinch<.32?'#ed8029':'#007962'
    const palm=h.palm!
    if(!h.joints){c.beginPath();c.moveTo(palm.x*w,palm.y*y);c.lineTo(h.x*w,h.y*y);c.stroke()}
    for(const a of [h,palm]){
     c.beginPath();c.arc(a.x*w,a.y*y,y*.018,0,Math.PI*2);c.fill();c.stroke()
    }
   }
  }
  function stop(){
   trace([]);v.srcObject=null
   cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());tracker?.close();tracker=undefined
   handler.current([],performance.now())
  }
  function fail(error?:unknown){
   if(!active)return
   const name=error instanceof Error?error.name:''
   const running=stream?.getVideoTracks()[0]?.readyState==='live'&&v.readyState>=2
   active=false;stop();markOffline(true)
   if(running){
    tell('手势识别失败，已关闭相机 · '+(error instanceof Error?error.message.slice(0,80):'请重试'));return
   }
   tell(name==='NotAllowedError'?'相机权限被拒绝，请在系统与浏览器允许相机。':name==='NotReadableError'?'摄像头被占用或无法读取。':name==='NotFoundError'?'未检测到摄像头。':'相机未启动，请使用独立 Edge 或 Chrome 并检查设备。')
  }
  function tick(now:number){
   if(!active||!tracker)return
   try{
    if(v.readyState>=2&&time!==v.currentTime){
     time=v.currentTime
     const result=tracker.detectForVideo(v,now)
     lastFrame=now
     const hands=track(result.landmarks,result.worldLandmarks,v.videoWidth/v.videoHeight,now)
     trace(hands);handler.current(hands,now)
     tell(hands.length?'已识别 '+hands.length+' 只手':'请让整只手入镜')
    }else if(lastFrame&&now-lastFrame>360){
     trace([]);handler.current([],now);tell('等待新画面');lastFrame=0
    }
    frame=requestAnimationFrame(tick)
   }catch(e){console.error(e);fail(e)}
  }
  async function start(){
   markOffline(false);tell('正在打开摄像头…')
   if(!navigator.mediaDevices?.getUserMedia)throw Error('没有相机接口')
   stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:device?{exact:device}:undefined,width:{ideal:640},height:{ideal:480}},audio:false})
   if(!active){stream.getTracks().forEach(t=>t.stop());return}
   stream.getVideoTracks()[0].onended=fail
   v.srcObject=stream;await v.play()
   if(!active)return
   void navigator.mediaDevices.enumerateDevices().then(ds=>{if(active)list(ds.filter(d=>d.kind==='videoinput'))}).catch(()=>{})
   stream.getVideoTracks()[0].onmute=()=>{if(active){handler.current([],performance.now());tell('相机暂停输出，请检查隐私挡板或切换镜头。')}}
   if(!active)return
   tell('正在加载本机手部模型…')
   const model=await handTracker()
   if(!active){model.close();return}
   tracker=model;frame=requestAnimationFrame(tick)
  }
  function suspend(){if(document.hidden){active=false;stop();markOffline(true);tell('页面已隐藏，重新开启手势可恢复')}}
  document.addEventListener('visibilitychange',suspend)
  void start().catch(fail)
  return ()=>{active=false;document.removeEventListener('visibilitychange',suspend);stop()}
 },[retry,device])
 return <div><div hidden={offline} style={{position:'relative',height:134}}><video muted playsInline ref={video} style={{width:'100%',height:134,objectFit:'contain',transform:'scaleX(-1)',background:'#232325'}}/><canvas ref={overlay} style={{position:'absolute',inset:0,height:134,width:'100%',objectFit:'contain',background:'transparent',pointerEvents:'none'}}/></div><small role="status">{offline?status:warning||status}</small><button onClick={()=>again(retry+1)}>重启相机</button>
 {devices.length>1&&<select aria-label="选择手势镜头" value={device} onChange={e=>choose(e.target.value)}><option value="">默认镜头</option>{devices.map((d,i)=><option key={i} value={d.deviceId}>{d.label||'镜头 '+(i+1)}</option>)}</select>}</div>
}

type Props={camera:boolean,commitHem:(b:Batch,signal:AbortSignal)=>Promise<boolean>,undo?:()=>void,p:Project,urls:Record<string,string>,side:string,chooseSide:(s:string)=>void,preview:(b:Batch)=>Project,commit:(b:Batch)=>boolean,batch:(ops:Batch['operations'])=>Batch}
// Camera frames update the pointers, not the garment textures.
const AirGarment=memo(function AirGarment({p,side,selected,urls,air}:Pick<Props,'p'|'side'|'urls'>&{selected:string,air?:RefObject<Control|null>}){
 return <Canvas lit air={air} p={p} urls={urls} side={side} selected={selected} select={()=>{}} move={()=>{}} zoom={100}/>
})
export function Hands({camera,p,side,chooseSide,urls,preview,commit,commitHem,batch,undo}:Props){
 const loop=canDrawOpening(p.template)
 const [hint,note]=useState(loop?'在一片内画圈，回到起点直接剪空':camera?'举手即可操作':'从衣身左侧或右侧边缘开始横划'),[mode,label]=useState(camera?'等待手势':loop?'画圈剪空':'鼠标或手指裁短')
 const [candidate,show]=useState<Project>(),[hands,point]=useState<Hand[]>([]),[selected,pick]=useState('')
 const [stroke,line]=useState<Sample[]>([]),[target,aim]=useState(0)
 const pending=useRef<AbortController|undefined>(undefined),pointer=useRef<number|null>(null)
 const [saving,save]=useState(false)
 const lastPoint=useRef<Sample|undefined>(undefined),swept=useRef(false)
 const viewer=useRef<Control|null>(null),view=useRef(airView()),actions=useRef(airActions())
 const previous=useRef({yaw:0,pitch:0,zoom:1}),flat=useRef(false)
 const animation=useRef(0),[turn,stage]=useState<number>(),messageUntil=useRef(0)
 const drag=useRef<Sample|undefined>(undefined),offset=useRef({x:0,y:0}),sheet=useRef<HTMLDivElement>(null)
 const face=side==='front'?'正面':'背面',other=side==='front'?'背面':'正面'
 const [cursor,second]=hands
 useEffect(()=>()=>{cancelAnimationFrame(animation.current);pending.current?.abort()},[])
 function translate(x:number,y:number){
  const limit=(v:number)=>Math.min(.32,Math.max(-.32,v))
  offset.current={x:limit(x),y:limit(y)}
  if(sheet.current)sheet.current.style.transform='translate('+offset.current.x*100+'%,'+offset.current.y*100+'%)'
 }
 function clearPreview(){show(undefined);pick('');line([]);drag.current=undefined}
 function neutral(){
  view.current=airView();previous.current={yaw:0,pitch:0,zoom:1}
 }
 function reset(){
  clearPreview();neutral();actions.current=airActions();translate(0,0)
  flat.current=false;viewer.current?.view(true,0,0);point([]);messageUntil.current=0
  note('视角已回正');label('观察')
 }
 function flip(){
  if(animation.current)return
  const from=previous.current
  const angle=Math.atan2(Math.sin(from.yaw),Math.cos(from.yaw))
  // If the garment is already turned away, pass through the front to
  // reach the other face. Finishing a few degrees of spin is ambiguous.
  const stop=Math.PI*Math.sign(angle||1)*(Math.abs(angle)>Math.PI*.62?-1:1)
  const began=performance.now()
  actions.current=airActions();clearPreview();point([]);flat.current=false
  label('翻面');note(face+' → '+other)
  function animate(now:number){
   const f=Math.min(1,Math.max(0,(now-began)/Math.max(580,Math.abs(stop-angle)*175))),t=f*f*(3-2*f)
   const yaw=angle+(stop-angle)*t
   viewer.current?.view(true,yaw,from.pitch*(1-t),1+(from.zoom-1)*(1-t))
   stage(Math.round(t*100))
   if(f<1)animation.current=requestAnimationFrame(animate)
   else{
    animation.current=0;stage(undefined);neutral()
    chooseSide(side==='front'?'back':'front')
    note('已翻到'+other);label('观察');messageUntil.current=now+600
   }
  }
  animation.current=requestAnimationFrame(animate)
 }
 async function applyCut(b:Batch){
  const task=pending.current=new AbortController()
  save(true);label('裁短前后片');note('正在更新正背面贴图…')
  try{
   const ok=await commitHem(b,task.signal)
   if(!task.signal.aborted)note(ok?'已裁短 · 可撤销':'请检查锁定图层和衣片边界')
  }catch(e){if(!task.signal.aborted)note((e as Error).message.slice(0,64))}
  finally{
   if(!task.signal.aborted){pending.current=undefined;save(false);messageUntil.current=performance.now()+1500}
  }
 }
 function update(raw:Hand[],now:number){
  if(animation.current||pending.current)return
  point(raw)
  const local=raw.map(h=>({...h,x:h.x-offset.current.x,y:h.y-offset.current.y}))
  const event=actions.current(local,now,p,side)
  const h=raw[0]
  if(event.kind==='view'){
   clearPreview()
   if(raw.length===1&&h.fist){
    view.current([],now);label('握拳移手');note('视角保持 · 松手继续');return
   }
   if(raw.length===1&&h.pointing){
    // Show the same flat coordinates that the next pinch will hit.
    if(!flat.current){viewer.current?.view(false,0,0);flat.current=true;neutral()}
    const item=handTarget(p,side,local[0])
    if(item)pick(item.id)
    label(item?.label??'食指瞄准')
    note(item?.locked?'当前部件已锁定':item?'捏合抓取 · 另一只手可加入旋转':'指向印花或首饰 · 空处捏合平移')
    return
   }
   const state=view.current(raw,now)
   if(!h){if(now>=messageUntil.current){label('等待手势');note('手移出画面时取消未完成的编辑')}return}
   if(state.flip){flip();return}
   const {yaw,pitch,zoom}=state,before=previous.current
   const changed=Math.abs(yaw-before.yaw)+Math.abs(pitch-before.pitch)+Math.abs(zoom-before.zoom)>.006
   const fallback=changed?viewer.current?.view(true,yaw,pitch,zoom)===false:hint.startsWith('二维平移')
   if(changed){previous.current=state;flat.current=false}
   if(now<messageUntil.current)return
   label(raw.length===2?'双手缩放':h.middlePinch?'单手缩放 · 上推放大':'单手环视')
   const degree=(a:number)=>Math.round(a*180/Math.PI)%360+'°'
   note((fallback?'二维平移':'水平 '+degree(yaw)+' · 俯仰 '+degree(pitch))+' · '+Math.round(zoom*100)+'%')
   return
  }
  // Release the previous viewing anchor while the pointer owns a drag.
  view.current([],now)
  if(event.kind==='pan'){
   if(!drag.current)drag.current=local[0]
   translate(h.x-drag.current.x,h.y-drag.current.y)
   label('平移整件');note('松开停在这里 · 仅调整视图')
   return
  }
  drag.current=undefined
  if(event.kind==='point'){
   clearPreview()
   if(now>=messageUntil.current){label('指向');note(event.text)}
   return
  }
  // A cut or grab uses the same coordinates as the flat design and the
  // mirrored camera cursor. Never project a cut onto a rotated silhouette.
  if(!flat.current){viewer.current?.view(false,0,0);flat.current=true;neutral()}
  if(event.kind==='loop'){
   aim(event.path[0].x);line(event.path);label('闭合剪空')
   note('回到起点圆圈自动剪下 · 中途松开取消')
   return
  }
  if(event.kind==='cut'){
   const forward=event.path[0].x<=event.lo+.045
   const goal=forward?event.hi:event.lo,start=forward?event.lo:event.hi
   const percent=Math.max(0,Math.min(99,Math.round(100*(event.path.at(-1)!.x-start)/(goal-start))))
   aim(goal);line(event.path);label('剪裁下摆 · '+percent+'%')
   note(forward?'向右划过衣身，切下下片 →':'← 向左划过衣身，切下下片')
   return
  }
  try{
   const b=batch(event.ops)
   if(!event.final){
    show(preview(b));pick(event.id);label(event.label)
    const op=event.ops.find(o=>o.type==='edit'&&o.target===event.id)
    const start=p.parts.find(a=>a.id===event.id)
    const patch=op?.type==='edit'?op.patch:undefined
    const scale=start&&patch?.sizeXY?Math.round(100*patch.sizeXY[0]/start.sizeXY[0]):100
    const degrees=Math.round(patch?.rotationDeg??start?.rotationDeg??0)
    note(event.label==='双手变换'?scale+'% · '+degrees+'° · 双手松开应用':'另一只手捏合可缩放旋转 · 松开应用')
   }else{
    clearPreview()
    if(pointer.current!==null)swept.current=true
    if(!loop&&p.template.traced&&event.ops.some(op=>op.type==='template')){void applyCut(b);return}
    const ok=commit(b)
    label(ok?event.label:'操作未应用')
    note(ok?'已完成 · 可撤销':'请检查锁定图层和衣片边界')
    messageUntil.current=now+1350
   }
  }catch(e){clearPreview();note((e as Error).message.slice(0,60));messageUntil.current=now+950}
 }
 function draw(e:React.PointerEvent<SVGSVGElement>){
  if(e.pointerId!==pointer.current)return
  const box=e.currentTarget.getBoundingClientRect()
  const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
  // A quick touchscreen swipe may deliver only two pointer events. Fill
  // the segment only for a captured pointer, never across lost hand frames.
  const start=lastPoint.current??{x,y}
  const steps=Math.min(24,Math.max(1,Math.ceil(Math.hypot(x-start.x,y-start.y)/.055)))
  lastPoint.current={x,y}
  for(let i=1;i<=steps&&!swept.current;i++){
   update([{x:start.x+(x-start.x)*i/steps,y:start.y+(y-start.y)*i/steps,pinch:1,scissors:true,gap:1,spread:false,angle:0}],performance.now())
  }
 }
 function finish(e:React.PointerEvent<SVGSVGElement>){
  if(pointer.current!==e.pointerId)return
  pointer.current=null;actions.current=airActions();clearPreview();point([])
  if(!pending.current&&performance.now()>=messageUntil.current){label(camera?'等待手势':loop?'画圈剪空':'划线裁短');note('裁线未完成，原衣已保留')}
 }
 const dot=(h:Hand)=><circle cx={h.x*590} cy={h.y*590} r={9} stroke="white" strokeWidth="2" fill={h.pinch<.32?'#c25616':stroke.length?'#a33820':'#007962'}/>
 const hit=selected?(candidate??p).parts.find(item=>item.id===selected):undefined
 const faceLabel=turn===undefined?face:face+' → '+other+'  '+turn+'%'
 return <div className="orbit"><div className="airStage">
 <div ref={sheet} style={{position:'absolute',inset:0}}>
 <AirGarment air={viewer} p={candidate??p} urls={urls} side={side} selected={selected}/>
 </div>
 <svg width="100%" height="100%" viewBox="0 0 590 590" aria-label={loop?'闭合轮廓剪空':'沿下摆横划裁短'} style={{position:'absolute',inset:0,pointerEvents:'auto',touchAction:'none',cursor:'crosshair'}}
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0||pending.current||animation.current||pointer.current!==null)return
  lastPoint.current=undefined;swept.current=false;messageUntil.current=0
  actions.current=airActions(Infinity);clearPreview();pointer.current=e.pointerId
  e.currentTarget.setPointerCapture(e.pointerId);draw(e)
 }} onPointerMove={draw} onPointerUp={e=>{draw(e);finish(e)}} onPointerCancel={finish} onLostPointerCapture={finish}>
 {hit&&<g transform={'translate('+((hit.anchorXY[0]+offset.current.x)*590)+' '+((hit.anchorXY[1]+offset.current.y)*590)+') rotate('+hit.rotationDeg+')'}>
 <rect x={-hit.sizeXY[0]*295-5} y={-hit.sizeXY[1]*295-5} width={hit.sizeXY[0]*590+10} height={hit.sizeXY[1]*590+10} rx="6" stroke={hit.locked?'#ab4624':'#146559'} strokeWidth="2" fill="none" strokeDasharray={candidate?undefined:'6 4'}/></g>}
 {stroke.length>0&&<g transform={'translate('+offset.current.x*590+' '+offset.current.y*590+')'}>
 <line x1={stroke.at(-1)!.x*590} x2={target*590} y1={stroke.at(-1)!.y*590} y2={(loop?stroke[0]:stroke.at(-1)!).y*590} stroke="#a33820" strokeWidth="2" strokeDasharray="3 5"/>
 <circle cx={target*590} cy={(loop?stroke[0]:stroke.at(-1)!).y*590} r="12" stroke="#a33820" strokeWidth="3" fill="white"/>
 <polyline points={stroke.map(q=>q.x*590+','+q.y*590).join(' ')} stroke="white" fill="none" strokeWidth="5"/>
 <polyline points={stroke.map(q=>q.x*590+','+q.y*590).join(' ')} stroke="#a33820" fill="none" strokeDasharray="6 3" strokeWidth="2"/></g>}
 {cursor&&second&&<><line x1={cursor.x*590} y1={cursor.y*590} x2={second.x*590} y2={second.y*590} stroke="#364253" strokeDasharray="6 4"/>
 <circle cx={(cursor.x+second.x)*295} cy={(cursor.y+second.y)*295} r={6} stroke="#fff" fill="#146559"/>{dot(second)}</>}
 {cursor&&dot(cursor)}
 </svg>
 <span className="airFace">{faceLabel}</span>
 {camera&&cursor&&turn===undefined&&<span className="airFeedback">{mode}{candidate&&second?' · '+hint.split(' · 双手')[0]:''}</span>}
 {turn!==undefined&&<progress max={100} value={turn} aria-label="翻面进度"/>}
 </div><div className="airGuide">
 {camera&&<HandCamera onFrame={(hands,now)=>{if(pointer.current===null)update(hands,now)}}/>}
 <h3>{mode}</h3><p role="status">{hint}</p>
 <div className="airInstructions">
 {camera&&<><p><b>单手移动</b> 环视 · 翻掌换面 · 握拳可移手换位</p>
 <p><b>单手缩放</b> 中指与拇指捏合，其余手指伸开，上移放大、下移缩小。</p>
 <p><b>两手拉开</b> 放大 · 靠近缩小</p>
 <p><b>食指瞄准</b> 只伸食指，出现虚线框后捏合抓取。</p>
 <p><b>捏合拖动</b> 移动印花或首饰，空处平移视图。保持捏合，另一只手捏住后拉伸或旋转。双手松开应用。</p>
 {!loop&&<p><b>剪刀手</b> 从下摆一侧横划到圆点，直接裁短。也可用鼠标或手指横划，中途松开取消。</p>}</>}
 {loop&&<p>剪刀手、触屏或鼠标在同一片内画闭合图案。回到起点立即剪空{p.template.backPanels?'当前面':'正背两面'}，中途松开取消。可以回自由剪裁改节点。</p>}
 {!camera&&!loop&&<p>在衣身下半部横划到圆点，松手前划过另一侧会立即裁短正背面。中途松开可取消。全程无需摄像头。</p>}
 {!loop&&p.template.traced&&<p>单片照片裁短会将当前外观合成一层，可撤销。分片款请用照片编辑器。</p>}
 </div>
 <div><button disabled={saving||turn!==undefined} onClick={reset}>回正</button><button disabled={saving||turn!==undefined} onClick={flip}>翻到{other}</button>
 <button disabled={saving||!undo||turn!==undefined} onClick={()=>{reset();undo?.()}}>撤销</button></div>
 </div></div>
}
