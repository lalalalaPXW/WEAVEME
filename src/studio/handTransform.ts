import type {Batch,Project} from '../contracts'
import type {Hand,Sample} from './gestures'

type Pair=[Sample,Sample]
const midpoint=([a,b]:Pair)=>({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5})
const distance=(a:Sample,b:Sample)=>Math.hypot(a.x-b.x,a.y-b.y)
const orientation=([a,b]:Pair)=>Math.atan2(b.y-a.y,b.x-a.x)

export function handTarget(p:Project,side:string,start:Sample){
 return p.parts.filter(t=>{
  if(!t.visible||t.kind==='fabric'||!t.regionId.startsWith(side))return false
  const dx=start.x-t.anchorXY[0],dy=start.y-t.anchorXY[1]
  const r=t.rotationDeg*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
  return Math.abs(c*dx+s*dy)<=t.sizeXY[0]/2+.018&&Math.abs(c*dy-s*dx)<=t.sizeXY[1]/2+.018
 }).sort((a,b)=>b.zIndex-a.zIndex)[0]
}
export function handTransform(p:Project,side:string,start:Sample,end:Sample,zoom=1,angle=0){
 const selected=handTarget(p,side,start)
 if(!selected)throw Error('请对准印花或首饰')
 const members=p.parts.filter(t=>t.id===selected.id||(selected.group&&t.group===selected.group&&t.kind!=='fabric'&&t.regionId.startsWith(side)))
 if(members.some(t=>t.locked))throw Error('对象或同组部件已锁定')
 const c=Math.cos(angle),s=Math.sin(angle)
 const ops:Batch['operations']=members.map(t=>{
  const x=t.anchorXY[0]-start.x,y=t.anchorXY[1]-start.y
  return {type:'edit',target:t.id,patch:{
   anchorXY:[end.x+zoom*(c*x-s*y),end.y+zoom*(s*x+c*y)],
   ...(zoom===1?{}:{sizeXY:[t.sizeXY[0]*zoom,t.sizeXY[1]*zoom] as [number,number]}),
   ...(angle===0?{}:{rotationDeg:t.rotationDeg+angle*180/Math.PI})
  }}
 })
 return {ops,id:selected.id}
}

// A fresh two-hand grab requires two open hands after a drop or a commit.
export function pairTrack(allowOpen=false,joining=false){
 let first:Pair|undefined,prev:Pair|undefined,last=0,armed=joining,count=0,revision=-1
 function cancel(){first=prev=undefined;armed=false;count=0;return {type:'取消' as const}}
 return (hands:Hand[],now:number,version:number)=>{
  const gap=now-last;last=now
  if(hands.length!==2||(!allowOpen&&hands.some(h=>h.spread))||first&&(gap>360||version!==revision))return cancel()
  const released=hands.every(h=>h.pinch>.48)
  if(!first){
   if(released)armed=true
   if(!armed||hands.some(h=>h.pinch>=(allowOpen?.32:.28))||distance(hands[0],hands[1])<.1)return {type:'等待' as const}
   first=[hands[0],hands[1]];prev=first;revision=version
  }
  let pair:Pair=[hands[0],hands[1]]
  const [a,b]=prev!
  if(distance(a,pair[1])+distance(b,pair[0])<distance(a,pair[0])+distance(b,pair[1]))pair=[pair[1],pair[0]]
  if(distance(a,pair[0])>.17||distance(b,pair[1])>.17||distance(...pair)<.06)return cancel()
  if(hands.every(h=>h.pinch<.48)){prev=pair;count++}
  if(released&&count<3)return cancel()
  const zoom=distance(...prev!)/distance(...first)
  const angle=orientation(prev!)-orientation(first)
  const event={type:released?'提交' as const:'预演' as const,start:midpoint(first),end:midpoint(prev!),zoom,angle:Math.atan2(Math.sin(angle),Math.cos(angle))}
  if(released)cancel()
  return event
 }
}
