import {edges} from './edgeTrim'
import {fastening} from '../modules/design-engine'
import {newLayer} from './drapeDraft'
import type {Drape} from '../contracts'

export const petalExample='沿正面第3层从第2点到第4点加5片象牙白花瓣叠片，垂长12%，错落40%'
export type Profile=[number,number][]
export const customExample='沿正面第3层从第2点到第4点加5片象牙白自绘叠片，垂长12%，错落40%，轮廓(100,28)(75,90)(54,56)(31,100)(0,30)'
export function parseProfile(q:string):Profile{
 const body=q.split('轮廓').at(-1)!.trim().replaceAll('（','(').replaceAll('）',')').replaceAll('，',',')
 if(!/^(?:\(\s*\d{1,3}\s*,\s*\d{1,3}\s*\)\s*){1,32}$/.test(body))throw Error('请在末尾提供轮廓，例如轮廓(90,50)(60,100)(10,60)')
 return [...body.matchAll(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)].map(m=>[+m[1]/100,+m[2]/100])
}
export type Flaps={count:number,length:number,stagger:number,inward:boolean,style:'花瓣'|'尖羽'|'自绘',profile?:Profile,color?:string,fabric?:Drape['fabric']}
// Subdivide by distance, not by vertex count. Retain every authored corner
// on the fastening edge of each independent patch.
export function petalPanels(panel:Parameters<typeof edges>[0],start:number,end:number,reverse:boolean,o:Flaps){
 const {count,length,stagger,inward,style}=o
 if(!Number.isInteger(count)||count<1||count>8||![length,stagger].every(Number.isFinite)||length<.035||length>.32||stagger<0||stagger>.75)
  throw Error('请用 1 至 8 片，垂长 3.5% 至 32%，错落 0 至 75%')
 if(style==='自绘'&&(!o.profile?.length||o.profile.length>32||o.profile.some(([x,y])=>!(x>=0&&x<=1&&y>=.03&&y<=1))))throw Error('自绘轮廓需要 1 至 32 个点，横向 0 至 100，纵向 3 至 100')
 const path=edges(panel,start,end,reverse)
 const source=panel.id?{layer:panel.id}:panel.panel!==undefined?{panel:panel.panel}:undefined
 const area=panel.nodes.reduce((a,[x,y],i,ring)=>{
  const [u,v]=ring[(i+1)%ring.length]
  return a+x*v-y*u
 },0)
 const sign=Math.sign(area)*(reverse?-1:1)*(inward?-1:1)
 const make=(i:number)=>{
  const nodes=fastening(path,i,count),a=nodes[0],b=nodes.at(-1)!
  const pins=nodes.length
  const dx=b[0]-a[0],dy=b[1]-a[1],w=Math.hypot(dx,dy)
  const depth=length*(1-stagger*(i%2?.95:.15)*(.75+.25*Math.cos(i*1.4)))
  const profile=style==='自绘'?o.profile!:style==='花瓣'?[[1.12,.31],[1.1,.66],[.94,.86],[.72,.965],[.5,1],[.28,.965],[.06,.86],[-.1,.66],[-.12,.31]]:
   [[1,.32],[.85,.58],[.12,1],[.19,.72],[.01,.81],[.12,.54],[-.04,.63],[.04,.34]]
  for(const [along,out] of profile){
   const d=out*depth*sign/w
   nodes.push([a[0]+dx*along+dy*d,a[1]+dy*along-dx*d,1])
  }
  try{
   return newLayer('叠片',panel.side,nodes,{...(source?{follow:{source,vertices:panel.nodes.length,start,end,reverse,index:i,count,pins}}:{}),color:o.color??panel.accent,accent:panel.color,fabric:o.fabric??panel.fabric,
    seed:(panel.seed+start*31+end*11+i*313)%65536,angle:Math.atan2(dy,dx)*180/Math.PI,
    density:Math.min(48,Math.max(8,Math.round(1.6/w))),lift:.022+.008*(i%2),variation:.43})
  }catch{throw Error('第 '+(i+1)+' 片超界、面积过小或自交，请调整垂长、朝向或选边范围')}
 }
 return Array.from({length:count},(_,i)=>make(i))
}


// Old projects persist only free contours. Bind on explicit request and only
// if every segment matches exactly one child, including every pinned corner.
export function reattach(layers:Drape[],panel:Parameters<typeof edges>[0],start:number,end:number,reverse:boolean,count:number){
 const source=panel.id?{layer:panel.id}:panel.panel!==undefined?{panel:panel.panel}:undefined
 if(!source||!Number.isInteger(count)||count<1||count>8)throw Error('请选原边并指定 1 至 8 片')
 const path=edges(panel,start,end,reverse),used=new Set<string>()
 const next=layers.slice()
 for(let i=0;i<count;i++){
  const pins=fastening(path,i,count)
  const candidates=layers.filter(l=>l!==panel&&l.id!==panel.id&&l.side===panel.side&&l.kind==='叠片'&&l.nodes.length>pins.length&&
    pins.every(([x,y],j)=>Math.hypot(l.nodes[j][0]-x,l.nodes[j][1]-y)<1e-7))
  if(candidates.length!==1||used.has(candidates[0].id))throw Error('第 '+(i+1)+' 段找不到唯一匹配的饰片，请核对原边、方向和片数')
  const child=candidates[0]
  used.add(child.id)
  if(child.follow){
   const f=child.follow
   if(f.start!==start||f.end!==end||f.reverse!==reverse||f.count!==count||f.index!==i||
    ('layer' in f.source?f.source.layer!==panel.id:f.source.panel!==panel.panel))throw Error('已有其他挂边，请先解除跟随')
  }else next[layers.indexOf(child)]={...child,follow:{source,start,end,reverse,vertices:panel.nodes.length,count,index:i,pins:pins.length}}
 }
 if(next.every((l,i)=>l===layers[i]))throw Error('这些饰片已在跟随原边')
 return {layers:next,ids:[...used]}
}
