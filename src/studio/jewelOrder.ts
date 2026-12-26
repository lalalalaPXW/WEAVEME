import type {Project} from '../contracts'
import type {Part} from '../modules/garments'
import {stoneCenter,type Piece} from './goldsmith'

// Selecting one item is an export-only projection. The whole outfit's quote,
// quantities and suppliers must not be reused for an isolated item.
export function orderScope(p:Project,id=''){
 const parts=p.parts.filter(a=>a.kind==='brooch'&&(id?a.id===id:a.visible))
 const single=!!id
 return {parts,single,pricing:single?{...p,costs:undefined,parts:parts.map(a=>({...a,visible:true}))}:p}
}
export function emptyDesign(a:Part){
 return a.kind==='brooch'&&a.label==='自制首饰'&&!a.photo&&!a.pieces?.length
}
export function gemCaption(b:Piece){
 const m=b.mount
 if(!m)return ''
 const form=m.custom
 return [(form?'自定':m.cut)+'切型',m.claws?m.claws+' 爪':'包边','托色 '+m.metal,
  '转角 '+m.spin+'°','相对半径 '+b.depth,
  ...(form?['腰线 '+form.radii.join('/')+'%','台面 '+form.table+'%','冠高 '+form.crown+'%','亭深 '+form.pavilion+'%']:[])].join(' · ')
}
export function crownCaption(a:Part){
 const c=a.catalogModel?.recut
 if(!c||a.catalogModel?.forms?.[3]?.hidden)return ''
 const cut=c.custom?'自定八向半径 '+c.custom.radii.join('/')+'% · 台面 '+c.custom.table+'% · 冠高 '+c.custom.crown+'% · 亭深 '+c.custom.pavilion+'%':c.cut
 return '原主石重切 · '+cut+' · 比例 '+c.size+'% · 转角 '+c.spin+'° · 镶口待核对'
}
export function mountRows(parts:Part[]){
 return parts.flatMap((a,i)=>(a.pieces??[]).flatMap((b,k)=>{
  const m=b.mount
  if(!m)return []
  const [x,y]=stoneCenter(b),c=m.custom
  const index=a.gemRows?.findIndex(r=>r.members.includes(b.id))??-1
  const row=a.gemRows?.[index]
  return [[String(i+1),String(k+1),c?'自定':m.cut,b.color,m.metal,m.claws?m.claws+' 爪':'包边',x.toFixed(2),y.toFixed(2),
   String(b.depth),String(b.lift??0),m.spin+'°',c?c.radii.join('/'):'—',c?c.table+'%':'默认',c?c.crown+'%':'默认',c?c.pavilion+'%':'默认',
   row?String(index+1):'—',row?String(row.members.indexOf(b.id)+1):'—',row?.rail?String(a.pieces!.findIndex(p=>p.id===row.rail)+1):'—']]
 }))
}
export const mountHeaders=['首饰序号','部件序号','切型','石色','托色','镶法','中心 X','中心 Y','相对半径','相对高度','转角','八向半径 %','台面','冠高','亭深','排石组','组内序号','底托部件序号']
export const mountUnits='镶石位置按未塑形白板记录，中心为原点，向右和向下为正。轮廓从右侧逆时针排列。坐标及半径均为相对值，非毫米。'
export function csvText(rows:(string|number)[][]){
 return '\uFEFF'+rows.map(row=>row.map(v=>{
  const s=String(v)
  const safe=/^\s*[=+@-]/.test(s)&&!/^-[0-9]+(?:\.[0-9]+)?°?$/.test(s)?"'"+s:s
  return '"'+safe.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
}
