import {designs,type Path} from '@freesewing/collection'
import {cisFemaleAdult,cisMaleAdult} from '@freesewing/models'
import type {XY} from './drafting'

export type Recipe={design:string,base:string,measurements:Record<string,number>,options:Record<string,number|boolean|string>}
export type Cut={material:string,count:number,identical:boolean,bias:boolean,fold:boolean}
export type Paper={name:string,lines:XY[][],cuts?:Cut[],axis?:[XY,XY]}
type Instruction={materials?:Record<string,{cut:number,identical:boolean,onBias:boolean,onFold:boolean}[]>,cutOnFold?:{x:number,y:number}[]}
export const presets=Object.fromEntries([cisFemaleAdult,cisMaleAdult].flatMap((table,i)=>Object.entries(table).map(([size,value])=>[(i?'B':'A')+size,value]))) as Record<string,Record<string,number>>
export function info(id:string){
 const d=designs[id],cfg=d.patternConfig
 const options=Object.entries(cfg.options).flatMap(([key,o])=>{
  if(!o?.menu)return []
  const kind=(['pct','count','mm','bool','list'] as const).find(k=>o[k]!=null)
  if(!kind)return []
  const value=kind==='list'?o.dflt:o[kind]
  if(value==null||!['number','boolean','string'].includes(typeof value))return []
  if(typeof value==='number'&&(!Number.isFinite(o.min)||!Number.isFinite(o.max)))return []
  return [{key,kind,value,min:o.min,max:o.max,choices:o.list}]
 })
 return {keys:cfg.measurements,options,name:d.designConfig.data.name}
}
export function catalog(){
 return {designs:Object.fromEntries(Object.keys(designs).filter(k=>k!=='library').map(id=>[id,info(id)])),presets}
}
function distance(a:XY,b:XY){return Math.hypot(a[0]-b[0],a[1]-b[1])}
function extract(path:Path,open=false){
 const lines:XY[][]=[]
 let last:XY|undefined
 for(const o of path.ops){
  if(o.type==='close')break
  if(!o.to)continue
  const end:XY=[o.to.x,o.to.y]
  if(!end.every(Number.isFinite))return []
  if(!last||o.type==='move'){
   if(lines.length&&last&&distance(last,end)>.1)return []
   last=end;continue
  }
  const a:XY=last
  if(o.type==='curve'){
   const cp=[o.cp1,o.cp2]
   lines.push(Array.from({length:25},(_,i):XY=>{
    const t=i/24,u=1-t
    const axis=(j:0|1,k:'x'|'y')=>u**3*a[j]+3*u*u*t*cp[0][k]+3*u*t*t*cp[1][k]+t**3*end[j]
    return [axis(0,'x'),axis(1,'y')]
   }))
  }else if(distance(a,end)>.01)lines.push([a,end])
  last=end
 }
 if(!lines.length||!last)return []
 if(!open&&distance(last,lines[0][0])>.1){
  if(!path.ops.some(o=>o.type==='close'))return []
  lines.push([last,lines[0][0]])
 }
 return lines
}
// Some patterns use separate hem, shoulder and armhole paths. Join only
// unambiguous matching fabric endpoints, without bridging missing geometry.
function joinOutline(paths:Record<string,Path>){
 const runs=Object.entries(paths).filter(([id,p])=>!p.hidden&&!id.startsWith('__')&&p.attributes.list.class?.join(' ')==='fabric')
  .map(([,p])=>extract(p,true)).filter(r=>r.length)
 if(runs.length<2)return []
 const chain=runs.shift()!
 const head=chain[0][0]
 while(runs.length){
  const tail=chain.at(-1)!.at(-1)!
  const matches=runs.filter(r=>distance(tail,r[0][0])<.05||distance(tail,r.at(-1)!.at(-1)!)<.05)
  if(matches.length!==1)return []
  const next=matches[0]
  runs.splice(runs.indexOf(next),1)
  if(distance(tail,next[0][0])>=.05)next.reverse().forEach(line=>line.reverse())
  chain.push(...next)
 }
 return distance(head,chain.at(-1)!.at(-1)!)<.05?chain:[]
}
function paper(name:string,paths:Record<string,Path>):Paper{
 if(name==='sarah.front'||name==='sarah.back'){
  const order=name.endsWith('front')?['sideFront','frontBottom','mirroredSideFront','frontTop']:['sideBack','backTop','mirroredSideBack','backBottom']
  const ops=order.flatMap(id=>paths[id]?.ops??[])
  if(ops.length)return {name,lines:extract({...paths[order[0]],ops})}
 }
 let best:XY[][]=[],weight=0
 for(const [id,p] of Object.entries(paths)){
  if(p.hidden||id.startsWith('__')||/^(sa|saBase|saBasis|dart|hint|fold|grainline)$/i.test(id))continue
  const lines=extract(p)
  const area=Math.abs(lines.flat().reduce((s,[x,y],i,a)=>i?s+a[i-1][0]*y-x*a[i-1][1]:0,0))*.5
  const value=area*(id==='seam'?1e6:/seam/i.test(id)?10:1)
  if(area>20&&value>weight){weight=value;best=lines}
 }
 return {name,lines:best.length?best:joinOutline(paths)}
}
export function draft(r:Recipe){
 const d=designs[r.design],base=presets[r.base]
 if(!d||!base)throw Error('未知制版款式或基准')
 const meta=info(r.design),measurements={...base},options:Recipe['options']={}
 for(const k of meta.keys){
  const n=r.measurements[k]??base[k]
  if(!Number.isFinite(n)||n<(k==='shoulderSlope'?0:1)||n>(k==='shoulderSlope'?75:3500))throw Error('请检查量体数据 '+k)
  measurements[k]=n
 }
 for(const o of meta.options){
  const v=r.options[o.key]
  if(v===undefined)continue
  if(typeof v!==typeof o.value||typeof v==='number'&&(!Number.isFinite(v)||v<o.min||v>o.max)||typeof v==='string'&&!o.choices?.includes(v))throw Error('参数超出范围 '+o.key)
  options[o.key]=o.kind==='pct'?Number(v)/100:v
 }
 const p=new d({measurements,options,complete:true,expand:true,sa:0}).draft()
 const pieces=Object.entries(p.parts[0]).filter(([,v])=>!v.hidden).map(([n,v])=>paper(n,v.paths))
 if(r.design==='gozer'){
  // Gozer represents the perimeter as a point with a circular annotation.
  // Use the expanded drafting points, not the reduced print preview.
  const {left,right}=p.parts[0]['gozer.ghost'].points
  const radius=(right.x-left.x)/2
  const circle=Array.from({length:96},(_,i):XY=>[radius*Math.cos(i*Math.PI/48),radius*Math.sin(i*Math.PI/48)])
  pieces[0].lines=circle.map((p,i)=>[p,circle[(i+1)%circle.length]])
 }
 // Read the plugin store before render strips drafting metadata. Only
 // retain plain dimensions and fabric instructions, never the pattern graph.
 const stores=(p as unknown as {setStores:{get:(s:string)=>Record<string,Instruction>|undefined}[]}).setStores
 const cuts=stores[0].get('cutlist')
 for(const piece of pieces){
  const c=cuts?.[piece.name]
  if(!c)continue
  piece.cuts=Object.entries(c.materials??{}).flatMap(([material,rows])=>rows.filter(r=>Number.isSafeInteger(r.cut)&&r.cut>0).map(r=>({
   material,count:r.cut,identical:!!r.identical,bias:!!r.onBias,fold:!!r.onFold
  })))
  const axis=c.cutOnFold
  if(axis?.length===2&&axis.every(({x,y})=>Number.isFinite(x)&&Number.isFinite(y))){
   piece.axis=[[axis[0].x,axis[0].y],[axis[1].x,axis[1].y]]
  }
 }
 // Some annotations contain an unescaped ampersand.
 const svg=p.render().replace(/&(?!(?:#\d+|#x[\da-fA-F]+|amp|apos|quot|lt|gt);)/g,'&amp;')
 if(!pieces.length||!svg.includes('<svg')||/\bNaN\b|\bInfinity\b/.test(svg))throw Error('此组数据无法制版，请检查尺寸比例')
 return {pieces,svg}
}
export type Catalog=ReturnType<typeof catalog>
export type Draft=ReturnType<typeof draft>
