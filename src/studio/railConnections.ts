import {CatmullRomCurve3,Vector3} from 'three'
import {newRail,layout,issue,oval,pattern,removeRail,type Located,type Rail} from './rails'
import {reflectRail,type Plane} from './railEdit'

// Preserve the seam station on a closed carrier, including its periodic
// control weights. Children are attached by normalized arc length.
export function reverseRail(rows:Rail[],index:number){
 const r=rows[index]
 const flip=<T,>(list:T[])=>r.closed?[list[0],...list.slice(1).reverse()]:list.slice().reverse()
 const changed:Rail={...r,nodes:flip(r.nodes),widths:r.widths&&flip(r.widths),
  smoothness:r.smoothness&&flip(r.smoothness),nurbs:r.nurbs&&flip(r.nurbs),
  loft:r.loft?.map(s=>({...s,at:100-s.at,turn:-s.turn||0}))}
 // Old files can already have reverseFrame while still anchored at point 0.
 // Keep the mounting end independent of the sweep frame.
 if(!r.closed&&r.endAt===undefined){
  if(r.pinEnd)delete changed.pinEnd
  else changed.pinEnd=true
 }
 if(r.reverseFrame)delete changed.reverseFrame
 else changed.reverseFrame=true
 if(!r.closed&&r.endProfile){
  changed.profile=r.endProfile
  changed.endProfile=r.profile??Array<number>(16).fill(1)
 }
 if(r.endAt!==undefined){
  changed.at=r.endAt;changed.endAt=r.at
  if(r.endParent!==undefined){changed.parent=r.endParent;changed.endParent=r.parent}
 }
 return rows.map((v,i)=>{
  if(i===index)return changed
  const start=v.parent===index,end=v.endAt!==undefined&&(v.endParent??v.parent)===index
  if(!start&&!end)return v
  return {...v,at:start?1-v.at:v.at,endAt:end?1-v.endAt!:v.endAt}
 })
}

// A path pinned by its last node must keep that node on the original
// carrier when its free end is connected to a second one.
export function attachFreeEnd(r:Rail,parent:number,at:number):Partial<Rail>{
 if(r.closed||r.parent<0)throw Error('请先挂接开放路径')
 const endParent=parent===r.parent?undefined:r.pinEnd?r.parent:parent
 return r.pinEnd?{parent,at,endParent,endAt:r.at,pinEnd:undefined}:{endParent,endAt:at}
}

export function mirrorBranch(rows:Rail[],index:number,plane:Plane){
 const next=rows.slice(),map=new Map<number,number>()
 rows.forEach((r,i)=>{
  if(i!==index&&!map.has(r.parent)&&(r.endParent===undefined||!map.has(r.endParent)))return
  const v=reflectRail(structuredClone(r),plane,false)
  if(plane!=='侧视')v.angle=-r.angle||0
  else if(r.pitch!==undefined)v.pitch=-r.pitch||0
  if(r.tilt!==undefined)v.tilt=-r.tilt||0
  if(i!==index){
   v.parent=map.get(r.parent)??r.parent
   if(r.endParent!==undefined)v.endParent=map.get(r.endParent)??r.endParent
  }
  else if(r.parent>=0){
   v.at=1-r.at
   if(r.endAt!==undefined)v.endAt=1-r.endAt
  }
  map.set(i,next.length);next.push(v)
 })
 if(next.length>12)throw Error('连同子路径最多 12 条，无法镜像整个分支')
 const error=issue(next)
 if(error)throw Error(error)
 return next
}

// Lift direct children onto the deleted row's carrier. Leave descendants
// under their own parents and validate both ends before replacing the draft.
export function liftBranches(rows:Rail[],index:number){
 const carrier=rows[index].parent
 if(carrier<0)throw Error('没有更上一级路径')
 const next=removeRail(rows.map(v=>{
  const r={...v}
  if(v.parent===index)r.parent=carrier
  if(v.endParent===index)r.endParent=carrier
  if(r.endParent===r.parent)delete r.endParent
  return r
 }),index)
 const error=issue(next)
 if(error)throw Error(error)
 return next
}

