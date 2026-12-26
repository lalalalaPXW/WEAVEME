import {useEffect,useRef,useState} from 'react'
import {surface,type Person} from './TryImage'
import {protect,tryMask,type FitStyle} from './TryDiffusion'
import {selectPatch} from './maskSelection'
import type {Kind} from './TryImage'

export function TryMaskEditor({person,layer,kind,style,existing,startWithPatch=false,done,cancel}:{
 person:Person,layer:HTMLCanvasElement,kind:Kind,style:FitStyle,existing?:HTMLCanvasElement,startWithPatch?:boolean,
 done:(image:HTMLCanvasElement)=>void,cancel:()=>void
}){
 const {width:w,height:h}=person.photo
 const [brush,size]=useState(9),[tool,paint]=useState(startWithPatch?'点选补涂':'补涂')
 const [tolerance,tune]=useState(40),[hint,tell]=useState('')
 const [previous,remember]=useState<ImageData>()
 const fitted=kind==='upper'&&style!=='detail'&&!!person.body
 const [draft]=useState(()=>{
  const ctx=surface(w,h)
  ctx.drawImage(existing??tryMask(person,layer,kind,style),0,0)
  return ctx
 })
 const output=useRef<HTMLCanvasElement>(null)
 const last=useRef<number[]|null>(null)
 function draw(){
  const ctx=output.current!.getContext('2d')!
  ctx.drawImage(person.photo,0,0)
  ctx.globalAlpha=.45
  ctx.globalCompositeOperation='screen'
  ctx.drawImage(draft.canvas,0,0)
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1
 }
 useEffect(()=>{draw()},[draft])
 function stroke(e:React.PointerEvent<HTMLCanvasElement>,start=false){
  const b=e.currentTarget.getBoundingClientRect()
  const x=w*(e.clientX-b.left)/b.width,y=h*(e.clientY-b.top)/b.height
  if(start){
   tell('')
   const before=draft.getImageData(0,0,w,h)
   if(tool==='点选补涂'){
    const image=person.photo.getContext('2d')!.getImageData(0,0,w,h)
    const patch=draft.getImageData(0,0,w,h)
    if(!selectPatch(image,patch,x,y,tolerance))return tell('请点未选中的小块残留，或降低色差后再试。')
    remember(before)
    draft.putImageData(patch,0,0)
    protect(draft,person,fitted);draw()
    return
   }
   remember(before)
  }
  const [u,v]=last.current??[x-.01,y]
  draft.lineCap='round';draft.strokeStyle=tool==='补涂'?'#fff':'#000';draft.lineWidth=w*brush/100
  draft.beginPath();draft.moveTo(u,v);draft.lineTo(x,y);draft.stroke()
  protect(draft,person,fitted);draw();last.current=[x,y]
 }
 return <div className="tryMask">
 <canvas width={w} height={h} ref={output} aria-label="试穿遮罩" onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  last.current=null;e.currentTarget.setPointerCapture(e.pointerId);stroke(e,true)
 }} onPointerMove={e=>{if(last.current&&e.isPrimary)stroke(e)}} onLostPointerCapture={()=>last.current=null}/>
 <small role="status">{hint||(tool==='点选补涂'?'点击漏掉的领带、衣角等小块，浅色区域将重绘。':'浅色区域将重绘。补涂原衣残留，保护要保留的区域。')}</small>
 <div className="fitMethods">
 {['补涂','点选补涂','保护'].map(t=><button key={t} aria-pressed={tool===t} className={tool===t?'selected':''} onClick={()=>{paint(t);tell('')}}>{t}</button>)}
 <button disabled={!previous} onClick={()=>{if(previous){draft.putImageData(previous,0,0);remember(undefined);tell('');draw()}}}>撤销上一步</button>
 </div>
 {tool==='点选补涂'?<label>色差<input aria-label="色差" type="range" min={5} max={85} value={tolerance} onChange={e=>tune(+e.target.value)}/>{tolerance}</label>:
 <label>笔宽<input aria-label="笔宽" type="range" min={1} max={20} value={brush} onChange={e=>size(+e.target.value)}/>{brush}%</label>}
 <div className="fitMethods">
 <button onClick={()=>{remember(draft.getImageData(0,0,w,h));tell('');draft.drawImage(tryMask(person,layer,kind,style),0,0);draw()}}>重置</button>
 <button onClick={cancel}>取消</button>
 <button className="selected" onClick={()=>done(draft.canvas)}>应用遮罩</button>
 </div>
 </div>
}
