import {remapFinish} from './paperTopology'
import {panelLimit} from '../contracts'
import {panelLayout,wrapEdges} from '../modules/surface'
import type {Project} from '../contracts'
import {draftTemplate,type XY,type Edge} from './drafting'

function distance(a:XY,b:XY){return Math.hypot(a[0]-b[0],a[1]-b[1])}
// Extend each end of the stroke to its nearest boundary along the tangent.
function border(poly:XY[],a:XY,b:XY){
 const dx=a[0]-b[0],dy=a[1]-b[1]
 let best=Infinity,edge=-1
 for(let i=0;i<poly.length;i++){
  const [x,y]=poly[i],[u,v]=poly[(i+1)%poly.length],ex=u-x,ey=v-y
  const det=dx*ey-dy*ex
  if(Math.abs(det)<1e-10)continue
  const t=((x-a[0])*ey-(y-a[1])*ex)/det,s=((x-a[0])*dy-(y-a[1])*dx)/det
  if(t>=-1e-6&&t<best&&s>=0&&s<=1){best=t;edge=i}
 }
 if(edge<0)throw Error('剪线没有抵达边缘')
 const at:XY=[a[0]+best*dx,a[1]+best*dy]
 if(distance(at,poly[edge])<.001||distance(at,poly[(edge+1)%poly.length])<.001)throw Error('剪线太靠近角点，请稍微移开')
 return {at,edge}
}

export function cutSurface(t:Project['template'],piece:number,path:XY[],stitch:boolean){
 const {rings,joins}=panelLayout(t),r=rings[piece]
 if(rings.length>=panelLimit)throw Error('当前已满 24 片，请先整理裁片')
 if(!r||path.length<2||distance(path[0],path.at(-1)!)<.025)throw Error('请在同一裁片上划出更长的剪线')
 const samples:XY[]=[path[0]]
 const threshold=Math.max(.009,distance(path[0],path.at(-1)!)/22)
 for(const pt of path.slice(1))if(distance(pt,samples.at(-1)!)>=threshold)samples.push(pt)
 if(samples.length<2||samples.length>40)throw Error('剪线过于曲折，请分段操作')
 const a=border(r,samples[0],samples[1]),b=border(r,samples.at(-1)!,samples.at(-2)!)
 if(a.edge===b.edge)throw Error('请选择两条不同的边')
 const sides=[a.edge,b.edge]
 const crossed=([i,j]:Edge)=>i===piece&&sides.includes(j)
 if(joins.some(pair=>pair.some(crossed)))throw Error('剪线经过已有片间接缝，请先拆开该缝边')
 const middle=samples.slice(1,-1)
 const map=new Map<number,Edge[]>()
 function part(from:typeof a,to:typeof a,inside:XY[],index:number){
  const points=[from.at]
  for(let j=from.edge;;j=(j+1)%r.length){
   const list=map.get(j)??[]
   list.push([index,points.length-1])
   map.set(j,list)
   if(j===to.edge)break
   points.push(r[(j+1)%r.length])
  }
  const start=points.length
  points.push(to.at,...inside)
  return {points,start}
 }
 const left=part(a,b,middle.slice().reverse(),piece),right=part(b,a,middle,rings.length)
 const next=rings.slice()
 next[piece]=left.points;next.push(right.points)
 const result=draftTemplate(t,next)
 if(result.panelFabric){
  const fabric=result.panelFabric[piece]
  result.panelFabric.push(fabric?{...fabric,surcharge:undefined}:null)
 }
 const update=(e:Edge):Edge[]=>e[0]===piece?map.get(e[1])!:[e]
 const pair=([u,v]:[Edge,Edge]):[Edge,Edge]=>[update(u)[0],update(v)[0]]
 result.bindings=(t.bindings??[]).map(pair)
 result.stitches=joins.slice(result.bindings.length).map(pair)
 result.wrapEdges=wrapEdges(t).flatMap(update)
 remapFinish(t,result,update)
 result.finishes?.zones.push(result.finishes.zones[piece])
 if(stitch)for(let i=0;i<=middle.length;i++){
  result.stitches.push([[piece,left.start+i],[rings.length,right.start+middle.length-i]])
 }
 if(!t.traced||t.panelRoles){
  const roles=t.panelRoles??rings.map((_,i)=>i?'sleeve' as const:'body' as const)
  result.panelRoles=[...roles,roles[piece]]
 }
 if(result.assembly){
  delete result.assembly.mount
  const frames=result.assembly.frames,source=frames[piece]
  const name=source.name.slice(0,80)+'_cut'+rings.length
  frames.push({...source,name})
 }
 return result
}
