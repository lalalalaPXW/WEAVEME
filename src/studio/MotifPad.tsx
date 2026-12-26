import {useRef,useState,type PointerEvent} from 'react'
import type {Profile} from './petalPanels'

type Props={points:Profile,change:(p:Profile)=>void,guide:string}
export function MotifPad({points,change,guide}:Props){
 const drag=useRef<{id:number,index:number,start:Profile}|null>(null)
 const [undo,setUndo]=useState<Profile[]>([])
 const [focus,pick]=useState(-1)
 function read(e:PointerEvent<SVGSVGElement>):[number,number]{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  return [Math.min(1,Math.max(0,Math.round(p.x/1.6)/100)),Math.min(1,Math.max(.03,Math.round(p.y)/100))]
 }
 function save(){setUndo(h=>[...h.slice(-23),points])}
 function edit(e:PointerEvent<SVGSVGElement>){
  const current=drag.current
  if(!current||current.id!==e.pointerId)return
  const xy=read(e),i=current.index
  if(i<0){
   const last=points.at(-1)
   if(points.length===32||last&&Math.hypot(last[0]-xy[0],last[1]-xy[1])<.08)return
   pick(points.length);change([...points,xy])
  }else change(points.map((p,k)=>k===i?xy:p))
 }
 return <div className="motifPad">
  <small>顶部橙线挂在原边。清空后从右往左点按或划出下缘，拖动节点修形。最多 32 点。</small>
  <svg viewBox="-9 -9 178 118" aria-label="沿边单片轮廓" onPointerDown={e=>{
   if(!e.isPrimary||e.button!==0||drag.current)return
   const i=Number((e.target as SVGElement).dataset.index??-1)
   if(i<0&&points.length>=32)return
   save();drag.current={id:e.pointerId,index:i,start:points}
   e.currentTarget.setPointerCapture(e.pointerId)
   if(i>=0)pick(i)
   else edit(e)
  }} onPointerMove={edit} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{
   if(drag.current)change(drag.current.start)
   drag.current=null
  }}>
   <path stroke="#c2d5cb" strokeWidth=".6" d="M0 50H160M80 0V100M0 0V100H160V0" fill="none" strokeDasharray="3 2"/>
   <polygon points={'0,0 160,0 '+points.map(([x,y])=>x*160+','+y*100).join(' ')} fill="#42756735" stroke="#245b50" strokeWidth="1.3"/>
   <path stroke="#bc5428" strokeWidth="3" d="M0 0H160"/>
   {points.map(([x,y],i)=><circle key={i} data-index={i} cx={160*x} cy={100*y} r="3.6" stroke="#16483d" fill={focus===i?'#f2ad60':'white'}/>)}
  </svg>
  <div className="dRow">
   <button disabled={!points.length} onClick={()=>{save();pick(-1);change([])}}>清空轮廓</button>
   <button disabled={!undo.length} onClick={()=>{change(undo.at(-1)!);pick(-1);setUndo(undo.slice(0,-1))}}>撤回一笔</button>
   <button disabled={!points.length} onClick={()=>{save();pick(-1);change(points.map(([x,y]):[number,number]=>[1-x,y]).reverse())}}>左右翻转</button>
   <button disabled={!points[focus]} onClick={()=>{save();change(points.filter((_,i)=>i!==focus));pick(-1)}}>移除选点</button>
  </div>
  {!!points.length&&<details><summary>查看同款小梭指令</summary><textarea aria-label="同款小梭指令" readOnly onFocus={e=>e.target.select()} value={guide+'，轮廓'+points.map(([x,y])=>'('+Math.round(100*x)+','+Math.round(100*y)+')').join('')}/></details>}
 </div>
}
