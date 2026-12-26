import {backSeams,paperSide,type Project} from '../contracts'
import {panelLayout,wrapEdges} from '../modules/surface'
import type {Edge} from './drafting'

type Template=Project['template']
export function panelMaterials(t:Template){
 return [t,...(t.backPanels?[t.backPanels]:[])].flatMap((s,side)=>s.panelFabric?.flatMap((fabric,i)=>fabric?[{
  fabric,key:(side?'backPanel':'panel')+i,name:(side?'背面 ':t.backPanels?'正面 ':'')+'第 '+(i+1)+' 片'
 }]:[])??[])
}
export function paperReport(t:Template){
 const front=panelLayout(t),back=t.backPanels&&panelLayout(paperSide(t,true)),mm=t.referenceMm
 const rings=front.rings.concat(back?.rings??[]),offset=front.rings.length
 const shift=([i,j]:Edge):Edge=>[i+offset,j]
 const scale=mm?[mm.width,mm.height]:[1,1]
 const unit=mm?'mm':'画板相对值'
 const format=(n:number)=>n.toFixed(mm?3:6)
 const name=(i:number)=>back?(i>=offset?'背片 '+(i-offset+1):'前片 '+(i+1)):t.assembly?.frames[i].name??'裁片 '+(i+1)
 const segment=([i,j]:Edge)=>{
  const r=rings[i],a=r[j],b=r[(j+1)%r.length]
  return Math.hypot((a[0]-b[0])*scale[0],(a[1]-b[1])*scale[1])
 }
 const alignment=[['缝段','对位','前片','前点','前 X / '+unit,'前 Y / '+unit,'背片','背点','背 X / '+unit,'背 Y / '+unit]]
 const matched=([i,j]:Edge,end:boolean)=>{
  const ring=rings[i],k=(j+Number(end))%ring.length,[x,y]=ring[k]
  return [name(i),String(k+1),format(x*scale[0]),format((1-y)*scale[1])]
 }
 const seamRows=[['类型','片 A','边 A','长度 A / '+unit,'片 B','边 B','长度 B / '+unit,'差值 A-B / '+unit]]
 function pair(a:Edge,b:Edge,kind:string){
  const x=segment(a),y=segment(b)
  seamRows.push([kind,name(a[0]),String(a[1]+1),format(x),name(b[0]),String(b[1]+1),format(y),format(x-y)])
 }
 front.joins.forEach(([a,b])=>pair(a,b,a[0]===b[0]?'片内缝合':'片间缝合'))
 if(back){
  back.joins.forEach(([a,b])=>pair(shift(a),shift(b),a[0]===b[0]?'片内缝合':'片间缝合'))
  for(const link of backSeams(t)??[]){
   pair(link.front,shift(link.back),link.eased?'正背差量 · '+(link.reverse?'反向':'同向'):'正背连接')
   if(link.eased)for(const end of [false,true])alignment.push([String(seamRows.length-1),end?'终点':'起点',
    ...matched(link.front,end),...matched(shift(link.back),end!==link.reverse)])
  }
 }else for(const edge of wrapEdges(t))pair(edge,edge,'同形背片')
 const points=[['裁片','点号 / 出边号','X / '+unit,'Y 向上 / '+unit,'边长 / '+unit]]
 const parts=rings.map((r,i)=>{
  let perimeter=0
  for(const [j,[x,y]] of r.entries()){
   const len=segment([i,j]);perimeter+=len
   points.push([name(i),String(j+1),format(x*scale[0]),format((1-y)*scale[1]),format(len)])
  }
  return {name:name(i),perimeter:format(perimeter)+' '+unit}
 })
 return {points,seamRows,parts,alignment}
}

// Millimetre drawing, closed polylines only. No seam allowances, grading,
// grain-line assumptions or inferred dimensions. Layer n matches CSV part n.
export function paperDxf(t:Template){
 const mm=t.referenceMm
 if(!mm)throw Error('请先确认排料图尺寸')
 const front=panelLayout(t).rings,rings=front.concat(t.backPanels?.sections??[])
 const lines:(number|string)[]=[999,'WEAVEME DESIGN DRAFT - MILLIMETERS - NO SEAM ALLOWANCE',0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 for(const [i,r] of rings.entries()){
  lines.push(0,'LWPOLYLINE',5,(256+i).toString(16).toUpperCase(),100,'AcDbEntity',8,t.backPanels?(i<front.length?'FRONT_'+(i+1):'BACK_'+(i-front.length+1)):'PANEL_'+(i+1),100,'AcDbPolyline',90,r.length,70,1)
  for(const [x,y] of r)lines.push(10,(x*mm.width+(i>=front.length?mm.width+20:0)).toFixed(4),20,((1-y)*mm.height).toFixed(4))
 }
 lines.push(0,'ENDSEC',0,'EOF')
 return lines.join('\r\n')+'\r\n'
}
