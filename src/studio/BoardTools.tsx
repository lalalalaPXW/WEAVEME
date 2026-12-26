import {useEffect,useRef,useState,type RefObject} from 'react'
import {stroke,type Pull} from './reshape'

export type Sculpt=(p:Pull)=>Promise<void>
export type Control={view:(turn:boolean,yaw:number,pitch:number,zoom?:number)=>void|false,preview:(p?:Pull)=>void,light:(angle:number)=>void}
type Props={inferred?:boolean,svg:RefObject<SVGSVGElement|null>,control:RefObject<Control|null>,sculpt?:Sculpt,jewel:boolean,estimated:boolean,rear?:boolean,depth?:boolean}
export function BoardTools({inferred,svg,control,sculpt,jewel,estimated,depth,rear}:Props){
 const [mode,set]=useState(''),[radius,brush]=useState(.24),[hint,note]=useState(''),[busy,wait]=useState(false)
 const angles=useRef([0,0]),circle=useRef<HTMLDivElement>(null)
 const [lighting,lights]=useState(false),[degrees,rotate]=useState(0)
 useEffect(()=>control.current?.light(degrees),[control,degrees])
 const action=useRef(sculpt)
 useEffect(()=>{action.current=sculpt},[sculpt])
 function reset(next=''){
  angles.current=[0,0];set(next);note('')
  control.current?.view(next==='turn',0,0)
 }
 useEffect(()=>{
  if(!mode)return
  const el=svg.current!,old=el.style.cursor
  el.style.cursor=mode==='turn'?'grab':'crosshair'
  let start:{x:number,y:number,id:number,a:number,b:number,apply?:Sculpt}|undefined
  const unit=(ev:PointerEvent)=>{
   const pt=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(el.getScreenCTM()!.inverse())
   return jewel?[pt.x/100+.5,pt.y/100+.5]:[pt.x/600,pt.y/600]
  }
  function down(e:PointerEvent){
   e.stopImmediatePropagation();e.preventDefault()
   if(busy||start||e.button!==0)return
   const [x,y]=unit(e)
   if(mode==='pull'&&(Math.min(x,y)<0||Math.max(x,y)>1))return
   el.setPointerCapture(e.pointerId)
   start={x,y,id:e.pointerId,a:angles.current[0],b:angles.current[1],apply:action.current}
  }
  function move(e:PointerEvent,end=false){
   e.stopImmediatePropagation()
   const [x,y]=unit(e)
   if(circle.current){
    const d=radius*2*el.getScreenCTM()!.a*(jewel?100:600)
    Object.assign(circle.current.style,{display:'block',left:e.clientX+'px',top:e.clientY+'px',width:d+'px',height:d+'px'})
   }
   if(!start||e.pointerId!==start.id)return
   const dx=x-start.x,dy=y-start.y
   if(mode==='turn'){
    const a=start.a+dx*Math.PI*2,b=start.b+dy*Math.PI*2
    angles.current=[a,b];control.current?.view(true,a,b)
   }else{
    const pull=stroke(start.x,start.y,dx,dy,radius)
    if(end){
     const apply=start.apply
     if(apply&&Math.hypot(dx,dy)>.003){
      wait(true);note('正在更新轮廓…')
      void apply(pull).then(()=>note('')).catch(e=>{control.current?.preview();note(e.message)}).finally(()=>wait(false))
     }else control.current?.preview()
    }else control.current?.preview(pull)
   }
   if(end)start=undefined
  }
  const up=(e:PointerEvent)=>move(e,true)
  const cancel=()=>{if(start&&mode==='pull')control.current?.preview();start=undefined}
  const leave=()=>{if(circle.current)circle.current.style.display='none'}
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy){cancel();reset()}}
  el.addEventListener('pointerdown',down,true);el.addEventListener('pointermove',move,true)
  el.addEventListener('pointerup',up,true);el.addEventListener('pointercancel',cancel,true)
  el.addEventListener('lostpointercapture',cancel,true)
  el.addEventListener('pointerleave',leave);window.addEventListener('keydown',escape)
  return ()=>{
   cancel();el.style.cursor=old
   el.removeEventListener('pointerdown',down,true);el.removeEventListener('pointermove',move,true)
   el.removeEventListener('pointerup',up,true);el.removeEventListener('pointercancel',cancel,true)
   el.removeEventListener('lostpointercapture',cancel,true)
   el.removeEventListener('pointerleave',leave);window.removeEventListener('keydown',escape)
  }
 },[mode,busy,radius,jewel,svg,control])
 return <div className="boardTools">
 <button disabled={busy} className={mode==='turn'?'sel':''} onClick={()=>reset(mode==='turn'?'':'turn')}>{mode==='turn'?'返回平铺':'拖动环视'}</button>
 {sculpt&&<button disabled={busy} className={mode==='pull'?'sel':''} onClick={()=>reset(mode==='pull'?'':'pull')}>{mode==='pull'?'完成塑形':'拖拽塑形'}</button>}
 {mode==='pull'&&<><input aria-label="塑形范围" type="range" min=".08" max=".5" step=".01" value={radius} onChange={e=>brush(+e.target.value)}/><div className="pullRing" ref={circle}/></>}
 {mode==='turn'&&<button onClick={()=>{angles.current=[angles.current[0]+Math.PI/2,0];control.current?.view(true,angles.current[0],0)}}>转 90°</button>}
 <button aria-expanded={lighting} className={lighting?'sel':''} onClick={()=>lights(!lighting)}>棚灯方向</button>
 {lighting&&<><input type="range" aria-label="棚灯角度" min="-180" max="180" value={degrees} onChange={e=>rotate(+e.target.value)}/><button onClick={()=>rotate(0)}>{degrees}° · 复位</button></>}
 {(hint||estimated||mode)&&<small role="status">{hint||(mode==='pull'?'拖动局部 · 松开应用':estimated?((depth?'AI 相对深度':'轮廓估厚')+(jewel?' · 背面推测':inferred?' · 背面布纹推测':rear?' · 背照配准':' · 镜像背面')): '横竖拖动查看' )}</small>}
 </div>
}
