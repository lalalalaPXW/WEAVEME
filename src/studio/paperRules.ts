import {paperSide,type Project} from '../contracts'
import type {XY} from './drafting'
type T=Project['template']

// Only call for edits that preserve panel identity and vertex order.
// New stations subdivide an existing edge, inheriting its allowance.
export function carryRules(t:T,next:T){
 const marker=t.marker,grading=t.grading
 if(!marker?.edges?.length&&!grading?.points.length)return next
 const faces=[t.sections!,...t.backPanels?[t.backPanels.sections]:[]]
 const points=new Map<string,Map<string,XY>>()
 const correspondence=faces.map((before,side)=>before.map((ring,i)=>{
  const after=paperSide(next,!!side).sections![i]
  return ring.map((a,k)=>{
   const index=after.length===ring.length?k:after.findIndex(pt=>pt.join()===a.join())
   if(index>=0&&grading?.points.length){
    const entries=points.get(a.join())??new Map<string,XY>()
    entries.set(after[index].join(),after[index]);points.set(a.join(),entries)
   }
   return index
  })
 }))
 if(marker?.edges?.length){
  const edges=marker.edges.flatMap(e=>{
   const {panel,rear,node,a,b}=e
   const ring=faces[+rear]?.[panel],indices=correspondence[+rear]?.[panel]
   if(!ring||ring[node]?.join()!==a.join()||ring[(node+1)%ring.length].join()!==b.join())return [e]
   const from=indices[node],end=indices[(node+1)%ring.length]
   if(from<0||end<0)throw Error('请先让要合并的边随统一缝份，再删除节点')
   const now=paperSide(next,rear).sections![panel]
   return Array.from({length:(end-from+now.length)%now.length},(_,i)=>{
    const node=(from+i)%now.length
    return {...e,node,a:now[node],b:now[(node+1)%now.length]}
   })
  })
  if(edges.length>384)throw Error('拆分后独立缝份超过 384 边')
  next={...next,marker:{...marker,edges}}
 }
 if(grading?.points.length){
  const pins=grading.points.flatMap(p=>{
   const mapped=points.get(p.at.join())
   if(!mapped)throw Error('该节点有局部档差，请先取消独立放码')
   return [...mapped.values()].map(at=>({...p,at}))
  })
  if(pins.length>128||new Set(pins.map(p=>p.at.join())).size!==pins.length)
   throw Error('原有放码点发生冲突，请先核对局部档差')
  next={...next,grading:{...grading,points:pins}}
 }
 return next
}
