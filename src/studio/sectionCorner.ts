import {sectionError,type SectionPoint as P} from '../contracts'
import type {Rail} from './rails'
type Shape=NonNullable<Rail['section']>
const length=(p:P)=>Math.hypot(...p)

// Radius is expressed in the cross-section's own coordinates. A rounded
// corner is tangent to both original edges; a chamfer joins its tangent
// points directly. The result remains a set of ordinary editable nodes.
export function cutCorner(s:Shape,loop:keyof Shape,at:number,radius:number,segments:number):Shape{
 const ring=s[loop]
 if(!ring||!Number.isInteger(at)||at< -1||at>=ring.length)throw Error('请选择要处理的角点')
 if(!Number.isFinite(radius)||radius<=0||!Number.isInteger(segments)||segments<1||segments>8)throw Error('请检查半径和分段数')
 if(ring.length+segments*(at===-1?ring.length:1)>24)throw Error('处理后超过 24 点，请减少分段或只处理一个角')
 const distance:number[]=[]
 const result=ring.flatMap((p,i):P[]=>{
  const prev=ring[(i+ring.length-1)%ring.length],next=ring[(i+1)%ring.length]
  if(at!==-1&&i!==at){distance.push(0);return [p]}
  const unit=(q:P):P=>{
   const d=Math.hypot(q[0]-p[0],q[1]-p[1])
   return [(q[0]-p[0])/d,(q[1]-p[1])/d]
  }
  const a=unit(prev),b=unit(next),cross=a[0]*b[1]-a[1]*b[0]
  if(Math.abs(cross)<1e-5)throw Error('该点在直线上，请换一个角点')
  const arc=Math.atan2(cross,a[0]*b[0]+a[1]*b[1])
  const span=radius/Math.tan(Math.abs(arc)/2)
  distance.push(span)
  const x=p[0]+a[0]*span,y=p[1]+a[1]*span
  const dx=-Math.sign(arc)*radius*a[1],dy=Math.sign(arc)*radius*a[0]
  const sweep=arc-Math.sign(arc)*Math.PI
  return Array.from({length:segments+1},(_,k):P=>{
   const t=sweep*k/segments,c=Math.cos(t),sn=Math.sin(t)
   return [x+dx*(1-c)+dy*sn,y+dy*(1-c)-dx*sn]
  })
 })
 for(const [i,p] of ring.entries()){
  const k=(i+1)%ring.length,q=ring[k]
  if(distance[i]+distance[k]+.02>length([p[0]-q[0],p[1]-q[1]]))throw Error('相邻边太短，请减小半径')
 }
 if(result.some(p=>p.some(v=>!Number.isFinite(v)||Math.abs(v)>1.65)))throw Error('圆角越出截面范围')
 const next={...s,[loop]:result}
 const err=sectionError(next)
 if(err)throw Error(err+'，请调整半径或分段')
 return next
}
