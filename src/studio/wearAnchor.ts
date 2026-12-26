import {Vector3} from 'three'
import {closeFit,defaultPlacement} from './fingerFit'

type Point={x:number,y:number,z:number,visibility?:number}
export const sites=['手腕','脚踝','手指','颈部','胸前','耳侧','头部']
export function siteOf(label?:string){
 if(label==='手链'||label==='手镯')return '手腕'
 if(label==='脚链')return '脚踝'
 if(label==='戒指')return '手指'
 if(label==='项链')return '颈部'
 if(label==='发箍')return '头部'
 if(label==='耳钉'||label==='耳坠')return '耳侧'
 return '胸前'
}
export type Anchor={center:Vector3,size:number,roll:number,earYaw?:number,axis?:Vector3,normal?:Vector3,radius?:number}
export function locate(site:string,marks:Point[][],w:number,h:number,digit:number,second:boolean,position=defaultPlacement.position,limbOffset=0):Anchor|undefined{
 const first=marks[0]
 if(!first?.length)return
 if(site==='手指'){
  const fit=closeFit(marks,w,h,{...defaultPlacement,digit,position})?.fit
  if(!fit)return
  const {axis,center,radius,normal}=fit
  return {axis,center,radius,normal,size:radius*3.35,roll:Math.atan2(-axis.x,axis.y)}
 }
 function pt(i:number){
  const p=first[i]
  if(p&&(site==='手腕'||(p.visibility??1)>.48)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&Number.isFinite(p.z))
   return new Vector3(p.x*w,(1-p.y)*h,-p.z*w)
 }
 if(site==='手腕'||site==='脚踝'){
  const wrist=site==='手腕',i=second?28:27
  if(wrist&&marks.length!==1)return
  const a=pt(wrist?0:i),b=pt(wrist?9:i-2)
  if(!a||!b)return
  const axis=b.clone().sub(a)
  const span=Math.hypot(axis.x,axis.y)
  if(span<20)return
  const u=pt(5),v=pt(17)
  if(wrist&&(!u||!v))return
  const size=wrist?Math.hypot(u!.x-v!.x,u!.y-v!.y)*1.15:span*.36
  if(size<18||size>Math.min(w,h)*.85)return
  axis.z=Math.min(span*.65,Math.max(-span*.65,axis.z))
  const center=a.clone().addScaledVector(axis,(wrist?-.125:.095)+limbOffset)
  const roll=Math.atan2(-axis.x,axis.y)
  axis.normalize()
  const normal=new Vector3(0,0,1).addScaledVector(axis,-axis.z).normalize()
  return {center,size,axis,normal,roll,radius:size*.31}
 }
 const head=site==='耳侧'||site==='头部'
 const a=pt(head?7:11),b=pt(head?8:12)
 if(!a||!b)return
 const size=Math.hypot(a.x-b.x,a.y-b.y)
 if(size<20)return
 const center=a.clone().lerp(b,.5)
 if(site==='耳侧'){
  const nose=pt(0)
  const roll=Math.atan((a.y-b.y)/(a.x-b.x||1))
  const c=Math.cos(roll),s=Math.sin(roll)
  // Project the nose onto the ear line so head roll isn't mistaken for yaw.
  const offset=nose?((nose.x-center.x)*c+(nose.y-center.y)*s)/size:0
  const earYaw=Math.max(-1,Math.min(1,offset))
  center.x+=size*.07*s;center.y-=size*.07*c
  return {center,size:size/.44,roll,earYaw}
 }
 center.y+=size*(site==='头部'?.25:site==='颈部'?-.12:-.28)
 return {center,size:size*(site==='头部'?1.36:site==='颈部'?.72:.28),roll:Math.atan((a.y-b.y)/(a.x-b.x||1))}
}
