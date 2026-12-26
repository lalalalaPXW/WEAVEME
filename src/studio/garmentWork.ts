import type {Batch,Project} from '../contracts'
import {buildGarment,garmentRequest,type GarmentPlan} from './garmentAgent'
import {layerRequest,shapeLayers} from './layerCommands'
import {detailRequest,fringeRequest,refitRequest,refitCurrent} from './refitPlan'
import {canWrap,coatEdges,withWrap} from './wrapDraft'

type Ops=Batch['operations']
const sew=/缝合|合缝|缝上|缝起来|缝好|连缝|围合|拆开|拆掉|拆除|拆缝|留开|打开侧缝/
const subject=/肩袖|肩线|袖缝|侧缝|肩缝|边线|袖口|领口|下摆|前后片|第\s*\d+.{0,12}边/
const question=/怎么|如何|为什么|能否|是否|可以吗|[?？]|建议|教程/
export const tailoringExample='设计一件雾灰色粗花呢不对称裹身长大衣，象牙白绒领，袖口垂下鼠尾草绿绞穗；缝合肩袖和侧缝；把左袖口流苏改成香槟金卷穗，加长 25%'
export function seamRequest(q:string){
 return !question.test(q)&&sew.test(q)&&subject.test(q)
}
export function localWork(q:string){
 const first=q.split(/[；;｜。\n，,]/,1)[0]
 return !garmentRequest(q)&&(seamRequest(q)||layerRequest(q)||refitRequest(q)||!!fringeRequest(first)||detailRequest(first))
}

// A comma may introduce a colour, a size or a second task. Split only if
// the next clause identifies a new target. Keep “加长 25%” on its own cuff.
export function workSteps(q:string){
 const result:string[]=[]
 for(const line of q.replace(/(?:并且|并|然后|再)(?=缝合|拆开|缝上|围合|把.{1,12}(?:流苏|绒边|叠片))/g,'，').split(/[；;｜。\n]+/)){
  let part=''
  for(const piece of line.split(/[，,]/)){
   const v=piece.trim().replace(/^(?:然后|接着|最后|再把|再将|并且|并|再)/,'')
   if(!v)continue
   if(part&&(seamRequest(v)||refitRequest(v)||layerRequest(v)&&/改|换|调|加长|缩短|隐藏|显示|移除|沿.+点|平移|[上下左右]移|解除.*跟随/.test(v))){
    result.push(part);part=''
   }
   part+=(part?'，':'')+v
  }
  if(part)result.push(part)
 }
 if(result.length>12)throw Error('一次最多预演 12 步，请精简指令')
 return result
}
export function draftInstructions(q:string){
 const steps=workSteps(q)
 const first=steps.findIndex((s,i)=>i>0&&localWork(s))
 return first<0?{description:q,steps:[]}:{description:steps.slice(0,first).join('，'),steps:steps.slice(first)}
}

