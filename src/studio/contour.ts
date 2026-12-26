import type {Part} from '../modules/garments'
import {roundBand,sectionAt,bandScale} from '../contracts/ringSeats'
import {CatmullRomCurve3,Vector3} from 'three'
export type Drop=NonNullable<Part['earPath']>
export type Node=Drop['nodes'][number]
export type Band=NonNullable<Part['band']>
export function bandPath(b:Band){
 const s=100*bandScale(b)
 return Array.from({length:160},(_,i)=>{
  const t=Math.PI*i/80,r=s*(b.diameter/2+sectionAt(b,t).wall)
  return (i?'L':'M')+Math.sin(t)*r+' '+(-Math.cos(t)*r)
 }).join('')+'Z M0 '+(-s*b.diameter/2)+' a1 1 0 1 0 0 '+(s*b.diameter)+' a1 1 0 1 0 0 '+(-s*b.diameter)+'Z'
}
export const shanks=['波浪','扭带','宽肩','均匀'] as const
export function shankStyle(name:string){
 return roundBand().map((v,i)=>{
  const a=i*Math.PI/6
  if(name==='波浪')return {...v,wall:Math.round(145+80*Math.cos(a*4))}
  if(name==='扭带')return {...v,shift:Math.round(20*Math.sin(a*2))/10||0,breadth:Math.round(110+35*Math.cos(a*2))}
  if(name==='宽肩')return {...v,wall:Math.round(135+65*Math.cos(a)),breadth:Math.round(130+60*Math.cos(a))}
  return v
 })
}
export const drops=['素环','弧月','水滴环','流线','直坠'] as const
export function dropStyle(name:string):Drop{
 if(name==='素环')return {nodes:Array.from({length:11},(_,i)=>[16*Math.sin((i+1)*Math.PI/6),16*(1-Math.cos((i+1)*Math.PI/6)),0]),mirror:true,closed:true,stone:0,wire:1.65,post:false}
 const nodes:Node[]=name==='弧月'?[[12,14,3],[15,35,6],[6,52,3],[-10,58,0]]:
 name==='水滴环'?[[13,27,2],[15,46,3],[0,59,0],[-15,46,-3],[-13,27,-2]]:
 name==='流线'?[[13,12,5],[0,26,0],[-12,40,-5],[4,58,0]]:[[0,23,0],[0,52,0]]
 return {nodes,mirror:true,closed:name==='水滴环',stone:name==='水滴环'?0:9,wire:1.65}
}
export function dropCurve(d:Drop,side=1){
 const k=d.mirror?side:1
 return new CatmullRomCurve3([new Vector3(),...d.nodes.map(([x,y,z])=>new Vector3(k*x,-y,z))],d.closed)
}
export function wirePath(d:Drop,side=1){
 return dropCurve(d,side).getPoints(128).map((v,i)=>(i?'L':'M')+v.x+' '+(-v.y)).join('')
}
