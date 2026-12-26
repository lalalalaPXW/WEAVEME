import {workstation} from '../guest'
import {useEffect,useRef,useState} from 'react'
import {zipSync} from 'fflate'
import {surface} from './TryImage'
import {paintMask,recordClip,frameDelay,type Stroke} from './clipTools'
import {coverEdges} from './clipFill'
import {download} from './media'
import type {ClipFrame} from './motionLive'

type Point=[number,number,number,number]
function compose(frame:ClipFrame,index:number,atlas:HTMLCanvasElement|undefined,mode:string,strokes:Stroke[]){
 const {raw,look}=frame,{width:w,height:h}=raw
 const ctx=surface(w,h)
 if(mode==='原片'||mode==='试穿'||!atlas){
  ctx.drawImage(mode==='原片'?raw:look,0,0)
  return ctx.canvas
 }
 ctx.drawImage(atlas,0,index*h,w,h,0,0,w,h)
 paintMask(ctx,index,strokes)
 if(mode==='遮罩')return ctx.canvas
 const mask=ctx.getImageData(0,0,w,h)
 for(let i=0;i<mask.data.length;i+=4)mask.data[i+3]=mask.data[i]
 ctx.putImageData(mask,0,0)
 const keep=mode==='保留前景'
 let patch=keep?raw:look
 if(mode==='补齐旧衣露边'){
  const temp=surface(w,h)
  temp.drawImage(look,0,0)
  const image=temp.getImageData(0,0,w,h)
  temp.drawImage(raw,0,0)
  coverEdges(temp.getImageData(0,0,w,h).data,image.data,mask.data,frame.layer)
  temp.putImageData(image,0,0);patch=temp.canvas
 }
 ctx.globalCompositeOperation='source-in'
 ctx.drawImage(patch,0,0)
 ctx.globalCompositeOperation='destination-over'
 ctx.drawImage(keep?look:raw,0,0)
 return ctx.canvas
}
async function bytes(image:HTMLCanvasElement){
 const blob=await new Promise<Blob|null>(resolve=>image.toBlob(resolve))
 if(!blob)throw Error('导出失败，请重试')
 return new Uint8Array(await blob.arrayBuffer())
}
export function ClipEditor({frames,close}:{frames:ClipFrame[],close:()=>void}){
 const [idx,seek]=useState(Math.floor(frames.length/2)),[points,set]=useState<Point[]>([])
 const [positive,include]=useState(true),[atlas,save]=useState<HTMLCanvasElement>()
 const [mode,view]=useState('原片'),[playing,play]=useState(false)
 const [strokes,paint]=useState<Stroke[]>([]),[redo,undo]=useState<Stroke[]>([])
 const [brush,draw]=useState<'补选'|'擦除'|''>(''),[diameter,resize]=useState(12)
 const drawing=useRef<{id:number,stroke:Stroke}|null>(null)
 const [busy,wait]=useState(false),[note,tell]=useState('')
 const canvas=useRef<HTMLCanvasElement>(null),ctrl=useRef<AbortController|null>(null)
 const current=frames[idx],{width,height}=current.raw
 useEffect(()=>()=>ctrl.current?.abort(),[])
 useEffect(()=>{
  if(!playing)return
  const timer=window.setTimeout(()=>seek((idx+1)%frames.length),frameDelay(frames,idx))
  return ()=>clearTimeout(timer)
 },[idx,playing,frames,current])
 useEffect(()=>{
  canvas.current!.getContext('2d')!.drawImage(compose(current,idx,atlas,mode,strokes),0,0)
 },[idx,current,atlas,mode,strokes])
 function change(next:Point[]){
  if(strokes.length&&!confirm('修改跟踪点会清除手绘的遮罩修正，继续吗？'))return
  set(next);save(undefined);view('原片');play(false);tell('');paint([]);undo([]);draw('')
 }
 const ready=points.length>0&&points.every(([i])=>points.some(([j,,,k])=>j===i&&k))
 async function track(){
  if(strokes.length&&!confirm('重新跟踪会替换手绘修正，继续吗？'))return
  const job=ctrl.current=new AbortController()
  wait(true);play(false);tell('正在本机双向跟踪，画面只发送到本机服务…')
  try{
   const r=await workstation('track-video',{method:'POST',redirect:'error',credentials:'omit',
    headers:{'Content-Type':'application/json','X-Weaveme-Local':'track-video'},signal:job.signal,
    body:JSON.stringify({user_consent_upload:true,frames:frames.map(f=>f.raw.toDataURL('image/jpeg',.94)),points})})
   if(r.status===409)throw Error('本机模型正忙，请稍后重试')
   if(r.status===503)throw Error('请先安装 SAM 2.1 和本机试衣环境')
   if(!r.ok||r.headers.get('Content-Type')!=='image/png')throw Error('跟踪未完成，请在目标中心补点后重试')
   const bitmap=await createImageBitmap(await r.blob())
   try{
    if(bitmap.width!==width||bitmap.height!==height*frames.length)throw Error('帧尺寸不一致')
    if(job.signal.aborted)return
    const out=surface(width,height*frames.length)
    out.drawImage(bitmap,0,0);save(out.canvas);paint([]);undo([]);draw('');view('保留前景')
    tell('已跟踪 '+frames.length+' 帧 · 可在原片补点后重新跟踪')
   }finally{bitmap.close()}
  }catch(e){
   if(!job.signal.aborted)tell(e instanceof TypeError?'请用「启动织我工作室」打开本机服务。原试穿画面仍可用。':(e as Error).message)
  }finally{if(!job.signal.aborted)wait(false)}
 }
 function position(e:React.PointerEvent<HTMLCanvasElement>):[number,number]{
  const r=e.currentTarget.getBoundingClientRect()
  return [(e.clientX-r.left)/r.width*width,(e.clientY-r.top)/r.height*height]
 }
 function showMode(m:string){view(m);play(false);if(m==='原片'||m==='试穿')draw('')}
 async function exportClip(){
  const job=ctrl.current=new AbortController()
  wait(true);play(false);draw('');tell('正在按采样时间导出，请保持窗口在前台…')
  try{
   const data=await recordClip(frames,i=>compose(frames[i],i,atlas,mode,strokes),job.signal)
   if(!job.signal.aborted){download(data,mode==='试穿'?'织我-试穿片段.webm':'织我-修正片段.webm');tell('已导出无声 WebM，精确帧请使用逐帧导出。')}
  }catch(e){if(!job.signal.aborted)tell((e as Error).message)}
  finally{if(!job.signal.aborted)wait(false)}
 }
 async function exportFrames(){
  play(false);wait(true)
  try{
   const files:Record<string,Uint8Array>={}
   for(const [i,f] of frames.entries()){
    const tag=String(i+1).padStart(2,'0')+'-'+Math.round(f.time*1000)+'ms.png'
    if(mode==='试穿'){files['试穿/'+tag]=await bytes(f.look);continue}
    files['修正/'+tag]=await bytes(compose(f,i,atlas,mode,strokes))
    files['遮罩/'+tag]=await bytes(compose(f,i,atlas,'遮罩',strokes))
   }
   download(new Blob([new Uint8Array(zipSync(files,{level:0}))],{type:'application/zip'}),mode==='试穿'?'织我-试穿帧.zip':'织我-遮挡修正.zip')
  }catch{tell('导出失败，请重试')}finally{wait(false)}
 }
 return <>
 <div className="motionViewer">
  <div className="motionBar"><button onClick={close}>返回试衣</button><button disabled={busy} onClick={()=>play(!playing)}>{playing?'暂停回看':'循环回看'}</button>
   <span>第 {idx+1} / {frames.length} 帧 · {current.time.toFixed(2)} 秒</span></div>
  <div className="clipSheet" style={{aspectRatio:width+'/'+height,maxWidth:(width/height*55)+'dvh'}}>
   <canvas aria-label="视频选区" ref={canvas} width={width} height={height} style={{touchAction:brush?'none':'auto',cursor:brush?'crosshair':'pointer'}}
   onPointerDown={e=>{
    if(!e.isPrimary||e.button!==0||!brush||!atlas||busy||playing)return
    if(strokes.length>=128){tell('本段最多保留 128 笔。请先撤回一笔。');return}
    e.currentTarget.setPointerCapture(e.pointerId)
    const stroke={frame:idx,diameter,add:brush==='补选',path:[position(e)]}
    drawing.current={id:e.pointerId,stroke}
    paint(prev=>[...prev,stroke]);undo([])
   }}
   onPointerMove={e=>{
    const pen=drawing.current
    if(!pen||pen.id!==e.pointerId||pen.stroke.frame!==idx||!e.currentTarget.hasPointerCapture(e.pointerId)||pen.stroke.path.length>=1024)return
    const pos=position(e),last=pen.stroke.path.at(-1)!
    if(Math.hypot(pos[0]-last[0],pos[1]-last[1])<1)return
    const stroke={...pen.stroke,path:[...pen.stroke.path,pos]}
    pen.stroke=stroke
    paint(prev=>[...prev.slice(0,-1),stroke])
   }}
   onLostPointerCapture={()=>{drawing.current=null}}
   onClick={e=>{
    if(busy||playing||mode!=='原片')return
    if(points.length>=32){tell('最多 32 个点，请先撤回一个');return}
    const r=e.currentTarget.getBoundingClientRect()
    change([...points,[idx,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,positive?1:0]])
   }}/>
   {mode==='原片'&&!playing&&points.filter(([i])=>i===idx).map(([,x,y,k],i)=><b key={i} style={{left:x*100+'%',top:y*100+'%',background:k?'#1c7266':'#aa392c'}}>{k?'+':'−'}</b>)}
  </div>
  <div className="clipStrip">{frames.map((_,i)=><button key={i} aria-label={'跳到第 '+(i+1)+' 帧'} aria-pressed={i===idx} onClick={()=>{play(false);seek(i)}}>{i+1}{points.some(p=>p[0]===i)?'·':''}{strokes.some(s=>s.frame===i)?'✎':''}</button>)}</div>
 </div>
 <div className="motionControls">
  <h3>视频遮挡修正</h3>
  <p>在原片点选要保留的手臂、包或发丝。可切到其他帧给同一目标补点，每个标记帧至少一个选取点。</p>
  <fieldset disabled={busy}>
   <div className="motionBar">{[true,false].map(v=><button key={+v} aria-pressed={positive===v&&mode==='原片'} onClick={()=>{showMode('原片');include(v)}}>{v?'选取 +':'排除 −'}</button>)}
    <button disabled={!points.length} onClick={()=>change(points.slice(0,-1))}>撤回一点</button><button onClick={()=>change([])}>重选</button></div>
   <p>仅在点击跟踪后，将本段的 {frames.length} 帧原片送至本机 SAM 2.1。短片离线处理，退出后释放选区。</p>
   <button className="freezeLaunch" disabled={!ready} onClick={track}>向前后帧跟踪</button>
   <div className="motionBar">{['原片','试穿','遮罩','保留前景','只在选区试穿','补齐旧衣露边'].map((m,i)=><button key={m} aria-pressed={mode===m} disabled={i>1&&!atlas} onClick={()=>showMode(m)}>{m}</button>)}</div>
   {atlas&&<details><summary>逐帧修边 · {strokes.length} 笔</summary>
    <p>在当前帧手绘修正。补选纳入遮罩，擦除保留原片。切换到「保留前景」时遮罩内显示原片。</p>
    <div className="motionBar">{(['补选','擦除'] as const).map(b=><button key={b} aria-pressed={b===brush} onClick={()=>{
     play(false);draw(brush===b?'':b)
     if(['试穿','原片'].includes(mode))view('遮罩')
    }}>{b}</button>)}
    <button disabled={!strokes.length} onClick={()=>{const last=strokes.at(-1)!;play(false);seek(last.frame);undo([...redo,last]);paint(strokes.slice(0,-1))}}>撤回一笔</button>
    <button disabled={!redo.length} onClick={()=>{const last=redo.at(-1)!;play(false);seek(last.frame);paint([...strokes,last]);undo(redo.slice(0,-1))}}>恢复一笔</button></div>
    <label>笔径 {diameter} px<input type="range" min="2" max="64" value={diameter} onChange={e=>resize(+e.target.value)}/></label>
   </details>}
   {mode==='补齐旧衣露边'&&<p>请先选中原衣。沿用原衣轮廓和明暗，以选区内试穿颜色填补露边，无法还原未覆盖的图案。</p>}
   {(mode==='试穿'||atlas&&['保留前景','只在选区试穿','补齐旧衣露边'].includes(mode))&&<>
    <button onClick={exportClip}>导出无声 WebM</button>
    <button onClick={exportFrames}>{mode==='试穿'?'导出试穿帧':'导出修正帧与遮罩'}</button>
   </>}
   {!atlas&&<p>选择「试穿」即可在浏览器导出当前片段，无需运行跟踪。</p>}
  </fieldset>
  <p role="status">{note}</p>
 </div>
 </>
}