function seamEdit(t:Project['template'],q:string){
 if(!canWrap(t))throw Error('这件作品需要在裁片中检查实际缝边，自动试缝仅适用于单片自由轮廓')
 if(/不要|别|不许|不缝|暂不|不改|无需|不用/.test(q))throw Error('未改动缝线。请直接说要缝合或拆开哪些边')
 const open=/拆开|拆掉|拆除|拆缝|留开|打开侧缝/.test(q)
 if(open&&/缝合|合缝|缝上|缝起来|缝好|围合/.test(q))throw Error('缝合和拆开请用分号隔开，分步预演')
 const ring=t.sections![0],preset=coatEdges(ring)
 const selected=new Set(t.wrapEdges?.map(e=>e[1])??[])
 const range=q.match(/第\s*(\d+)\s*(?:条?边)?(?:\s*(?:至|到|-|~)\s*第?\s*(\d+))?\s*条?边/)
 let ids:number[]=[]
 if(range){
  const a=+range[1],b=Number(range[2]??a)
  if(a<1||a>b||b>ring.length||/第\s*\d/.test(q.replace(range[0],'')))throw Error('请指定一段连续边，编号从 1 到 '+ring.length)
  ids=Array.from({length:b-a+1},(_,i)=>i+a-1)
 }else{
  if(!preset.length)throw Error('未识别肩袖，请按多边试缝的编号指定，例如「缝合第 5 到第 8 条边」')
  if(/袖口|领口|下摆/.test(q)){
   if(open&&!/肩袖|肩线|袖缝|肩缝|侧缝/.test(q)){
    ids=ring.map((_,i)=>i).filter(i=>{
     const id=preset[0]===4?i:26-i
     return id<4?q.includes('领口'):id===8||id===22?q.includes('袖口'):id>=13&&id<=17&&q.includes('下摆')
    })
   }
   else throw Error('自动围合会保留领口、袖口和下摆，请单独说明要缝的边')
  }
  const shoulders=/肩袖|肩线|肩缝|袖缝/.test(q),sides=/侧缝/.test(q)
  const all=/前后片/.test(q)&&!shoulders&&!sides
  if(!ids.length)ids=preset.filter((_,i)=>all||([6,7,8,9].includes(i)?sides:shoulders))
  const left=/左(?!右)/.test(q),right=/右/.test(q)&&!q.includes('左右')
  if(left!==right)ids=ids.filter(i=>((ring[i][0]+ring[(i+1)%ring.length][0])<1)===left)
 }
 if(!ids.length)throw Error('请指定肩袖、侧缝或按边号试缝')
 for(const i of ids)if(open)selected.delete(i);else selected.add(i)
 const template=withWrap(t,[...selected])
 const free=preset.length&&[...selected].every(i=>preset.includes(i))
 return {template,summary:(open?'拆开':'缝合')+'第 '+ids.map(i=>i+1).sort((a,b)=>a-b).join('、')+' 边，当前共 '+selected.size+' 条缝边'+(free?'，领口、袖口和下摆留开':'')}
}

export function applyWork(p:Project,prior:Ops,steps:string[],previous:string[]=[]){
 let ops=prior.slice(),source=p,ids=previous,view='正面'
 const changes:string[]=[]
 for(const op of prior){
  if(op.type==='template')source={...source,template:op.template}
  if(op.type==='drapes')source={...source,drapes:op.layers}
  if(op.type==='edit'&&op.target==='zone0')source={...source,parts:source.parts.map(a=>a.id==='zone0'?{...a,...op.patch}:a)}
 }
 for(const [i,q] of steps.entries()){
  try{
   if(question.test(q)||/不要|别改|不改|不许/.test(q))throw Error('请仅填写要执行的改动')
   if(fringeRequest(q)||detailRequest(q)||refitRequest(q)&&!layerRequest(q)&&!seamRequest(q)){
    const work=refitCurrent(source,q)
    for(const op of work.ops){
     if(op.type==='template')source={...source,template:op.template}
     if(op.type==='drapes')source={...source,drapes:op.layers}
     if(op.type==='edit'&&op.target==='zone0')source={...source,parts:source.parts.map(a=>a.id==='zone0'?{...a,...op.patch}:a)}
    }
    ops=[...ops.filter(o=>o.type!=='template'&&o.type!=='drapes'),...work.ops]
    if(fringeRequest(q)||detailRequest(q))ids=work.added
    changes.push('同款改稿 · '+q,...work.notes)
   }else if(seamRequest(q)){
    const result=seamEdit(source.template,q)
    source={...source,template:result.template}
    ops=ops.filter(o=>o.type!=='template')
    ops.unshift({type:'template',template:result.template})
    changes.push(result.summary)
   }else{
    if(!layerRequest(q)&&(!ids.length||!/密度|方向|长度|穗长|带宽|加长|缩短|改成|换成|旋转|辅色|显示|隐藏/.test(q)))throw Error('没有识别到具体部位，请指定层号、饰边或缝边')
    const result=shapeLayers(source,q,ids)
    ids=result.ids;view=result.side==='front'?'正面':'背面'
    source={...source,drapes:result.layers}
    ops=ops.filter(o=>o.type!=='drapes')
    ops.push({type:'drapes',layers:result.layers})
    changes.push('本机局部改稿 · '+ids.length+' 层',result.summary)
   }
  }catch(e){throw Error('第 '+(i+1)+' 步未完成。'+(e as Error).message)}
 }
 return {ops,ids,view,changes}
}
export function construct(p:Project,plan:GarmentPlan,steps:string[]){
 return applyWork(p,buildGarment(p,plan),steps)
}
