// SPDX-License-Identifier: GPL-3.0-or-later
// Adapted from mrachinskiy/jewelcraft e6118488, source/lib/asset.py
// nearest_coords, calc_gap, and operators/design_report/{report_get,report_fmt}.py.
// Copyright 2015–2026 Mikhail Rachinskiy. Compare all seats without the 4 mm search cutoff.
import {Vector3} from 'three'
import {stoneId,type Seat} from '../contracts/ringSeats'
import {brilliant} from './Facets'
import {gemLabels,carats,STONES,CUTS,type Mineral} from './gemLibrary'
const rounded=(n:number)=>Math.round(n*100)/100
function gem(s:Seat){
 const sin=Math.sin(s.angle),cos=Math.cos(s.angle)
 const position=new Vector3(s.center*sin,s.center*cos,s.shift)
 const normal=new Vector3(sin,cos,0)
 const key=(Object.keys(gemLabels) as Mineral[]).find(m=>gemLabels[m][1].toLowerCase()===s.color.toLowerCase())
 const cut:'ROUND'|'PEAR'|undefined=s.custom||s.shape==='菱形'?undefined:s.shape==='圆形'?'ROUND':'PEAR'
 const geo=brilliant(s.r,s.shape,s.custom)
 geo.computeBoundingBox()
 const size=geo.boundingBox!.getSize(new Vector3()).toArray().map(rounded)
 geo.dispose()
 return {id:stoneId(s),position,normal,size,radius:Math.max(size[0],size[1])/2,key,cut,
  color:s.color,kind:s.custom?'自定切型':s.shape as string}
}
type Gem=ReturnType<typeof gem>
function nearest(a:Gem,b:Gem){
 const u=b.position.clone().sub(a.position).projectOnPlane(a.normal)
 if(u.lengthSq()<1e-12)u.set(a.normal.y,-a.normal.x,0)
 return u.setLength(a.radius).add(a.position)
}
export function gemReport(seats:Seat[]){
 const items=seats.map(gem)
 const groups=new Map<string,{stone:string,cut:string,size:number[],color:string,ct:number|null,ids:string[]}>()
 const gaps:{a:string,b:string,mm:number}[]=[]
 for(const [i,g] of items.entries()){
  const {key,cut,size,color,kind}=g
  const code=[key,cut,kind,...size,color].join('|')
  let group=groups.get(code)
  if(!group){
   group={stone:key?STONES[key].name:'未定',cut:cut?CUTS[cut].name:kind,color,size,ct:key&&cut?carats(key,cut,size)??null:null,ids:[]}
   groups.set(code,group)
  }
  group.ids.push(g.id)
  for(const b of items.slice(0,i)){
   const p=nearest(g,b),q=nearest(b,g)
   const crossing=g.position.distanceTo(q)<g.radius||b.position.distanceTo(p)<b.radius||
    g.position.distanceTo(b.position)<Math.max(g.radius,b.radius)
   gaps.push({a:g.id,b:b.id,mm:p.distanceTo(q)*(crossing?-1:1)})
  }
 }
 const list=Array.from(groups.values()).sort((a,b)=>a.stone.localeCompare(b.stone)||a.cut.localeCompare(b.cut)||b.size[1]-a.size[1]||b.size[0]-a.size[0])
 const gems=list.map(g=>({...g,size:g.cut==='Round'?g.size[1]:[g.size[1],g.size[0]],dimensions:g.size,qty:g.ids.length,
  ct_sum:g.ct===null?null:Math.round(g.ct*g.ids.length*1000)/1000}))
 gaps.sort((a,b)=>a.mm-b.mm)
 return {gems,nearest:gaps[0],alerts:gaps.filter(g=>g.mm<.1),checked:gaps.length,
  warnings:['按色样估算材质，须核实石种。自选色、菱形及自定切型缺少对应参数时不估重。间距按腰围外接圆近似，异形石需复核。'],
  metadata:[{name:'尺寸与间距',value:'mm'},{name:'估重',value:'ct'}]}
}
