import type {Batch,Project} from '../contracts'
import {DesignEngine} from '../modules/design-engine'
import {uid} from '../modules/garments'
import {applyWork,localWork,workSteps} from './garmentWork'
import {railEditRequest,workshopCommands} from './workshopCommands'
import {linkReport} from './railConnections'
import {crossContacts} from './chainContact'

const pathStep=(q:string)=>railEditRequest(q)||/^(?:路径\s*\d+|(?:检查并)?补齐(?:链节)?连接)/.test(q)
export function combinedSteps(q:string){
 if(/怎么|为什么|是否|可以吗|如何|能否|[?？]/.test(q))return
 const steps=q.split(/[；;｜。\n]+|[，,](?=(?:路径\s*\d+|检查并补齐))/).map(s=>s.trim()).filter(Boolean)
 if(steps.some(pathStep)&&steps.some(s=>!pathStep(s)&&localWork(s)))return steps
}

// Every step sees the previous candidate, but the engine's revision stays
// unchanged. A failed attachment or an ambiguous selection aborts the batch.
export function editLook(p:Project,prior:Batch['operations'],steps:string[],target?:string,focus:string[]=[]){
 if(!steps.length||steps.length>12)throw Error('一次套装改稿请用 1 至 12 步。')
 const engine=new DesignEngine(p)
 let ops=prior.slice(),ids=focus
 const preview=()=>ops.length?engine.preview({id:uid(),projectId:p.id,baseRevision:p.revision,operations:ops}):p
 let after=preview()
 const pieces=after.parts.filter(part=>part.rails?.length)
 const part=pieces.find(piece=>piece.id===target)??(pieces.length===1?pieces[0]:undefined)
 if(!part)throw Error(pieces.length?'请先选中要改的自由结构首饰。':'请先加入自由结构首饰。')
 const changes:string[]=[],garmentSteps:string[]=[]
 for(const [i,q] of steps.entries()){
  try{
   if(/怎么|如何|为什么|是否|能否|[?？吗]|不要|别改|不许/.test(q))throw Error('请只填写要执行的改动')
   if(pathStep(q)){
    const edits=workshopCommands(q,after,part.id)
    if(!edits.length||edits.some(op=>op.type!=='edit'||op.target!==part.id))throw Error('首饰步骤只允许修改当前配饰')
    ops=ops.concat(edits)
    changes.push(part.label+' · '+q)
   }else{
    const tasks=workSteps(q)
    if(!tasks.length||!localWork(q))throw Error('未识别改稿部位，请按层、穗位、缝边或路径号指定')
    const work=applyWork(p,ops,tasks,ids)
    ops=work.ops;ids=work.ids
    changes.push(...work.changes)
    garmentSteps.push(...tasks)
   }
   after=preview()
  }catch(e){throw Error('套装第 '+(i+1)+' 步未完成。'+(e as Error).message)}
 }
 const companion=after.parts.find(item=>item.id===part.id)!
 const rows=companion.rails!
 const report=linkReport(rows,companion.label!)
 changes.push('核对 '+rows.length+' 条路径、'+report.rods+' 根连接杆、'+rows.filter(r=>r.bendLimit).length+' 条活动垂链。')
 if(report.missing.length)changes.push('缺少连接杆，检查路径 '+report.missing.map(i=>i+1).join('、')+'。')
 if(report.short.length)changes.push('请复核过短路径 '+report.short.map(i=>i+1).join('、')+'。')
 for(const c of crossContacts(rows,companion.label))changes.push('检查路径 '+(c.first+1)+' 与 '+(c.second+1)+' 的跨链干涉。')
 return {ops,ids,changes,companion,after,garmentSteps}
}
