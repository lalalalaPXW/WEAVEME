import {CatmullRomCurve3,Vector3} from 'three'
import {oval,pattern,layout,type Rail,type Located} from './rails'

export type LinkPose={turn:number,dx:number,dy:number}
const rad=Math.PI/180
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const a=new Vector3(),b=new Vector3(),r=new Vector3()
// Closest points on two finite wire segments. Clamp both parameters again
// after projecting onto an endpoint, including parallel and degenerate edges.
export function gapSquared(p:Vector3,q:Vector3,u:Vector3,v:Vector3){
 a.subVectors(q,p);b.subVectors(v,u);r.subVectors(p,u)
 const aa=a.lengthSq(),bb=b.lengthSq(),ab=a.dot(b),ar=a.dot(r),br=b.dot(r)
 const det=aa*bb-ab*ab
 let s=det>1e-15?clamp((ab*br-bb*ar)/det):0
 let t=bb?(ab*s+br)/bb:0
 if(t<0||t>1||!bb){t=clamp(t);s=aa?clamp((ab*t-ar)/aa):0}
 return r.addScaledVector(a,s).addScaledVector(b,-t).lengthSq()
}

export function linkRig(item:Located){
 const {path,row}=item
 if(!row.bendLimit)return
 const {rx,ry,radius,instances}=pattern(item),limit=row.bendLimit*rad
 const sample=new CatmullRomCurve3(oval(rx,ry,row.motif),true).getSpacedPoints(row.motif?64:36)
 const size=Math.max(...sample.map(v=>v.length()))+radius
 // Solve from the anchored link. Expose poses in mesh index order below.
 const point=(i:number)=>path.getPointAt((row.pinEnd?row.count-i:i)/row.count)
 const links=(row.pinEnd?instances.slice().reverse():instances).map(({center,q},i)=>{
  const pivot=point(i),end=point(i+1)
  const rest=Math.atan2(end.x-pivot.x,pivot.y-end.y)
  const wire=sample.map(v=>v.clone().applyQuaternion(q).add(center))
  return {turn:0,dx:0,dy:0,pivot,center,wire,rest,speed:0,angle:0,
   points:wire.map(v=>v.clone()),position:center.clone()}
 })
 const spacing=path.getLength()/links.length
 const omega=Math.min(22,Math.sqrt(640/Math.max(1,spacing)))
 function place(i:number,angle:number){
  const prev=links[i-1],l=links[i],{x,y}=l.pivot
  l.angle=angle;l.turn=prev.turn+angle
  const c=Math.cos(l.turn),s=Math.sin(l.turn),u=Math.cos(prev.turn)-c,v=Math.sin(prev.turn)-s
  l.dx=prev.dx+u*x-v*y;l.dy=prev.dy+v*x+u*y
  const transform=(p:Vector3,dest:Vector3)=>dest.set(p.x*c-p.y*s+l.dx,p.x*s+p.y*c+l.dy,p.z)
  transform(l.center,l.position)
  l.wire.forEach((p,k)=>transform(p,l.points[k]))
 }
 function crossing(i:number,j:number){
  const x=links[i],y=links[j]
  if(x.position.distanceToSquared(y.position)>4*size*size)return false
  const d2=4*radius*radius
  for(let k=1;k<x.points.length;k++)for(let m=1;m<y.points.length;m++)
   {
    const p=x.points[k-1],q=x.points[k],u=y.points[m-1],v=y.points[m],diam=2*radius
    if(Math.max(p.x,q.x)+diam<Math.min(u.x,v.x)||Math.max(u.x,v.x)+diam<Math.min(p.x,q.x)||
       Math.max(p.y,q.y)+diam<Math.min(u.y,v.y)||Math.max(u.y,v.y)+diam<Math.min(p.y,q.y))continue
    if(gapSquared(p,q,u,v)<d2)return true
   }
  return false
 }
 // Existing contacts are reported separately. Do not snap a hand-drawn
 // chain into a different shape just to remove an initial intersection.
 const initial=new Set<number>()
 for(let i=1;i<links.length;i++)for(let j=0;j<i;j++)if(crossing(i,j))initial.add(i*64+j)
 const prior=new Float64Array(links.length)
 let base=0,blocked=0
 function step(elapsed:number,tilt:number,impulse:number){
  if(initial.size||!elapsed){
   for(let i=1;i<links.length;i++){place(i,0);links[i].speed=0}
   base=0;blocked=0;return
  }
  const steps=Math.ceil(elapsed*90),dt=elapsed/steps
  const change=(tilt-base)/steps
  for(let k=0;k<steps;k++){
   let collision=false
   for(let i=1;i<links.length;i++){
    const l=links[i],prev=links[i-1]
    prior[i]=l.angle
    const angle=l.rest+base+l.turn
    const torque=-Math.sin(angle)+impulse*Math.cos(angle)-.68*l.angle
    l.speed+=dt*(omega*omega*torque-omega*(.54*l.speed+.24*(l.speed-prev.speed)))
    const raw=l.turn+dt*l.speed-change-prev.turn
    const next=Math.max(-limit,Math.min(limit,raw))
    if(next!==raw&&raw*l.speed>0)l.speed*=-.16
    place(i,next)
    for(let j=i-1;j>=0;j--)if(!initial.has(i*64+j)&&crossing(i,j)){
     blocked++;collision=true;break
    }
    if(collision){
     for(let j=1;j<=i;j++){
      place(j,prior[j]);links[j].speed*=-.18
     }
     break
    }
   }
   base+=change
  }
 }
 const saved=new Float64Array(links.length*2)
 function remember(){
  for(let i=1;i<links.length;i++){saved[2*i]=links[i].angle;saved[2*i+1]=links[i].speed}
 }
 function restore(orientation:number){
  // The obstacle cancelled the attempted bend, not the head motion.
  // Carrying forward the old tilt would repeatedly reapply the same impact.
  base=orientation
  for(let i=1;i<links.length;i++){place(i,saved[2*i]);links[i].speed=-.14*saved[2*i+1]}
 }
 return {links:row.pinEnd?links.slice().reverse():links,step,remember,restore,initial:initial.size,get blocked(){return blocked}}
}

export function wireContacts(rows:Rail[],label:string|undefined,index:number){
 if(!rows[index]?.bendLimit)return 0
 return layout(rows,label).reduce((sum,item)=>item.i===index?sum+(linkRig(item)?.initial??0):sum,0)
}
// Use the widest sampled gauge with a small reserve. Reject unrepairable
// layouts, e.g. intersecting centre lines, instead of thinning indefinitely.
export function fitWire(rows:Rail[],label:string|undefined,index:number){
 if(!rows[index]?.bendLimit)throw Error('请先在末端垂链启用逐节摆动')
 if(!wireContacts(rows,label,index))return rows[index].radius
 const next=rows.slice(),candidate={...rows[index]}
 next[index]=candidate
 let lo=.4,hi=candidate.radius
 candidate.radius=lo
 if(wireContacts(next,label,index))throw Error('最细线材仍有干涉，请调整链节或路径')
 for(let i=0;i<9;i++){
  candidate.radius=(lo+hi)*.5
  if(wireContacts(next,label,index))hi=candidate.radius
  else lo=candidate.radius
 }
 return Math.max(.4,Math.floor(lo*.94*100)/100)
}
