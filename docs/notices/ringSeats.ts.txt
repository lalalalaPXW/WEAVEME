import type {Project} from './index'
type Part=Project['parts'][number]
// Nominal seat envelope in units of stone radius. The geometry tests
// compare this independent contract with JewelCraft's rendered claw base.
const defaultProng={diameter:26,taper:18,overlap:55}
type Band=NonNullable<Part['band']>
export type Station=NonNullable<Band['contour']>[number]
export function roundBand():Station[]{
 return Array.from({length:12},()=>({wall:100,breadth:100,shift:0}))
}
// Periodic, bounded interpolation. Angle zero is the top stone.
export function sectionAt(b:Band,angle:number){
 const t=((angle*6/Math.PI)%12+12)%12,i=Math.floor(t)
 const a=b.contour?.[i],c=b.contour?.[(i+1)%12]
 const f=.5-.5*Math.cos(Math.PI*(t-i))
 const step=(k:keyof Station,base:number)=>a&&c?a[k]+(c[k]-a[k])*f:base
 return {wall:b.thickness*step('wall',100)/100,width:b.width*step('breadth',100)/100,shift:step('shift',0)}
}
// Interpolate the change, preserving local variations, wall and shift.
export function taperBand(b:Band,head:boolean,breadth:number):Band{
 const ring=b.contour??roundBand(),delta=breadth-ring[head?0:6].breadth
 const contour=ring.map((s,i)=>{
  const weight=.5+.5*Math.cos(i*Math.PI/6)*(head?1:-1)
  return {...s,breadth:Math.max(55,Math.min(200,s.breadth+delta*weight))}
 })
 return {...b,contour}
}
export const bandScale=(b:Band)=>.83/(b.diameter+b.thickness*2*Math.max(1,...b.contour?.map(v=>v.wall/100)??[]))

