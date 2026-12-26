import {Vector3,Quaternion,type Object3D} from 'three'
import {layout,type Located} from './rails'
import {chainMonitor} from './chainContact'
import {linkRig} from './linkMotion'
import {connectors} from './railConnections'
import type {Part} from '../modules/garments'

const rad=Math.PI/180,axis=new Vector3(0,0,1)
export function hingePivot(items:Located[],item:Located){
 const rod=connectors(items,item)[0]
 return rod?.from??item.path.getPointAt(item.row.pinEnd?1:0)
}
// A planar, damped physical pendulum for each independently suspended branch.
// Translate after rotating around the wire contact. Inherit the full parent
// transform, so even nested moving branches cannot drift off their pivots.
export function railRig(items:Located[]){
 const poses=items.map(item=>{
  const {row,side,path}=item
  const pivot=row.swingLimit?hingePivot(items,item):path.getPointAt(row.pinEnd?1:0)
  const limit=(row.swingLimit??0)*rad
  const parent=items.findIndex(t=>t.side===side&&t.i===row.parent)
  let mass=0,inertia=0,x=0,y=0
  if(limit){
   const branch=new Set([item.i])
   for(const t of items){
    if(t.side!==side)continue
    if(branch.has(t.row.parent))branch.add(t.i)
    if(!branch.has(t.i))continue
    const weight=t.path.getLength()*t.row.radius**2*t.row.scale**2
    for(const p of t.path.getSpacedPoints(12)){
     const a=p.x-pivot.x,b=p.y-pivot.y
     mass+=weight;x+=a*weight;y+=b*weight;inertia+=(a*a+b*b)*weight
    }
   }
  }
  const lever=Math.hypot(x,y),rest=lever>mass*.2?Math.atan2(x,-y):0
  const omega=Math.sqrt(1050/Math.max(4,Math.min(65,inertia/(lever||1))))
  return {flex:linkRig(item),item,pivot,parent,limit,omega,rest,angle:0,speed:0,turn:0,dx:0,dy:0}
 })
 function advance(elapsed:number,tilt:number,impulse:number){
  for(const s of poses){
   const parent=poses[s.parent],base=parent?.turn??0
   if(!elapsed){s.speed=0;s.angle=0}
   else if(s.limit){
    const n=Math.ceil(elapsed*120),h=elapsed/n
    for(let j=0;j<n;j++){
     const a=tilt+s.rest+base+s.angle
     s.speed+=h*(s.omega*s.omega*(-Math.sin(a)+impulse*Math.cos(a))-.48*s.omega*s.speed)
     s.angle+=s.speed*h
     if(Math.abs(s.angle)>s.limit){
      s.angle=Math.sign(s.angle)*s.limit
      if(s.angle*s.speed>0)s.speed*=-.16
     }
    }
   }
   s.turn=base+s.angle
   const {x,y}=s.pivot
   const c=Math.cos(base)-Math.cos(s.turn),d=Math.sin(base)-Math.sin(s.turn)
   s.dx=(parent?.dx??0)+c*x-d*y
   s.dy=(parent?.dy??0)+d*x+c*y
   s.flex?.step(elapsed,tilt+s.turn,impulse)
  }
 }
 const groups:number[]=[]
 for(const [i,s] of poses.entries()){
  const inherited=groups[s.parent]??-1
  groups.push(inherited>=0?inherited:s.limit?i:-1)
 }
 const monitor=chainMonitor(poses,groups)
 const saved=poses.map(()=>({angle:0,speed:0,turn:0,dx:0,dy:0}))
 let blocked=0
 function step(dt:number,tilt=0,impulse=0){
  const elapsed=Math.min(.08,Math.max(0,dt))
  if(!elapsed||!monitor.active){
   if(!elapsed)blocked=0
   advance(elapsed,tilt,impulse)
   return poses
  }
  const steps=Math.ceil(elapsed*120)
  for(let j=0;j<steps;j++){
   for(const [i,s] of poses.entries())if(groups[i]>=0){
    const u=saved[i]
    u.angle=s.angle;u.speed=s.speed;u.dx=s.dx;u.dy=s.dy;u.turn=s.turn
    s.flex?.remember()
   }
   advance(elapsed/steps,tilt,impulse)
   // Restoring one branch can put it back in another branch's path.
   // A group gets one hinge-only retry before its entire pose is restored.
   const restored=new Set<number>(),held=new Set<number>()
   for(;;){
    const stopped=new Set<number>()
    for(const {a,b} of monitor.hits(true))for(const g of [a.group,b.group]){
     if(g>=0&&!restored.has(g))stopped.add(g)
    }
    if(!stopped.size)break
    for(const group of stopped){
     if(!held.has(group)&&poses[group].flex){
      // A terminal chain may continue to swing with its previous shape.
      const s=poses[group]
      s.flex!.restore(tilt+s.turn)
      held.add(group)
      continue
     }
     blocked++
     for(const [i,s] of poses.entries())if(groups[i]===group){
      Object.assign(s,saved[i]);s.speed*=-.14;s.flex?.restore(tilt+s.turn)
     }
     restored.add(group)
    }
   }
  }
  return poses
 }
 return {poses,step,get blocked(){return blocked}}
}

