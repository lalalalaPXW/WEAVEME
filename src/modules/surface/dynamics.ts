import {repel,type Capsule} from './anatomy'
import type {Vertex} from './mesh'
type Vec={x:number,y:number,z:number}
const clamp=(x:number,l:number,h:number)=>Math.min(h,Math.max(l,x))
export function euro(){
 const state=new Map<number,{x:number,v:number,t:number}>()
 return (key:number,x:number,t:number)=>{
  const last=state.get(key)
  if(!last||t-last.t>300){state.set(key,{x,t,v:0});return x}
  const dt=clamp((t-last.t)*.001,.001,.15)
  const gain=(f:number)=>1/(1+1/(2*Math.PI*f*dt))
  const v=last.v+gain(1.5)*((x-last.x)/dt-last.v)
  const y=last.x+gain(1.65+5*Math.abs(v))*(x-last.x)
  state.set(key,{x:y,t,v});return y
 }
}
// A newly drawn panel may have fewer vertices than a regular grid.
export function cameraScale(points:Vec[],targets:Vec[]){
 const p=points[0],a=targets[0]
 if(!p||!a)return 20
 let index=64,length=points[index]?.x-p.x
 if(!(length>1e-5)){
  length=0
  for(let i=1;i<points.length;i++){
   const b=points[i],d=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z)
   if(d>length){index=i;length=d}
  }
 }
 const b=targets[index]
 if(!b||length<1e-5)return 20
 return Math.max(20,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/length)
}
// Shape-guided cloth. Distances are in the camera projection, not calibrated metres.
export function dynamics(points:Vertex[],faces:number[][]){
 const state=points.map(()=>({x:0,y:0,z:0})),prev=structuredClone(state)
 const edges:{i:number,j:number,length:number,compliance:number,lambda:number}[]=[]
 const opposite=new Map<number,number>()
 function link(i:number,j:number,compliance:number,length?:number){
  const a=points[i],b=points[j]
  edges.push({i,j,compliance,lambda:0,length:length??Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)})
 }
 for(const tri of faces)for(let k=0;k<3;k++){
  const i=tri[k],j=tri[(k+1)%3],l=tri[(k+2)%3],id=Math.max(i,j)*points.length+Math.min(i,j)
  const other=opposite.get(id)
  if(other===undefined){opposite.set(id,l);link(i,j,.0001)}
  else link(l,other,.002)
 }
 const groups=new Map<number,number[]>()
 const seams=new Map<string,number>()
 points.forEach((v,i)=>{
  if(v.junction!==undefined){
   const list=groups.get(v.junction)??[]
   list.push(i);groups.set(v.junction,list)
   return
  }
  if(v.wear){
   if(v.wear.seam!==undefined){
    const id=v.wear.seam,list=groups.get(id)??[]
    if(list.length)link(i,list[0],0,0)
    list.push(i);groups.set(id,list)
   }
   return
  }
  if(Math.abs(v.z)>1e-6)return
  const id=[v.x.toFixed(5),v.y.toFixed(5),v.arm??0].join(',')
  if(seams.has(id))link(i,seams.get(id)!,0,0)
  else seams.set(id,i)
 })
 const weights=points.map(v=>v.tee?(v.arm?0:clamp((v.tee.row-.4)*2,0,.55)):v.wear?clamp(v.wear.rise*4,.01,1):v.v<.18?0:clamp((v.v-.18)*3,0,1))
 let last=-Infinity
 return (targets:Vec[],now:number,capsules:Capsule[]=[],projectedScale?:number)=>{
  const dt=clamp((now-last)/1000,1/90,1/24),reset=now-last>230||now<=last
  last=now
  const scale=projectedScale??cameraScale(points,targets)
  const radii=scale*(points[0].tee?.002:.018)
  for(let i=0;i<state.length;i++){
   const t=targets[i],q=state[i],old=prev[i]
   if(reset||!weights[i]){Object.assign(q,t);Object.assign(old,t);continue}
   const x=q.x,y=q.y,z=q.z
   q.x+=(x-old.x)*.77;q.y+=(y-old.y)*.77+scale*dt*dt*1.7;q.z+=(z-old.z)*.77
   old.x=x;old.y=y;old.z=z
   const f=.45*weights[i]
   q.x=t.x+clamp((q.x-t.x)*f,-radii,radii);q.y=t.y+clamp((q.y-t.y)*f,-radii,radii);q.z=t.z+clamp((q.z-t.z)*f,-radii,radii)
  }
  for(let iter=0;iter<2;iter++)for(const e of edges){
   const {i,j}=e,u=state[i],v=state[j],w=weights[i]+weights[j]
   if(!w)continue
   const x=u.x-v.x,y=u.y-v.y,z=u.z-v.z,d=Math.sqrt(x*x+y*y+z*z)
   if(d<.00001)continue
   const alpha=e.compliance/(dt*dt)
   if(!iter)e.lambda=0
   const dl=(e.length*scale-d-alpha*e.lambda)/(w+alpha)
   e.lambda+=dl
   const m=weights[i]*dl/d,n=weights[j]*dl/d
   u.x+=x*m;u.y+=y*m;u.z+=z*m
   v.x-=x*n;v.y-=y*n;v.z-=z*n
  }
  for(let i=0;i<state.length;i++){
   const q=state[i],t=targets[i]
   if(points[i].tee&&!weights[i])continue
   t.x+=clamp(q.x-t.x,-radii,radii)
   t.y+=clamp(q.y-t.y,-radii,radii)
   t.z+=clamp(q.z-t.z,-radii,radii)
   if(points[i].arm&&points[i].along!>.06)for(const c of capsules)if(c.arm===points[i].arm)repel(t,c)
   if(points[i].wear?.sleeve&&!points[i].wear?.armhole){
    const side=points[i].x>0?1:-1
    for(const c of capsules)if(c.arm===side)repel(t,c)
   }
   Object.assign(q,t)
  }
  // Blended skinning can pull duplicated UV vertices apart. Reconcile
  // positions after collision while keeping their separate texture charts.
  for(const list of groups.values()){
   let x=0,y=0,z=0
   for(const i of list){x+=targets[i].x;y+=targets[i].y;z+=targets[i].z}
   const n=list.length
   for(const i of list){
    const v=targets[i]
    v.x=x/n;v.y=y/n;v.z=z/n;Object.assign(state[i],v)
   }
  }
 }
}