export type Arrangement=NonNullable<Part['ringSet']>
type Design=Pick<Part,'ringSet'|'band'|'jewel'|'setting'|'prongs'>
export const solitaire:Arrangement={diameter:4.8,pairs:4,side:1.85,gap:.24,fade:.3,accent:'#daefff'}
export type Seat={row?:number,column?:number,axial?:number,base:number,shift:number,custom?:Arrangement['custom'],i:number,angle:number,center:number,r:number,color:string,shape:NonNullable<Part['jewel']>['shape'],count:number,outer:number}
export function layoutRing(a:Design){
 const b=a.band!,m=a.ringSet!
 // All six shank profiles meet this radius on their midline.
 const R=b.diameter/2+b.thickness*Math.min(1,...b.contour?.map(v=>v.wall/100)??[])
 const seats:Seat[]=[]
 let angle=0,outer=0
 for(let i=0;i<=m.pairs;i++){
  const r=(i===0?m.diameter:m.side*(1-m.fade*(i-1)/Math.max(1,m.pairs-1)))/2
  const style=i?defaultProng:a.setting??defaultProng
  const custom=i?undefined:m.custom
  const reach=custom?Math.max(...custom.radii)/100:1
  const extent=r*Math.max(reach+(custom ? .095 : .09),reach+style.diameter/100*(1-style.overlap/100+style.taper/200))
  // Reserve a wedge from the shank outwards, including the claw bases.
  if(i)angle+=Math.atan(outer/R)+Math.atan(extent/R)+m.gap/R
  outer=extent
  for(const sign of i?[-1,1]:[1]){
   const section=sectionAt(b,sign*angle),base=b.diameter/2+section.wall
   seats.push({i:sign*i,r,base,shift:section.shift,angle:sign*angle,outer:extent,custom,center:base+r*Math.max(.91,(custom?.pavilion??87)/100+.04),
    shape:i?'圆形':a.jewel?.shape??'圆形',color:i?m.accent:a.jewel?.accent??'#136e79',count:i?4:a.prongs??4})
  }
 }
 if(m.rows&&m.rows>1)return adjustSeats(b,m,pave(b,m,seats[0]))
 for(const s of seats)if(s.i)s.color=m.stoneColors?.[stoneId(s)]??s.color
 const wrap=angle+Math.atan(outer/R)
 const issue=wrap>Math.PI-.015?'两侧配石在戒底相遇，请减小颗数、石径或间距。':seats.some(s=>s.i&&s.r*2>sectionAt(b,s.angle).width+1e-8)?'配石直径大于带宽，请减小配石或加宽戒圈。':''
 return adjustSeats(b,m,{R,seats,issue,wrap})
}
// Slot IDs survive omissions so removing a stone never renumbers its neighbors.
// Tangent offsets use the original outer surface radius, axial offsets follow
// the local section center after the angular move.
function adjustSeats(b:Band,m:Arrangement,layout:{R:number,seats:Seat[],issue:string,wrap:number}){
 const slots=layout.seats
 if(!m.stoneEdits||!slots.some(s=>m.stoneEdits?.[stoneId(s)]))return {...layout,slots}
 const seats:Seat[]=[]
 let issue='',wrap=0
 for(const s of slots){
  if(!s.i){seats.push(s);continue}
  const id=stoneId(s),e=m.stoneEdits[id]
  if(e?.omit)continue
  const k=(e?.scale??100)/100
  const angle=s.angle+(e?.along??0)/s.base,axial=(s.axial??0)+(e?.across??0)
  const v=sectionAt(b,angle),base=b.diameter/2+v.wall
  const r=s.r*k,outer=s.outer*k
  wrap=Math.max(wrap,Math.abs(angle)+Math.atan(outer/base))
  if(!issue){
   if(s.i*angle<=0||wrap>=Math.PI-.015)issue=id+' 越过主石或戒底，请缩短位移。'
   else if(Math.abs(axial)+(s.row?outer:r)>v.width/2+1e-6)issue=id+' 越出戒臂，请减小石径或横移。'
  }
  seats.push({...s,angle,axial,base,r,outer,center:base+.91*r,shift:v.shift+axial})
 }
 const near=closestSeats(seats)
 if(!issue&&near&&near.gap<-.001)issue=near.a+' 与 '+near.b+' 的预留范围相交，请调整位置或石径。'
 return {R:layout.R,seats,issue,wrap,slots}
}
export function stoneId(s:Seat){
 return s.i?(s.row??1)+(s.i<0?'L':'R')+(s.column??Math.abs(s.i)):'M'
}
// Adapted from lilivy core pave.cpp (GPL-3.0-or-later, blob
// 0abd1207d283187625917a664c4573515b4b632c), lattice_in and pave_points.
// Unroll the band at its inner radius so bending the rows cannot shrink
// their spacing below the estimated allowance at the stone girdles.
function pave(b:Band,m:Arrangement,main:Seat){
 const R=b.diameter/2,rows=m.rows!,seats=[main]
 const extent=m.side/2*1.15,pitch=2*extent+m.gap
 const step=pitch*Math.sqrt(3)/2
 let wrap=0,issue=m.pairs?'':'多排密镶需要每侧至少一列配石。'
 for(let j=0;j<rows;j++){
  const axial=(j-(rows-1)/2)*step
  for(let k=1;k<=m.pairs;k++){
   const distance=main.outer+extent+m.gap+(k-1+(j%2)*.5)*pitch
   const angle=distance/R
   const r=m.side*(1-m.fade*(k-1)/Math.max(1,m.pairs-1))/2
   wrap=Math.max(wrap,angle+extent/R)
   for(const sign of [-1,1]){
    const v=sectionAt(b,sign*angle),base=R+v.wall
    if(Math.abs(axial)+r*1.15>v.width/2+.00001)issue='密镶越出戒臂，请加宽带宽、缩小配石或减少排数。'
    const seat:Seat={i:sign*(j*10+k),row:j+1,column:k,axial,angle:sign*angle,base,
      center:base+.91*r,shift:v.shift+axial,r,outer:r*1.15,color:m.accent,shape:'圆形',count:4}
    seat.color=m.stoneColors?.[stoneId(seat)]??seat.color
    seats.push(seat)
   }
  }
 }
 if(wrap>Math.PI-.015)issue='密镶在戒底相遇，请减少每排颗数。'
 const near=closestSeats(seats)
 if(!issue&&near&&near.gap<-.001)issue=near.a+' 和 '+near.b+' 的预留范围相交，请增加间距或减小轴向偏移。'
 return {R,seats,issue,wrap}
}
export function closestSeats(seats:Seat[]){
 let nearest:{a:string,b:string,gap:number}|undefined
 for(let j=1;j<seats.length;j++)for(let i=0;i<j;i++){
  const a=seats[i],b=seats[j]
  const d=Math.hypot(a.center*Math.sin(a.angle)-b.center*Math.sin(b.angle),
   a.center*Math.cos(a.angle)-b.center*Math.cos(b.angle),a.shift-b.shift)
  const gap=d-a.outer-b.outer
  if(!nearest||gap<nearest.gap)nearest={a:stoneId(a),b:stoneId(b),gap}
 }
 return nearest
}
function cutName(s:Seat){
 const v=s.custom
 return v?'自定腰线 '+v.radii.join('/')+' · 台面 '+v.table+'% · 冠高 '+v.crown+'% · 亭深 '+v.pavilion+'%':s.shape
}
export function ringDescription(a:Design){
 if(!a.band||!a.ringSet)return ''
 const {seats,issue}=layoutRing(a)
 return '主石 '+cutName(seats[0])+' '+seats[0].r*2+' mm（基准宽） · '+seats[0].count+' 爪 · '+((a.ringSet.rows??1)>1?a.ringSet.rows+' 排密镶 · 每排':'')+'每侧 '+a.ringSet.pairs+' 颗'+(a.ringSet.stoneEdits?'（含留空位） · 实配 '+(seats.length-1)+' 颗':'')+' · 预留弧长 '+a.ringSet.gap+' mm'+(a.ringSet.drill?' · 戒臂通孔 '+a.ringSet.drill.percent+'% · '+(a.ringSet.drill.main?'主石同开':'主石不开'):'')+(issue?' · '+issue:'')
}
export function ringTable(parts:Part[]){
 const rows=parts.flatMap((a,i)=>!a.ringSet||!a.band?[]:layoutRing(a).seats.map(s=>[
  String(i+1),s.i===0?'主石':s.row?stoneId(s):(s.i<0?'左':'右')+Math.abs(s.i),cutName(s),s.color,(s.r*2).toFixed(3),s.count+' 爪',
  (s.angle*180/Math.PI).toFixed(2),s.center.toFixed(3),s.shift.toFixed(3),a.ringSet?.drill&&(s.i||a.ringSet.drill.main)?(2*s.r*a.ringSet.drill.percent/100).toFixed(3):'未开孔']))
 return rows
}
export function ringZoom(a:Design){
 if(!a.ringSet||!a.band)return 1
 const top=layoutRing(a).seats[0]
 const height=top.center+top.r*Math.max(.83,(top.custom?.crown??35)/100+.12)
 return Math.min(1,.48/(bandScale(a.band)*height))
}