// An anchor on the guide of a chain can be in empty space. Sample the
// actual alternating link in its transported plane, not its bounding box.
function contact(item:Located,u:number){
 const guide=item.path.getPointAt(u)
 if(item.row.mode!=='链条')return guide
 const {rx,ry,instances}=pattern(item)
 // At an exact link boundary choose the same physical wire in either direction.
 const n=instances.length
 const station=(item.row.reverseFrame?1-u:u)*n
 const i=Math.min(n-1,Math.floor(station+1e-10))
 const {center,q}=instances[item.row.reverseFrame?n-1-i:i]
 const link=new CatmullRomCurve3(oval(rx,ry,item.row.motif),true)
 const local=guide.clone().sub(center).applyQuaternion(q.clone().invert())
 const count=item.row.motif?64:36
 const near=link.getSpacedPoints(count).reduce((a,b)=>a.distanceToSquared(local)<b.distanceToSquared(local)?a:b)
 return near.applyQuaternion(q).add(center)
}

export type Connector={from:Vector3,to:Vector3,radius:number}
export function connectors(items:Located[],child:Located):Connector[]{
 const {row,side,scale}=child
 if(!row.joinRadius||row.parent<0)return []
 const radius=scale*row.joinRadius
 return [row.at,row.endAt].flatMap((at,k)=>{
  if(at===undefined)return []
  const anchor=k===0?row.parent:row.endParent??row.parent
  const parent=items.find(item=>item.i===anchor&&item.side===side)
  if(!parent||parent.row.mode!=='链条'&&row.mode!=='链条')return []
  const from=contact(parent,at),to=contact(child,row.pinEnd?1:k)
  return from.distanceToSquared(to)>1e-8?[{from,to,radius}]:[]
 })
}

export function bridgeRail(rows:Rail[],start:number,from:number,end:number,to:number,sag:number,mode:Rail['mode']){
 const a=rows[start],b=rows[end]
 if(!a||!b||rows.length>=12||![from,to,sag].every(Number.isFinite)||Math.min(from,to)<0||Math.max(from,to)>1||Math.abs(sag)>30)
  throw Error('请检查挂接路径和位置')
 if(a.side!=='双侧'&&b.side!=='双侧'&&a.side!==b.side)throw Error('无法跨左右耳搭桥')
 const row=newRail('曲线',rows,start)
 row.side=a.side==='双侧'?b.side:a.side
 row.scale=1;row.at=from;row.endParent=end;row.endAt=to;row.mode=mode
 row.radius=mode==='圆线'?1:2.5
 if(a.mode==='链条'||b.mode==='链条'||mode==='链条')row.joinRadius=.45
 row.nodes=[[-14,0,0],[-8,.62*sag,0],[0,sag,0],[8,.62*sag,0],[14,0,0]]
 const error=issue([...rows,row])
 if(error)throw Error(error)
 const item=layout([...rows,row],'耳坠').find(v=>v.i===rows.length)
 if(!item||item.path.getPointAt(0).distanceTo(item.path.getPointAt(1))<item.scale*.4)
  throw Error('两处挂点太近，请移开后再搭桥')
 return row
}
export function restoreLinks(rows:Rail[]){
 const repaired=rows.map(r=>{
  const linked=r.parent>=0&&(r.mode==='链条'||rows[r.parent].mode==='链条'||
   r.endAt!==undefined&&rows[r.endParent??r.parent].mode==='链条')
  return linked&&!r.joinRadius?{...r,joinRadius:.45}:r
 })
 const fault=issue(repaired)
 if(fault)throw Error(fault)
 return repaired
}

export function linkReport(rows:Rail[],label:string){
 const items=layout(rows,label)
 const missing=rows.flatMap((r,i)=>r.parent>=0&&!r.joinRadius&&(r.mode==='链条'||rows[r.parent].mode==='链条'||
  r.endAt!==undefined&&rows[r.endParent??r.parent].mode==='链条')?[i]:[])
 const short=Array.from(new Set(items.filter(t=>t.path.getLength()<t.row.radius*t.scale*2||
  t.row.endAt!==undefined&&t.path.getPointAt(0).distanceTo(t.path.getPointAt(1))<t.scale*.4).map(t=>t.i)))
 return {missing,short,roots:rows.filter(r=>r.parent<0).length,bridges:rows.filter(r=>r.endAt!==undefined).length,
  rods:items.reduce((n,v)=>n+connectors(items,v).length,0)}
}
