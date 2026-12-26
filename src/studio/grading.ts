import {evaluateIndustrialGradeTable} from '../../vendor/exo/industrialGradeRules.js'
import {paperSide,type Project} from '../contracts'
import {draftTemplate,type XY} from './drafting'
import {paperDxf,paperReport} from './patternReport'
import {withBack} from './paperTopology'
import {apparelDxf} from '../../vendor/fashioncraft/apparelDxf'
import {validateEdges,cuttingPlan,cuttingDxf} from './cuttingPlan'
import {csvText} from './jewelOrder'
import {strToU8} from 'fflate'

type T=Project['template']
export type Grade=NonNullable<T['grading']>
export const gradeSizes=['S','M','L'] as const
export const defaultGrade:Grade={width:20,height:15,points:[]}
export const gradeColors=['#b85b1d','#263345','#008277']
export function seamRisk(t:T){
 const pairs=paperReport(t).seamRows.slice(1)
 return pairs.map(row=>({row,gap:Math.abs(+row[7])})).sort((a,b)=>b.gap-a.gap)
}
export function gradeSeries(t:T,rule=t.grading){
 const mm=t.referenceMm
 if(!mm||!rule||!t.sections||t.assembly)throw Error('请先在自由剪裁设置平面裁片和画板毫米基准。')
 validateEdges(t)
 const all=[...t.sections,...t.backPanels?.sections??[]].flat()
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1])
 const left=Math.min(...xs),top=Math.min(...ys)
 const width=Math.max(...xs)-left,height=Math.max(...ys)-top
 if(!width||!height||width*mm.width<=rule.width||height*mm.height<=rule.height)throw Error('档差不能超过原稿跨度')
 const pins=new Map(rule.points.map(p=>[p.at.join(),p]))
 if(pins.size!==rule.points.length||rule.points.some(p=>!all.some(a=>a.join()===p.at.join())))throw Error('局部放码点已变化，请清除旧点后重设')
 // Cache by exact coordinates so shared endpoints receive identical offsets,
 // including matched edges on the independently edited back.
 const moves=new Map(all.map(([x,y])=>{
  const key=[x,y].join(),p=pins.get(key)
  const dx=p?.dx??((x-left)/width-.5)*rule.width,dy=p?.dy??(y-top)/height*rule.height
  const offsets=evaluateIndustrialGradeTable({sizes:[...gradeSizes],baseSize:'M',mode:'base-up-down-incremental',down:[{dx:-dx,dy:-dy}],up:[{dx,dy}]})
  return [key,offsets]
 }))
 return gradeSizes.map(size=>{
  function face(side:T){
   return draftTemplate(side,side.sections!.map(r=>r.map(([x,y]):XY=>{
    const shift=moves.get([x,y].join())![size]
    return [x+shift.dx/mm!.width,y+shift.dy/mm!.height]
   })))
  }
  const front=face(t)
  const pattern=t.backPanels?withBack(front,face(paperSide(t,true))):front
  if(pattern.marker?.edges)pattern.marker.edges=pattern.marker.edges.map(e=>{
   const r=paperSide(pattern,e.rear).sections![e.panel]
   return {...e,a:r[e.node],b:r[(e.node+1)%r.length]}
  })
  delete pattern.grading
  const bounds=[...pattern.sections!,...pattern.backPanels?.sections??[]].flat()
  const length=(i:number,unit:number)=>{
   const values=bounds.map(p=>p[i])
   return (Math.max(...values)-Math.min(...values))*unit
  }
  return {size,pattern,width:length(0,mm.width),height:length(1,mm.height),seams:seamRisk(pattern)}
 })
}

export function gradeFiles(t:T){
 const files:Record<string,Uint8Array>={}
 const dims=[['示意码','裁片整体跨度 mm','纵向跨度 mm','最大缝长差 mm','排料复核']]
 const seams=[['示意码',...paperReport(t).seamRows[0]]]
 for(const {size,pattern,width,height,seams:matches} of gradeSeries(t)){
  files[size+'-净样-mm.dxf']=strToU8(paperDxf(pattern))
  let info='未设布幅'
  if(pattern.marker)try{
   const plan=cuttingPlan(pattern)
   files[size+'-分块-AAMA子集-mm.dxf']=strToU8(apparelDxf(plan,size))
   files[size+'-排料-mm.dxf']=strToU8(cuttingDxf(plan))
   files[size+'-排料.csv']=strToU8(csvText(plan.rows))
   info=plan.groups.map(g=>g.fabric+' '+Math.ceil(g.length)+' mm').join(' / ')
  }catch(e){info='未排料 · '+(e as Error).message}
  dims.push([size,width.toFixed(3),height.toFixed(3),String(matches[0]?.gap??0),info])
  seams.push(...matches.map(m=>[size,...m.row]))
 }
 files['对码.csv']=strToU8(csvText(dims))
 files['各码缝长.csv']=strToU8(csvText(seams))
 files['放码规则.json']=strToU8(JSON.stringify({说明:'M 代表当前稿。示意分码，按画板坐标，向右向下为正，未核准人体尺寸与生产公差。',画板:t.referenceMm,每档毫米:t.grading},null,2))
 return files
}
