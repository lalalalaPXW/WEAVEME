import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {guest} from '../guest'
import {detectPerson,surface,type Kind} from './TryImage'
import {diffuse,fitStyles,fitModels,tryMask,type FitStyle} from './TryDiffusion'
import {download} from './media'

const titles={detail:'保留设计细节',natural:'自然融合',ootd:'衣物参考',magic:'局部重绘',idm:'姿态贴合'}
type Shot={photo:HTMLCanvasElement,preview:HTMLCanvasElement,layer:HTMLCanvasElement,label:string,kind:Kind}
// The generative model needs context outside the hem. For a detailed
// long look, composite only inside the actual hem below the knee so the
// original trouser legs do not turn into a semi-transparent straight skirt.
function hemComposite(photo:HTMLCanvasElement,layer:HTMLCanvasElement,image:HTMLImageElement,hip:number,ankle:number,style:FitStyle){
 const {width:w,height:h}=photo,leg=ankle-hip
 if(leg<h*.18)return image
 const alpha=surface(w,h),final=surface(w,h)
 // Natural mode already had space to denoise around the garment boundary.
 // Composite back against a tighter silhouette so the feathered model mask
 // cannot darken uncovered trousers or leave a halo beside an angled hem.
 const natural=style==='natural'
 const fade=alpha.createLinearGradient(0,hip+leg*(natural?.23:.46),0,hip+leg*(natural?.58:.82))
 fade.addColorStop(0,'white');fade.addColorStop(1,'rgba(255,255,255,0)')
 alpha.fillStyle=fade;alpha.fillRect(0,0,w,h)
 alpha.filter='blur('+Math.min(4,Math.max(1,leg*(natural?.002:.006)))+'px)'
 alpha.drawImage(layer,0,0);alpha.filter='none'
 alpha.globalCompositeOperation='source-in'
 alpha.drawImage(image,0,0)
 final.drawImage(photo,0,0);final.drawImage(alpha.canvas,0,0)
 return final.canvas
}
// In natural mode, the segmentation may join a long dress and the original
// trousers into one island. Limit the model's editable area before denoising.
// Let it repaint edges, but leave space outside the projected skirt intact.
function limitNaturalHem(mask:HTMLCanvasElement,layer:HTMLCanvasElement,hip:number,ankle:number){
 const {width:w,height:h}=mask,leg=ankle-hip
 if(leg<h*.18)return
 const g=surface(w,h),m=mask.getContext('2d')!
 g.filter='blur('+Math.max(2,Math.min(10,leg*.015))+'px)'
 g.drawImage(layer,0,0)
 const alpha=g.getImageData(0,0,w,h).data
 const frame=m.getImageData(0,0,w,h)
 for(let y=Math.max(0,Math.floor(hip+leg*.18));y<h;y++){
  const falloff=Math.max(0,1-(y-hip-leg*.18)/(.25*leg))
  for(let x=0;x<w;x++){
   const k=4*(y*w+x)
   const coverage=Math.min(1,Math.max(0,(alpha[k+3]-10)/64))
   const weight=falloff+(1-falloff)*coverage
   frame.data[k]=frame.data[k+1]=frame.data[k+2]=frame.data[k]*weight
  }
 }
 m.putImageData(frame,0,0)
}
export function FrozenRoom({shot,close}:{shot:Shot,close:()=>void}){
 const {photo,preview,layer,label,kind}=shot
 const [style,choose]=useState<FitStyle>('detail')
 const [continueFit,setContinueFit]=useState(false)
 const [results,store]=useState<Partial<Record<FitStyle,HTMLImageElement|HTMLCanvasElement>>>({})
 const baseImage=style==='magic'&&continueFit&&results.ootd instanceof HTMLImageElement?results.ootd.src:undefined
 const result=results[style]
 const alternatives=fitStyles(kind).filter(k=>k!==style&&results[k])
 const [busy,work]=useState(false),[error,warn]=useState(''),[seconds,clock]=useState(0)
 const [compare,reveal]=useState(false),[split,divide]=useState(50),[base,pick]=useState('preview')
 const selected=alternatives.find(k=>k===base)??alternatives[0]
 const other=results[selected],otherName=titles[selected]
 const compareResult=base!=='preview'&&base!=='photo'
 const output=useRef<HTMLCanvasElement>(null),overlay=useRef<HTMLCanvasElement>(null)
 const job=useRef<AbortController|null>(null)
 const {width:w,height:h}=photo
 useEffect(()=>()=>job.current?.abort(),[])
 useEffect(()=>{
  if(!busy)return
  const now=Date.now(),timer=setInterval(()=>clock(Math.floor((Date.now()-now)/1000)),1000)
  return ()=>clearInterval(timer)
 },[busy])
 useLayoutEffect(()=>{
  const canvas=output.current!
  canvas.getContext('2d')!.drawImage(result??preview,0,0)
  if(result)canvas.dataset.result='ready'
  else delete canvas.dataset.result
 },[result,preview])
 useLayoutEffect(()=>{
  if(!overlay.current||!compare)return
  const g=overlay.current.getContext('2d')!,x=Math.round(w*split/100)
  g.clearRect(0,0,w,h)
  if(x>0)g.drawImage(compareResult&&other?other:base==='photo'?photo:preview,0,0,x,h,0,0,x,h)
  if(x>0&&x<w){g.fillStyle='#fff';g.fillRect(x-1,0,2,h)}
 },[compare,split,base,compareResult,photo,preview,other,w,h])
 async function polish(){
  if(guest||job.current)return
  const task=job.current=new AbortController(),signal=AbortSignal.any([task.signal,AbortSignal.timeout(style==='idm'?750000:370000)])
  work(true);warn('');clock(0)
  try{
   const person=await detectPerson(photo)
   signal.throwIfAborted()
   if(!person.segmented||!person.body)throw Error('未能可靠分离人物与衣服，请换一帧')
   const mask=tryMask(person,layer,kind,style)
   // Keep shoes and the floor beyond the ankle landmarks out of long looks.
   let bounds:{hip:number,ankle:number}|undefined
   if(kind!=='upper'){
    const [a,b]=person.landmarks.slice(27,29)
    if(a&&b&&Math.min(a.visibility,b.visibility)>.6){
     const g=mask.getContext('2d')!
     const hip=(person.landmarks[23].y+person.landmarks[24].y)*.5*h
     const ankle=Math.max(a.y,b.y)*h,leg=Math.max(24,ankle-hip)
     // A hard crop through both trouser legs produced a horizontal line.
     // Taper the editing weight towards the heel while keeping toes intact.
     if(kind==='overall')bounds={hip,ankle}
     if(kind==='overall'&&style==='natural')limitNaturalHem(mask,layer,hip,ankle)
     const blend=g.createLinearGradient(0,ankle-leg*(bounds&&style==='detail' ? .01 : .09),0,ankle+leg*.12)
     blend.addColorStop(0,'rgba(0,0,0,0)')
     blend.addColorStop(.5,'rgba(0,0,0,.45)')
     blend.addColorStop(1,'black')
     g.fillStyle=blend;g.fillRect(0,0,w,h)
    }
   }
   const image=await diffuse(person,{thumb:layer.toDataURL()},layer,kind,style,signal,mask,baseImage)
   signal.throwIfAborted()
   const output=bounds?hemComposite(photo,layer,image,bounds.hip,bounds.ankle,style):image
   store(previous=>({...previous,[style]:output}));reveal(false)
  }catch(e){
   if(!task.signal.aborted)warn(signal.aborted?'等待超时，可返回试衣。':e instanceof TypeError?'未连接本机推理服务，请使用「启动织我工作室.cmd」。':e instanceof Error?e.message:'本机生成失败')
  }finally{
   if(!task.signal.aborted){job.current=null;work(false)}
  }
 }
 return <div className="freezeBox">
  <div className="freezeStage">
   <canvas width={w} height={h} ref={output} aria-label="精修成片"/>
   {compare&&<canvas width={w} height={h} ref={overlay} aria-hidden="true"/>}
  </div>
  <div className="freezeTools">
   <button onClick={close}>回到试衣</button>
   <h3>本机精修</h3>
   <p>{label}</p>
   <div className="motionBar">{fitStyles(kind).map(m=><button key={m} aria-pressed={m===style} disabled={busy} onClick={()=>{if(style!==m){choose(m);setContinueFit(false);reveal(false);pick('preview');warn('')}}}>{titles[m]}</button>)}</div>
   <p>{style==='idm'?'IDM-VTON · 限非商业。结合人物分区和上装投影生成，袖口、图案可能改变。':style==='magic'?'MagicClothing · 限非商业。按当前上装的投影和遮罩重绘，细小图案可能变化。':style==='ootd'?'OOTDiffusion HD · 限非商业。参考定格上装的颜色和结构重绘，细节可能变化。':style==='detail'?'依据当前衣物投影保留轮廓、图案和装饰。':'让模型重新估计衣褶和边缘，图案与版型可能改变。'}</p>
   {other&&<p>{result?'已生成多个版本，可在前后对照中选择。':otherName+'已生成，可切回查看。当前显示试穿预览。'}返回试衣后清除本帧结果。</p>}
   {style==='magic'&&results.ootd&&<label><input type="checkbox" aria-label="沿用衣物参考" disabled={busy} checked={continueFit} onChange={e=>setContinueFit(e.target.checked)}/>沿用衣物参考的版型，轻度重绘</label>}
   <small>点击生成后，将这一帧、衣物投影{baseImage?'、衣物参考结果':''}{style==='idm'?'、人物范围':''}和局部遮罩交给本机 {fitModels[style]} 服务。只处理这一张图。生成可能需要数分钟，返回会停止等待，已开始的计算可能继续。</small>
   <div className="motionBar">
    <button className="freezeLaunch" disabled={busy} onClick={polish}>{busy?'精修中 · '+seconds+' 秒':result?'重新生成':'在本机生成'}</button>
    {result&&<button onClick={()=>output.current?.toBlob(b=>{if(b)download(b,'织我精修.png')})}>保存精修图</button>}
   </div>
   {error&&<div role="alert">{error}</div>}
   {result&&<>
    <div className="motionBar">
     <button aria-pressed={compare} onClick={()=>reveal(!compare)}>前后对照</button>
     {compare&&<select aria-label="对照内容" value={base} onChange={e=>pick(e.target.value)}><option value="preview">试穿预览</option><option value="photo">人物原片</option>{alternatives.map(k=><option key={k} value={k}>{titles[k]}</option>)}</select>}
    </div>
    {compare&&<label className="motionRange">精修分界<input aria-label="精修分界" type="range" min="0" max="100" value={split} onChange={e=>divide(+e.target.value)}/>{split}%</label>}
    <small>{compare&&compareResult?'左侧为'+otherName+'，右侧为当前版本。':''}保存的是整张当前精修图。请核对手指、衣摆与图案。</small>
   </>}
  </div>
 </div>
}
