import {validateRings} from '../contracts/rings'
import {panelLimit} from '../contracts'
import type {Project} from '../contracts'
export type XY=[number,number]
export type Edge=[number,number]
export function joinEdges(shapes:XY[][],first:Edge,second:Edge){
 const [i,j]=first,[k,l]=second
 if(i===k)throw Error('请选择另一块裁片的边')
 const a=shapes[i][j],b=shapes[i][(j+1)%shapes[i].length],c=shapes[k][l],d=shapes[k][(l+1)%shapes[k].length]
 const length=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 const scale=length(a,b)/length(c,d)
 const angle=Math.atan2(a[1]-b[1],a[0]-b[0])-Math.atan2(d[1]-c[1],d[0]-c[0])
 if(!Number.isFinite(scale)||scale<.25||scale>4)throw Error('边长相差过大，请先调整节点')
 return shapes.map((r,t)=>t!==k?r:r.map(([x,y]):XY=>[
  b[0]+scale*((x-c[0])*Math.cos(angle)-(y-c[1])*Math.sin(angle)),
  b[1]+scale*((y-c[1])*Math.cos(angle)+(x-c[0])*Math.sin(angle))
 ]))
}
export function draftTemplate(t:Project['template'],shapes:XY[][]){
 if(!shapes.length||shapes.length>panelLimit)throw Error('支持 1 至 24 片')
 validateRings(shapes)
 const template=structuredClone(t)
 template.traced=true;template.sections=shapes
 template.regions[0].outline=shapes[0]
 template.regions[4].outline=(t.backPanels?.sections[0]??shapes[0]).map(([x,y])=>[1-x,y])
 return template
}

export function moveJoint(r:XY[][],pairs:[Edge,Edge][],target:Edge,point:XY,parallel:[Edge,Edge][]=[]){
 const seen=new Set<string>()
 const queue=[target]
 while(queue.length){
  const [i,j]=queue.pop()!
  if(seen.has(i+','+j))continue
  seen.add(i+','+j)
  r[i][j]=[...point]
  for(const pair of parallel)for(let k=0;k<2;k++){
   const [a,b]=pair[k],[c,d]=pair[1-k]
   if(i!==a)continue
   if(j===b)queue.push([c,d])
   else if(j===(b+1)%r[a].length)queue.push([c,(d+1)%r[c].length])
  }
  for(const pair of pairs)for(let k=0;k<2;k++){
   const [a,b]=pair[k],[c,d]=pair[1-k]
   if(i!==a)continue
   if(j===b)queue.push([c,(d+1)%r[c].length])
   else if(j===(b+1)%r[a].length)queue.push([c,d])
  }
 }
}
export function curveEdge(rings:XY[][],[i,j]:Edge,control:XY){
 const next=structuredClone(rings),path=next[i],a=path[j],b=path[(j+1)%path.length]
 const mid=Array.from({length:7},(_,k):XY=>{
  const t=(k+1)/8,u=1-t
  return [0,1].map(l=>u*u*a[l]+2*u*t*control[l]+t*t*b[l]) as XY
 })
 path.splice(j+1,0,...mid)
 return next
}

// On an isolated, upright photo, keep the neckline, waist and probable cuffs
// open. The user can change each suggested edge before applying the template.
export function photoEdges(t:Project['template']):Edge[]{
 const r=t.sections?.[0],edges:Edge[]=[]
 if(!r||t.sections?.length!==1||!t.photoFit)return edges
 const xs=r.map(a=>a[0]),ys=r.map(a=>a[1])
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
 if(w<.01||h<.01)return edges
 const lower=t.photoFit==='lower'
 for(let j=0;j<r.length;j++){
  const [a,b]=r[j],[c,d]=r[(j+1)%r.length]
  const u=Math.abs(((a+c)*.5-x)/w-.5),v=((b+d)*.5-y)/h
  const flat=Math.abs(d-b)<Math.abs(a-c)*.77
  if(v>.965||flat&&v>.83)continue
  if(lower){
   if(v<.07||v<.18&&flat)continue
  }else{
   if(u<.16&&v<.3||u>.355&&flat&&v>.26)continue
   if(u>.44&&v>.26&&Math.abs(b-d)>.09*h&&v<.65)continue
  }
  edges.push([0,j])
 }
 return edges
}
