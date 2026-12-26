import {CatmullRomCurve3,Vector3} from 'three'
import {gapSquared,type linkRig} from './linkMotion'
import {layout,oval,pattern,type Located,type Rail} from './rails'

type Pose={item:Located,turn:number,dx:number,dy:number,flex?:ReturnType<typeof linkRig>}
type Wire={center:Vector3,points:Vector3[]}
function chain(pose:Pose){
 const {item,flex}=pose
 const {rx,ry,radius,instances}=pattern(item)
 const sample=new CatmullRomCurve3(oval(rx,ry,item.row.motif),true).getSpacedPoints(item.row.motif?64:36)
 const reach=Math.max(...sample.map(v=>v.length()))+radius
 const source:Wire[]=flex?flex.links.map(l=>({center:l.position,points:l.points})):
  instances.map(({center,q})=>({center,points:sample.map(v=>v.clone().applyQuaternion(q).add(center))}))
 const world=source.map(l=>({center:new Vector3(),points:l.points.map(()=>new Vector3())}))
 const min=new Vector3(),max=new Vector3()
 function update(){
  const c=Math.cos(pose.turn),s=Math.sin(pose.turn)
  const move=(v:Vector3,p:Vector3)=>p.set(c*v.x-s*v.y+pose.dx,s*v.x+c*v.y+pose.dy,v.z)
  min.setScalar(Infinity);max.setScalar(-Infinity)
  for(let i=0;i<source.length;i++){
   const l=source[i],w=world[i]
   move(l.center,w.center);min.min(w.center);max.max(w.center)
   for(let j=0;j<l.points.length;j++)move(l.points[j],w.points[j])
  }
  min.addScalar(-reach);max.addScalar(reach)
 }
 update()
 return {world,reach,radius,min,max,update}
}
type Chain=ReturnType<typeof chain>
function intersects(a:Chain,b:Chain){
 if(a.min.x>b.max.x||b.min.x>a.max.x||a.min.y>b.max.y||b.min.y>a.max.y||a.min.z>b.max.z||b.min.z>a.max.z)return false
 const reach2=(a.reach+b.reach)**2,d=a.radius+b.radius
 for(const one of a.world)for(const two of b.world){
  if(one.center.distanceToSquared(two.center)>reach2)continue
  for(let k=1;k<one.points.length;k++){
   const p=one.points[k-1],q=one.points[k]
   const x0=Math.min(p.x,q.x)-d,x1=Math.max(p.x,q.x)+d,y0=Math.min(p.y,q.y)-d,y1=Math.max(p.y,q.y)+d
   for(let j=1;j<two.points.length;j++){
    const u=two.points[j-1],v=two.points[j]
    if(u.x<x0&&v.x<x0||u.x>x1&&v.x>x1||u.y<y0&&v.y<y0||u.y>y1&&v.y>y1)continue
    if(gapSquared(p,q,u,v)<d*d)return true
   }
  }
 }
 return false
}
// Only compare paths on the same ear. A motion group is a whole branch
// below its first moving hinge, including rigid children and bridges.
export function chainMonitor(poses:Pose[],groups?:number[],focus?:number){
 const wires=poses.flatMap((p,i)=>p.item.row.mode==='链条'?[{item:p.item,group:groups?.[i]??-1,wire:chain(p)}]:[])
 const pairs:{a:typeof wires[number],b:typeof wires[number]}[]=[]
 for(const [i,a] of wires.entries())for(let j=0;j<i;j++){
  const b=wires[j]
  if(a.item.side!==b.item.side||focus!==undefined&&a.item.i!==focus&&b.item.i!==focus)continue
  if(!groups||a.group>=0||b.group>=0)pairs.push({a,b})
 }
 const moving=groups?wires.filter(w=>w.group>=0):wires
 function hits(refresh=false){
  if(refresh)for(const w of moving)w.wire.update()
  return pairs.filter(({a,b})=>intersects(a.wire,b.wire))
 }
 return {active:pairs.length>0,hits}
}
export function crossContacts(rows:Rail[],label?:string,focus?:number){
 if(rows.filter(r=>r.mode==='链条').length<2)return []
 const poses=layout(rows,label).map(item=>({item,dx:0,dy:0,turn:0}))
 return chainMonitor(poses,undefined,focus).hits().map(({a,b})=>({first:b.item.i,second:a.item.i,side:a.item.side}))
}
export function canOffset(rows:Rail[],index:number){
 const r=rows[index]
 return r?.mode==='链条'&&r.parent>=0&&!r.closed&&r.endAt===undefined&&!rows.some(t=>t.parent===index||t.endParent===index)
}
export function offsetChain(rows:Rail[],label:string|undefined,index:number){
 if(!canOffset(rows,index))throw Error('请选择单端挂接、没有下级的末端垂链')
 const r=rows[index]
 if(!crossContacts(rows,label,index).length)return r.at
 const next=rows.slice(),candidate={...r}
 next[index]=candidate
 // Arc-length percentages work for curved and periodically closed carriers.
 const loop=rows[r.parent].closed
 for(let i=1;i<=(loop?50:100);i++)for(const sign of [1,-1]){
  const at=r.at+sign*i/100
  if(!loop&&(at<0||at>1))continue
  candidate.at=Number((loop?(at+1)%1:at).toFixed(6))
  if(!crossContacts(next,label,index).length)return candidate.at
 }
 throw Error('沿上级路径未找到无干涉挂点，请调整垂链形状或转角')
}

export const defaultSpan={from:18,to:82}
// Redistribute only free ends with the same parent and the same authoring
// side. Distances on the parent curve are fractions of arc length.
export function chainGroup(rows:Rail[],index:number){
 if(!canOffset(rows,index))return []
 const target=rows[index]
 return rows.flatMap((r,i)=>r.parent===target.parent&&r.side===target.side&&canOffset(rows,i)?[i]:[])
  .sort((a,b)=>rows[a].at-rows[b].at||a-b)
}
export function spaceChains(rows:Rail[],label:string|undefined,index:number,start:number,end:number){
 const group=chainGroup(rows,index)
 if(group.length<2)throw Error('请选同一侧、同一上级的两条或更多末端垂链')
 if(!(start>=0&&start<end&&end<=100))throw Error('请在 0 到 100% 内设置递增的挂接范围')
 const full=rows[rows[index].parent].closed&&start===0&&end===100
 const next=rows.slice()
 group.forEach((i,j)=>{
  const position=start+(end-start)*j/(group.length-(full?0:1))
  next[i]={...rows[i],at:Number((position/100).toFixed(6))}
 })
 const conflict=crossContacts(next,label).find(c=>group.includes(c.first)||group.includes(c.second))
 if(conflict)throw Error('路径 '+(conflict.first+1)+' 与 '+(conflict.second+1)+' 仍有干涉，请扩大范围或调整转角')
 return next
}
