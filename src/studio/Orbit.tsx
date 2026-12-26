import {loadClothMaps} from './SwatchMaps'
import {loadRelief} from './PhotoRelief'
import {fresh,pattern} from '../modules/garments'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Fitting} from './Fitting'
import {renderer,type Form} from '../modules/surface'
import {Canvas} from './Canvas'
import {decode,download} from './media'
import type {Project} from '../contracts'

export async function texture(svg:SVGSVGElement,physical=false,separateDrapes=false){
 const copy=svg.cloneNode(true) as SVGSVGElement
 if(separateDrapes)copy.querySelectorAll('[data-drape]').forEach(t=>t.remove())
 if(physical)copy.querySelectorAll('[data-baked]').forEach(t=>t.remove())
 copy.removeAttribute('style')
 copy.setAttribute('width','1200');copy.setAttribute('height','1200')
 copy.querySelectorAll('[data-layer]').forEach(n=>n.remove())
 const src=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}))
 try{
  const img=await decode(src)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1200
  const ctx=canvas.getContext('2d')!
  ctx.drawImage(img,0,0)
  return ctx.getImageData(0,0,1200,1200)
 }finally{URL.revokeObjectURL(src)}
}
export function Orbit({p:original,urls,mode,switchMode,snapshot}:{snapshot?:(image:import('./TryImage').TryShot)=>void,p:Project,urls:Record<string,string>,mode:string,switchMode:(s:string)=>void}){

 const fitting=mode==='本人试穿'||mode==='实时试穿'
 const [style,choose]=useState(-1),[color,tint]=useState('')
 const p=useMemo(()=>{
  if(!fitting||style<0)return original
  const temp=fresh()
  temp.template=pattern(style)
  temp.parts.forEach(t=>t.color=color||['#234e53','#465775','#76364e'][[0,1,6].indexOf(style)]||'#55575e')
  return temp
 },[original,fitting,style,color])
 const [loaded,mark]=useState<Project>()
 const [shape,selectShape]=useState<Form>('平直')
 const [fabric,clean]=useState<ImageData[]>()
 const [textures,setTextures]=useState<ImageData[]>()
 const [angle,turn]=useState(.44),[pitch,tilt]=useState(.04),[zoom,scale]=useState(1)
 const [error,message]=useState('正在生成表面贴图…')
 const [render,load]=useState<ReturnType<typeof renderer>>()
 const root=useRef<HTMLDivElement>(null),target=useRef<HTMLCanvasElement>(null)
 const drag=useRef<{x:number,y:number,a:number,b:number}|null>(null)
 useEffect(()=>{
  let active=true
  const timeout=window.setTimeout(()=>{if(active)message('衣片载入较慢，可以返回二维工作台。')},12000)
  Promise.all([loadClothMaps(p,urls),loadRelief(p.parts,urls)]).then(()=>Promise.all(Array.from(root.current!.querySelectorAll('svg')).map((el,i)=>texture(el,i>=2,true)))).then(images=>{
   if(!active)return
   clearTimeout(timeout);mark(p);setTextures(images.slice(0,2));clean(images.length>2?images.slice(2):images.slice(0,2));message('')
  }).catch(()=>{clearTimeout(timeout);if(active)message('无法生成三维视图，请关闭后使用二维预览。')})
  return ()=>{clearTimeout(timeout);active=false}
 },[p,urls])
 useEffect(()=>{
  if(!textures||fitting)return
  const fn=renderer(target.current!,p,textures,mode==='人台'?shape:undefined)
  load(()=>fn)
 },[textures,mode,shape,p,fitting])
 useEffect(()=>{
  if(!render||fitting)return
  const id=requestAnimationFrame(()=>render(angle,pitch,zoom))
  return ()=>cancelAnimationFrame(id)
 },[angle,pitch,zoom,render,mode,fitting])
 return <div className="orbit">
 <div ref={root} hidden>{['front','back'].map(s=><Canvas key={s} p={p} side={s} selected="" select={()=>{}} move={()=>{}} urls={urls} zoom={100} clean/>)}{['front','back'].map(s=><Canvas key={'cloth'+s} p={{...p,parts:p.parts.filter(t=>t.kind!=='brooch')}} side={s} selected="" select={()=>{}} move={()=>{}} urls={urls} zoom={100} clean/>)}</div>
 {fitting?<Fitting closet={{style,color,pending:loaded!==p,pick:i=>{choose(i);tint('')},paint:tint}} snapshot={snapshot} fabric={fabric} auto={mode==='实时试穿'} loading={error} p={loaded??p} images={textures} back={()=>{choose(-1);tint('');switchMode('人台')}}/>:<>
 <canvas ref={target} width="800" height="800" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,a:angle,b:pitch}}} onPointerMove={e=>{const d=drag.current;if(d){turn(d.a+(e.clientX-d.x)*.012);tilt(Math.min(.62,Math.max(-.62,d.b+(e.clientY-d.y)*.007)))}}} onLostPointerCapture={()=>drag.current=null} onWheel={e=>scale(Math.max(.55,Math.min(1.65,zoom-e.deltaY*.001)))}/>
 <div><small>WEAVEME　/　360°</small><h2>{mode==='人台'?'立体人台':'成衣环视'}</h2>
 <button className="primary" onClick={()=>switchMode('实时试穿')}>真人试穿 · 开相机</button><button onClick={()=>switchMode('本人试穿')}>照片试穿</button>
 <button onClick={()=>{switchMode(mode==='人台'?'成衣':'人台');scale(1)}}>{mode==='人台'?'仅看成衣':'显示人台'}</button>
 {mode==='人台'&&<div>{(['平直','收腰','宽肩'] as Form[]).map(t=><button key={t} className={shape===t?'sel':''} onClick={()=>selectShape(t)}>{t}</button>)}</div>}<p>{error||'拖动旋转，滚轮缩放'}</p>
 {['正面','右侧','背面','左侧'].map((label,i)=><button key={label} onClick={()=>{turn(i*Math.PI/2);tilt(0)}}>{label}</button>)}
 <input type="range" aria-label="三维缩放" min=".55" max="1.65" step=".05" value={zoom} onChange={e=>scale(+e.target.value)}/>
 <button onClick={()=>{turn(.44);tilt(.04);scale(1)}}>复位</button>
 <button className="primary" disabled={!render} onClick={()=>target.current?.toBlob(b=>{if(b)download(b,'成衣视角.png')})}>保存视图</button>
 <p>人台仅展示轮廓，饰品按贴图显示，不代表实际尺码或合身度。</p></div></>}</div>
}
