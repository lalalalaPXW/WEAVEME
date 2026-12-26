import {fist} from '../../vendor/bridges/hand'
import {euro} from '../modules/surface'
type Mark={x:number,y:number,z:number}
export type Hand={joints?:Sample[],fist?:boolean,middlePinch?:boolean,palm?:Sample,facing?:number,pointing?:boolean,x:number,y:number,pinch:number,spread:boolean,scissors:boolean,gap:number,angle:number}
export function hand(points:Mark[],world:Mark[],aspect=1):Hand{
 const p=points[8]
 const distance=(a:number,b:number)=>Math.hypot((points[a].x-points[b].x)*aspect,points[a].y-points[b].y)
 const scale=Math.max(.035,distance(0,9),distance(5,17))
 const [i,m,r,l]=[8,12,16,20].map(k=>distance(k,0)>distance(k-2,0)*1.14)
 const dir=(k:number)=>world[k].x-world[0].x
 const depth=(k:number)=>world[k].z-world[0].z
 const dy=(k:number)=>world[k].y-world[0].y
 const angle=Math.atan2(dy(5)*depth(17)-depth(5)*dy(17),dir(5)*dy(17)-dy(5)*dir(17))
 const palm={x:1-(points[5].x+points[17].x+points[9].x)/3,y:(points[5].y+points[17].y+points[9].y)/3}
 const facing=aspect*((points[5].x-points[0].x)*(points[17].y-points[0].y)-(points[17].x-points[0].x)*(points[5].y-points[0].y))/(scale*scale)
 const middlePinch=distance(4,12)<.26*scale&&distance(4,8)>.52*scale&&i&&!m&&(r||l)&&distance(4,16)>.36*scale
 const closed=!i&&!m&&!r&&!l&&fist(points)&&distance(8,0)<1.2*scale
 return {palm,facing,fist:closed,middlePinch,pointing:!middlePinch&&i&&!m&&!r&&!l&&distance(4,8)>.48*scale,x:1-p.x,y:p.y,pinch:distance(4,8)/scale,scissors:i&&m&&!r&&!l,gap:distance(8,12)/scale,spread:i&&m&&r&&l&&distance(4,5)>scale*.45,angle}
}
// A detector may swap the two result slots between frames. Match by palm
// centre before filtering. Only filter real observations, never fill gaps.
export function trackHands(){
 type Track={x:number,y:number,smooth:ReturnType<typeof euro>}
 let prev:Track[]=[],last=-Infinity
 return (frames:Mark[][],world:Mark[][],aspect:number,now:number)=>{
  const centers=frames.map(m=>({x:(m[5].x+m[9].x+m[17].x)/3,y:(m[5].y+m[9].y+m[17].y)/3}))
  const distance=(a:Sample,b:Sample)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y)
  if(now-last>240||now<=last)prev=[]
  last=now
  const matches=centers.flatMap((c,i)=>prev.map((t,j)=>({i,j,d:distance(c,t)}))).sort((a,b)=>a.d-b.d)
  const used=new Set<number>(),from=new Map<number,number>()
  for(const {i,j,d} of matches)if(d<.25&&!used.has(j)&&!from.has(i)){
   from.set(i,j);used.add(j)
  }
  prev=centers.map((c,i)=>({...c,smooth:prev[from.get(i)??-1]?.smooth??euro()}))
  return frames.map((marks,i)=>{
   const filter=prev[i].smooth
   const h=hand(marks.map((m,j)=>({x:filter(j*3,m.x,now),y:filter(j*3+1,m.y,now),z:filter(j*3+2,m.z,now)})),world[i],aspect)
   h.joints=marks.map(p=>({x:1-p.x,y:p.y}))
   const palm=h.palm!
   h.x=.4*h.x+.6*(1-marks[8].x);h.y=.4*h.y+.6*marks[8].y
   palm.x=palm.x*.33+.67*(1-centers[i].x)
   palm.y=palm.y*.33+.67*centers[i].y
   return h
  })
 }
}
export type Mode='观察'|'移动'|'剪裁'
export type Sample={x:number,y:number}
export function track(autoLock=true){
 let action:'移动'|'剪裁'|null=null,openSince=0,last=0,angle:number|undefined,cooldown=0,hold=false
 let path:Sample[]=[],rearm=false
 function cancel(){action=null;path=[];openSince=0;angle=undefined;hold=false}
 return (h:Hand|undefined,time:number,mode:Mode)=>{
  if(!h||(last>0&&time-last>360)){
   if(action)rearm=true
   cancel();last=time;return {type:'取消' as const}
  }
  last=time
  if(h.spread){
   if(!openSince)openSince=time
   if(autoLock&&time-openSince>=500){cancel();return {type:'锁定' as const}}
   if(action){action=null;path=[];rearm=true;return {type:'取消' as const}}
  }else openSince=0
  if(!action&&mode==='观察'){
   if(angle===undefined||time<cooldown)angle=h.angle
   const d=h.angle-angle
   if(Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))>2*Math.PI/3){
    angle=h.angle;cooldown=time+1100;return {type:'翻面' as const}
   }
  }
  const start=mode==='移动'?h.pinch<.28:mode==='剪裁'&&h.scissors&&h.gap>.32
  if(rearm||h.spread){
   if(mode==='移动'?h.pinch>.48:!h.scissors||h.gap<.23)rearm=false
   return {type:'指向' as const}
  }
  if(!start)hold=false
  if(!action&&start&&mode!=='观察'&&!hold){action=mode;path=[]}
  if(!action)return {type:'指向' as const}
  const finish=action==='移动'?h.pinch>.48:h.scissors&&h.gap<.23
  if(action==='剪裁'&&!h.scissors){cancel();return {type:'取消' as const}}
  if(!finish){
   if(path.length>450){cancel();return {type:'取消' as const}}
   path.push({x:h.x,y:h.y})
   return {type:'预演' as const,path}
  }
  const result=path
  path=[];action=null;hold=true
  return result.length>=3?{type:'提交' as const,path:result}:{type:'取消' as const}
 }
}
export function orbitGesture(){
 let wave:{x:number,y:number,time:number,yaw:number,pitch:number}|undefined,cooldown=0
 let last:Hand|undefined,start=0,zoom=1,velocity=0,time=0
 return (hands:Hand[],c:{yaw:number,pitch:number,zoom:number},now:number)=>{
  const h=hands[0],dt=Math.min(.1,(now-time)/1000)
  if(!h){last=undefined;start=0;velocity=0;wave=undefined;time=now;return}
  if(now-time>350){last=undefined;start=0;velocity=0;wave=undefined}
  time=now
  if(hands.length===1&&h.spread&&now>cooldown){
   velocity=0;last=undefined;start=0
   const {x,y}=h.palm??h
   if(!wave||now-wave.time>480)wave={x,y,time:now,yaw:c.yaw,pitch:c.pitch}
   const dx=x-wave.x,dy=y-wave.y
   if(Math.abs(dx)>.25&&Math.abs(dy)<.13&&now-wave.time>=80){
    const step=Math.PI/2
    c.yaw=(Math.round(wave.yaw/step)+Math.sign(dx))*step
    c.pitch=0;wave=undefined;cooldown=now+850
   }else if(h.palm){
    c.yaw=wave.yaw+dx*5
    c.pitch=Math.max(-1.2,Math.min(1.2,wave.pitch+dy*3))
   }
   return
  }
  wave=undefined
  if(hands.length===2){
   const d=Math.hypot(h.x-hands[1].x,h.y-hands[1].y)
   if(!start){start=Math.max(.06,d);zoom=c.zoom}
   c.zoom=Math.min(3,Math.max(.5,zoom*d/start));last=undefined;velocity=0
  }else{
   start=0
   if(h&&h.pinch<(last?.52:.33)){
    if(last){
     velocity=Math.max(-.25,Math.min(.25,(h.x-last.x)*5))
     c.yaw+=velocity;c.pitch=Math.max(-1.2,Math.min(1.2,c.pitch+(h.y-last.y)*4))
    }
    last=h
   }else{
    last=undefined;velocity*=Math.exp(-dt*8);c.yaw+=velocity
    if(!h)velocity=0
   }
  }
 }
}
