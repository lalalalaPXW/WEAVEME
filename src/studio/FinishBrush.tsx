import {useRef,type PointerEvent} from 'react'
import type {XY} from './photoShape'
import {shades,type Finish,type Coating} from './PhotoFinish'

type Props={finish:Finish,material:Coating,radius:number,apply:(next:Finish)=>void}
export function FinishBrush({finish,material,radius,apply}:Props){
 const track=useRef<{id:number,points:XY[]}|null>(null)
 const trace=useRef<SVGPolylineElement>(null),cursor=useRef<SVGCircleElement>(null)
 function move(e:PointerEvent<SVGSVGElement>){
  const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  const x=Math.min(1,Math.max(0,q.x)),y=Math.min(1,Math.max(0,q.y))
  const c=cursor.current!
  c.setAttribute('cx',String(x));c.setAttribute('cy',String(y));c.style.visibility='visible'
  const t=track.current
  if(!t||t.id!==e.pointerId)return
  const prev=t.points.at(-1)
  if(prev&&Math.hypot(x-prev[0],y-prev[1])<.002)return
  if(t.points.length===256)t.points=t.points.filter((_,i)=>i%2===0)
  t.points.push([x,y])
  trace.current!.setAttribute('points',t.points.map(p=>p.join(',')).join(' '))
 }
 function clear(){track.current=null;trace.current?.removeAttribute('points')}
 return <svg aria-label="照片局部换材" viewBox="0 0 1 1" style={{position:'absolute',inset:'8.333%',width:'83.333%',height:'83.333%',margin:0,background:'transparent',cursor:'crosshair'}}
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0||track.current)return
  e.currentTarget.setPointerCapture(e.pointerId)
  track.current={id:e.pointerId,points:[]};move(e)
 }} onPointerMove={move} onPointerUp={e=>{
  if(track.current?.id!==e.pointerId)return
  move(e)
  const {points}=track.current
  clear()
  apply({...finish,marks:[...finish.marks,{material,points,radius}]})
 }} onLostPointerCapture={clear} onPointerCancel={clear} onPointerLeave={()=>{cursor.current!.style.visibility='hidden'}}>
 <polyline ref={trace} fill="none" stroke={shades[material]} opacity=".68" strokeWidth={2*radius} strokeLinecap="round" strokeLinejoin="round"/>
 <circle ref={cursor} r={radius} fill={shades[material]} fillOpacity=".22" stroke="#123e37" strokeWidth=".003" style={{visibility:'hidden'}}/>
 </svg>
}