export function swingPreview(piece:Object3D,part:Part){
 if(!part.rails?.some(r=>r.swingLimit))return
 const rig=railRig(layout(part.rails,part.label)),q=new Quaternion()
 const links=piece.children.flatMap(node=>{
  const pose=rig.poses.find(s=>s.item.i===node.userData.rail&&s.item.side===Math.sign(node.userData.earAnchor??0))
  return pose?[{node,pose,p:node.position.clone(),rotation:node.quaternion.clone()}]:[]
 })
 return (dt:number,tilt:number)=>{
  rig.step(dt,tilt)
  for(const {node,pose,p,rotation} of links){
   const local=pose.flex?.links[node.userData.linkIndex]
   q.setFromAxisAngle(axis,pose.turn+(local?.turn??0))
   node.quaternion.copy(rotation).premultiply(q)
   node.position.copy(p).applyQuaternion(q)
   if(local){
    const c=Math.cos(pose.turn),s=Math.sin(pose.turn)
    node.position.x+=.01*(c*local.dx-s*local.dy)
    node.position.y+=.01*(s*local.dx+c*local.dy)
   }
   node.position.x+=.01*pose.dx;node.position.y+=.01*pose.dy
  }
  return rig.poses.reduce((n,p)=>n+(p.flex?.links.length??0),0)
 }
}

// SVG uses the opposite Y axis. Apply the same rigid parent transform and
// local link rotations as the 3D preview without changing authoring points.
export function swingSvg(svg:SVGSVGElement,part:Part){
 const rig=railRig(layout(part.rails!,part.label))
 const nodes=Array.from(svg.querySelectorAll<SVGElement>('[data-rail]')).flatMap(node=>{
  const pose=rig.poses.find(s=>s.item.i===Number(node.dataset.rail)&&s.item.side===Math.sign(Number(node.dataset.ear??0)))
  if(!pose)return []
  const links=Array.from(node.querySelectorAll<SVGElement>('[data-link]')).flatMap(el=>{
   const l=pose.flex?.links[Number(el.dataset.link)]
   return l?[{el,l}]:[]
  })
  return [{node,pose,links}]
 })
 const transform=(p:{dx:number,dy:number,turn:number})=>'translate('+p.dx+' '+(-p.dy)+') rotate('+(-p.turn/rad)+')'
 const start=performance.now()
 let last=start,frame=0
 function animate(now:number){
  const t=(now-start)*.001,tilt=.28*Math.sin(t*3)
  rig.step(Math.max(0,now-last)*.001,tilt);last=now
  for(const {node,pose,links} of nodes){
   node.setAttribute('transform','rotate('+(-tilt/rad)+') '+transform(pose))
   for(const {el,l} of links)el.setAttribute('transform',transform(l))
  }
  svg.dataset.swing=String(Math.round(t*1000))
  frame=requestAnimationFrame(animate)
 }
 frame=requestAnimationFrame(animate)
 return ()=>{
  cancelAnimationFrame(frame);delete svg.dataset.swing
  for(const {node,links} of nodes){
   node.removeAttribute('transform')
   for(const {el} of links)el.removeAttribute('transform')
  }
 }
}
