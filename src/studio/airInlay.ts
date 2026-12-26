import {paperSide,type Project} from '../contracts'
import type {Sample} from './gestures'
import type {XY} from './drafting'
import {inlay} from './panelInlay'
import {withBack,outlineOps} from './paperTopology'
import {validateEdges} from './cuttingPlan'

export function canDrawOpening(t:Project['template']){
 return !!(t.sections&&t.panelRoles&&!t.photoFit&&!t.assembly)
}
// Keep corners, not camera jitter. Split a loop at its furthest point
// so Douglas-Peucker never collapses a closed stroke to a segment.
function simplify(points:XY[],tol:number):XY[]{
 const [x,y]=points[0],[u,v]=points.at(-1)!,dx=u-x,dy=v-y
 let best=tol,k=0
 for(let i=1;i<points.length-1;i++){
  const [a,b]=points[i]
  const t=Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy||1)))
  const d=Math.hypot(a-x-t*dx,b-y-t*dy)
  if(d>best){best=d;k=i}
 }
 return k?[...simplify(points.slice(0,k+1),tol).slice(0,-1),...simplify(points.slice(k),tol)]:[points[0],points.at(-1)!]
}
export function cutOpening(p:Project,side:string,path:Sample[]){
 const t=p.template
 if(!canDrawOpening(t)||path.length<7)throw Error('请在自由裁片内画一个闭合轮廓')
 const rear=side==='back',face=paperSide(t,rear)
 const stroke=path.slice(0,-1).map(({x,y}):XY=>[rear?1-x:x,y])
 stroke.push(stroke[0])
 let outline:XY[]=[]
 for(const tol of [.004,.007,.012,.018]){
  outline=simplify(stroke,tol).slice(0,-1)
  if(outline.length<=32)break
 }
 if(outline.length>32||outline.length<3)throw Error('请画一个较简单的轮廓')
 const [x,y]=outline[0]
 const indices=face.sections!.flatMap((ring,i)=>{
  let inside=false
  ring.forEach(([a,b],j)=>{
   const [c,d]=ring[(j+1)%ring.length]
   if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))inside=!inside
  })
  return inside?[i]:[]
 })
 if(indices.length!==1)throw Error('请从单片内部起笔，避开重叠处')
 const result=inlay(face,indices[0],outline,false)
 const next=t.backPanels?rear?withBack(t,result):withBack(result,paperSide(t,true)):result
 // Bridge seams can renumber edges. Move an allowance only on exact,
 // unique correspondence so an old hem is never assigned to the hole.
 if(t.marker?.edges?.length){
  validateEdges(t)
  const edges=t.marker.edges.map(e=>{
   const matches=paperSide(next,e.rear).sections!.flatMap((ring,panel)=>ring.flatMap((a,node)=>
    a.join()===e.a.join()&&ring[(node+1)%ring.length].join()===e.b.join()?[{...e,panel,node}]:[]))
   if(matches.length!==1)throw Error('无法唯一定位原有缝份，未剪切')
   return matches[0]
  })
  next.marker={...t.marker,edges}
 }
 return outlineOps(p,next)
}
