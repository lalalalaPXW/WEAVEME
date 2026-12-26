import type {Batch,Project} from '../contracts'
import {offsetChain,spaceChains,chainGroup} from './chainContact'
import {spacingRequest} from './dropRequest'
import {fitWire} from './linkMotion'
import {attachFreeEnd,restoreLinks,reverseRail} from './railConnections'
import {newRail,issue,braidDefaults,woven,type Rail} from './rails'
import {defaultGrade,gradeSeries} from './grading'
import {markerWords,markerChanges,measureChange,cuttingPlan} from './cuttingPlan'
import {addStation} from './loft'
import {shapeWords,shapeCommand,shapeChanges} from './shapeCommands'
import {resizeByCommand,sizeChanges,sizeWords} from './sizeCommands'
import {layoutRing,ringDescription} from '../contracts/ringSeats'
import {ringCommand,ringWords,stoneName} from './ringCommands'
import {rowCommand} from './rowCommands'
import {compose} from './assistantRules'
import {chainOf} from './LinkPath'
import {shades,type Coating} from './PhotoFinish'
import type {Swatch} from './PanelWeave'
import {panelLayout} from '../modules/surface'

type Ops=Batch['operations']
type Part=Project['parts'][number]

function swatchName(a?:Swatch|null){
 if(!a)return '整衣面料'
 return [a.kind,'经向 '+a.angle+'°',a.color??'原色',a.surcharge?'加价 ¥'+a.surcharge:'加价待报价'].join(' · ')
}
export function panelChanges(before:Project,after:Project){
 const g=after.template.grading
 const change=g&&JSON.stringify(g)!==JSON.stringify(before.template.grading)?['示意放码 · 横向 '+g.width+' mm · 纵向 '+g.height+' mm',...gradeSeries(after.template).map(v=>v.size+' · 跨度 '+v.width.toFixed(1)+' × '+v.height.toFixed(1)+' mm · 最大缝长差 '+(v.seams[0]?.gap??0)+' mm')]:[]
 return sizeChanges(before.template,after.template).concat(change,markerChanges(before.template,after.template),(after.template.panelFabric??[]).flatMap((a,i)=>{
  const prev=swatchName(before.template.panelFabric?.[i]),next=swatchName(a)
  return prev===next?[]:['第 '+(i+1)+' 片　'+prev+' → '+next]
 }))
}
// An explicit numbered edit in the default conversation should preview
// immediately. Questions about the same path still go to local guidance.
export function railEditRequest(text:string){
 if(spacingRequest(text))return true
 const q=text.replace(/\s/g,'')
 return !/[?？吗]|如何|怎么|为什么|多少|能否|可否|是否|什么|哪些|解释|请问/.test(q)&&
  /^路径\d+(?:原位倒转|倒转起点|换端挂接|同桥均排|错开(?:冲突)?挂点|挂接|挂到路径|末端挂到路径|节间弯角|逐节摆动|关闭逐节摆动|固定连接|停止摆动|摆动上限|摆动\d|旋转-?\d|连接杆半径|松开末端|收细链节|收细至无干涉|节数\d|珠数\d|(?:改成|改为|设为|换成)|加(?:垂链|素环|曲线|开口弧|扁带|串珠|放样截面))/.test(q)
}
export function metalChanges(a:Part,b:Part){
 const prev=chainOf(a),next=chainOf(b),changes:string[]=[]
 if(prev&&next){
  if(prev.count!==next.count)changes.push('链节数 '+prev.count+' → '+next.count)
  if(prev.style!==next.style)changes.push('链型 '+prev.style+' → '+next.style)
  if(prev.charm!==next.charm){
   const show=(charm:number|null)=>charm===null?'无':Math.round(100*charm)+'%'
   changes.push('挂坠 '+show(prev.charm)+' → '+show(next.charm))
  }
 }
 b.gemRows?.forEach((row,i)=>{
  const count=a.gemRows?.[i]?.members.length??0
  if(row.members.length!==count)changes.push('第 '+(i+1)+' 排 '+count+' → '+row.members.length+' 颗 · 按间距适当缩小'+(row.rail?' · 带金属底托':''))
 })
 b.rails?.forEach((r,i)=>{
  const old=a.rails?.[i]
  if(old&&old.reverseFrame!==r.reverseFrame)changes.push('路径 '+(i+1)+' · 倒转绘制方向')
  if(old&&old.pinEnd!==r.pinEnd&&r.parent>=0&&r.endAt===undefined)changes.push('路径 '+(i+1)+' · 挂在'+(r.pinEnd?'终点':'起点'))
  if(old&&old.at!==r.at)changes.push('路径 '+(i+1)+' · 挂接 '+Number((r.at*100).toFixed(2))+'%')
  if(old?.bendLimit!==r.bendLimit)changes.push('路径 '+(i+1)+(r.bendLimit?' · 逐节摆动 ±'+r.bendLimit+'°':' · 关闭逐节摆动'))
  if(old?.swingLimit!==r.swingLimit)changes.push('路径 '+(i+1)+(r.swingLimit?' · 摆动 ±'+r.swingLimit+'°':' · 固定连接'))
  r.loft?.forEach((s,j)=>{
   const prev=old?.loft?.[j]
   if(JSON.stringify(prev)!==JSON.stringify(s))changes.push('路径 '+(i+1)+' · '+(prev?'调整':'新增')+'放样截面 '+(j+1)+' · 位置 '+s.at+'% · 大小 '+Math.round(s.gain*100)+'% · 纵向 '+Math.round(s.aspect*100)+'% · 转角 '+s.turn+'°')
  })
  if(old)r.nodes.forEach((pt,j)=>{
   const delta=pt.map((x,d)=>old.nodes[j]?.[d]===x?'':'XYZ'[d]+' '+x).filter(Boolean)
   if(r.nurbs?.[j]!==old.nurbs?.[j])delta.push(r.nurbs?'NURBS 权重 '+r.nurbs[j]:'关闭 NURBS')
   const smooth=r.smoothness?.[j]??1
   if(smooth!==(old.smoothness?.[j]??1))delta.push('圆滑度 '+Number((100*smooth).toFixed(3))+'%')
   if(delta.length)changes.push('路径 '+(i+1)+' · 节点 '+(j+1)+' · '+delta.join(' · '))
  })
  if(JSON.stringify(r)!==JSON.stringify(a.rails?.[i]))changes.push('路径 '+(i+1)+' · '+r.mode+(r.mode==='链条'||r.mode==='串珠'?' × '+r.count:'')+' · '+r.angle+'°'+(woven(r)?' · '+r.braid!.strands+' 股'+r.braid!.style+' · '+r.braid!.cycles+' 周期'+(r.braid!.reverse?' · 反向':''):woven(a.rails?.[i]??r)?' · 单股':'')+(r.mode==='圆线'||r.mode==='扁带'?' · 扭转 '+(r.turns??0)+' 圈':'')+(['profile','endProfile','motif'] as const).map((k,n)=>(r[k]??[]).map((v,j)=>v!==(a.rails?.[i]?.[k]?.[j]??1)?' · '+['截面','末截面','链节'][n]+(j+1)+' 点 '+Math.round(v*100)+'%':'').join('')).join('')+(r.repeatColors?.length?' · 循环色 '+r.repeatColors.join(' '):'')+(r.parent>=0?' · 接路径 '+(r.parent+1)+' 的 '+Math.round(100*r.at)+'%':''))
 })
 changes.push(...shapeChanges(a,b))
 if(a.widthMm&&!b.widthMm)changes.push('清空旧实测外宽')
 if(!b.ringSet&&a.band?.diameter!==b.band?.diameter&&b.band)changes.push('戒圈内径 '+b.band.diameter+' mm')
 if(b.ringSet&&b.band&&(ringDescription(a)!==ringDescription(b)||a.band?.diameter!==b.band.diameter))
  changes.push('戒圈内径 '+b.band.diameter+' mm · '+ringDescription(b))
 if(b.band&&a.band?.width!==b.band.width)changes.push('戒圈带宽 '+b.band.width+' mm')
 if(b.ringSet){
  const m=b.ringSet,prev=a.ringSet
  if(b.jewel&&a.jewel?.accent!==b.jewel.accent)changes.push('主石色样 '+stoneName(b.jewel.accent))
  for(const id of new Set([...Object.keys(m.stoneEdits??{}),...Object.keys(prev?.stoneEdits??{}),...Object.keys(m.stoneColors??{})])){
   const e=m.stoneEdits?.[id]
   if(JSON.stringify(e)!==JSON.stringify(prev?.stoneEdits?.[id]))changes.push('镶位 '+id+' · '+(!e?'重置':e.omit?'留空':'大小 '+(e.scale??100)+'% · 沿圈 '+(e.along??0)+' mm · 跨排 '+(e.across??0)+' mm'))
   if(m.stoneColors?.[id]&&m.stoneColors[id]!==prev?.stoneColors?.[id])changes.push('镶位 '+id+' · '+stoneName(m.stoneColors[id]))
  }
  if(prev?.accent!==m.accent)changes.push('配石色样 '+stoneName(m.accent))
  if(prev?.side!==m.side||prev.fade!==m.fade)changes.push('首颗配石 '+m.side+' mm · 渐小 '+Math.round(100*m.fade)+'%')
 }
 const old=a.photoFinish?.base??'原照',current=b.photoFinish?.base??'原照'
 if(current!==old)changes.push('整件底材 '+old+' → '+current)
 return changes
}

export function workshopCommands(input:string,p:Project,target:string,linked?:(color:string)=>Ops){
 const request=spacingRequest(input)
 if(request){
  const rows=p.parts.find(t=>t.id===target)?.rails??[]
  const candidates=rows.flatMap((r,i)=>{
   if(request.side&&r.side!==request.side)return []
   const group=chainGroup(rows,i)
   return group.length>1&&group[0]===i&&(request.count===undefined||request.count===group.length)?[i]:[]
  })
  if(!candidates.length)throw Error('未找到匹配的同侧垂链，请核对侧别、数量和连接桥。')
  if(candidates.length>1)throw Error('有多组符合条件，请指定左右侧，或指定一条垂链，例如「路径'+(candidates[0]+1)+'同桥均排'+request.from+'%至'+request.to+'%」。')
  input='路径'+(candidates[0]+1)+'同桥均排'+request.from+'%至'+request.to+'%'
 }
 if(!/档差/.test(input)&&!markerWords.test(input)&&!shapeWords.test(input)&&!sizeWords.test(input)&&!ringWords.test(input)&&!/补齐连接|路径\s*\d+|第\d+片|排\d+颗|第\d+排|链节|节数|链型|挂坠|底材/.test(input))return compose(input,p.parts,target,linked)
 const edits=new Map<string,Partial<Part>>(),ordinary:string[]=[],sizes:string[]=[]
 let part=p.parts.find(t=>t.id===target)
 let panels=p.template.panelFabric?.slice()
 let marker=p.template.marker,grading=p.template.grading
 let changed=false,explicit=false
 for(const raw of input.trim().replace(/。$/,'').replace(/检查并补齐/g,'补齐').split(/[,，、；;]|然后|并且|并/)){
  const clause=raw.trim()
  const step=clause.match(/^(横向|纵向)档差\s*(?:改成|设为|改为)?\s*(\d+(?:\.\d+)?)\s*(mm|毫米|厘米|cm)$/i)
  if(step){
   const n=+step[2]*(/厘米|cm/i.test(step[3])?10:1)
   if(n>150)throw Error('档差需在 0 至 150 mm 之间')
   grading={...grading??defaultGrade,[step[1]==='横向'?'width':'height']:n}
   continue
  }
  if(/^(布幅|缝份|片间距)/.test(clause)){
   marker=measureChange(clause,marker)
   continue
  }
  if(!clause.startsWith('@')&&sizeWords.test(clause)){sizes.push(clause);continue}
  const panel=clause.match(/^@?第([1-9]\d?)片\s*(?:改成|改为|换成|用)\s*(纯棉平纹|棉涤混纺|亚麻混纺|运动网眼|缎面|羊毛呢|绗缝尼龙|牛仔斜纹)(?:\s*经向\s*(-?\d{1,2})(?:°|度))?(?:\s*(#[a-f0-9]{6}))?$/i)
  if(panel){
   const i=+panel[1]-1
   panels??=panelLayout(p.template).rings.map(()=>null)
   if(i>=panels.length)throw Error('找不到第 '+(i+1)+' 片，请先检查纸样。')
   const prev=panels[i]
   panels[i]={kind:panel[2] as Swatch['kind'],angle:panel[3]?+panel[3]:prev?.angle??0,color:panel[4]??prev?.color,surcharge:prev?.kind===panel[2]?prev.surcharge:undefined}
   changed=true
   continue
  }
  if(!clause)continue
  let body=clause
  if(clause.startsWith('@')){
   const matches=p.parts.filter(t=>clause.startsWith('@'+t.id)||t.label&&clause.startsWith('@'+t.label))
   if(matches.length!==1)throw Error('请核对 @对象名称。重名时可从对象列表选定一层。')
   part=matches[0];explicit=true
   body=clause.slice(1+(clause.startsWith('@'+part.id)?part.id:part.label!).length).trim()
  }
  if(!part)throw Error('请先选定对象。')
  const patch=edits.get(part.id)??{}
  if(/^(?:检查并)?补齐(?:链节)?连接杆?$/.test(body)){
   const rails=patch.rails??part.rails
   if(!rails||part.locked)throw Error('请选择未锁定的自由结构首饰')
   edits.set(part.id,{...patch,rails:restoreLinks(rails)})
   continue
  }
  const rail=body.replace(/\s/g,'').match(/^路径(\d+)(?:改成|设为|改为|换成)?(.+)$/)
  if(rail){
   const rails=(patch.rails??part.rails)?.slice(),i=+rail[1]-1,v=rail[2]
   if(!rails?.[i]||part.locked)throw Error('请选择自由结构首饰，核对路径编号和锁定状态')
   const r={...rails[i]},count=v.match(/^(节数|珠数)(\d+)$/),turn=v.match(/^旋转(-?\d+)度$/),at=v.match(/^挂接(\d+)%$/)
   const group=v.match(/^同桥均排(\d+)%[至到](\d+)%$/)
   if(v==='原位倒转'||v==='倒转起点'){
    const next=reverseRail(rails,i)
    const fault=issue(next)
    if(fault)throw Error(fault)
    edits.set(part.id,{...patch,rails:next})
    continue
   }
   if(group){
    const spaced=spaceChains(rails,part.label,i,+group[1],+group[2])
    const fault=issue(spaced)
    if(fault)throw Error(fault)
    edits.set(part.id,{...patch,rails:spaced,widthMm:null})
    continue
   }
   const anchor=v.match(/^(末端)?挂到路径(\d+)的(\d+)%$/)
   const bend=v.match(/^(?:逐节摆动|节间弯角)(?:(\d+)(?:度|°))?$/)
   const swing=v.match(/^(?:摆动上限|摆动|活动挂接)(\d+)度$/)
   const joint=v.match(/^连接杆半径(\d+(?:\.\d+)?)$/)
   const twist=v.match(/^扭转(-?\d+)圈$/),section=v.match(/^(截面|末截面|链节轮廓)第(\d+)点(\d+)%$/)
   const solid=r.mode==='扁带'||r.mode==='圆线'
   const rope=v.match(/^([2-6])股绞线$/),cycles=v.match(/^编织周期(\d+)$/)
   const coordinate=v.match(/^(?:第(\d+)(?:个节点|点)|节点(\d+))([xyz]|前后|横向|纵向|圆滑度|权重)(?:改成|设为|改为)?(-?\d+(?:\.\d+)?)(%?)$/i)
   const station=v.match(/^放样(?:截面)?(\d+)(位置|转角|大小|纵向比例)(?:设为|改成|改为)?(-?\d+)(%|度|°)$/)
   if(station||v==='加放样截面'){
    if(!solid)throw Error('请先选用圆线或扁带')
    if(!station){
     if((r.loft?.length??0)>=8)throw Error('每条路径最多 8 个放样截面')
     r.loft=addStation(r)
    }else{
     const j=+station[1]-1,n=+station[3]
     if(!r.loft?.[j])throw Error('请先添加对应放样截面')
     const [key,low,high]=({位置:['at',1,99],大小:['gain',20,250],纵向比例:['aspect',20,200],转角:['turn',-180,180]} as const)[station[2] as '位置'|'大小'|'纵向比例'|'转角']
     if(n<low||n>high||(key==='turn')===(station[4]==='%'))throw Error(station[2]+'范围 '+low+' 至 '+high+(key==='turn'?' 度':'%'))
     r.loft=r.loft.map((s,k)=>k===j?{...s,[key]:key==='gain'||key==='aspect'?n/100:n}:s)
    }
   }else if(coordinate){
    const j=Number(coordinate[1]??coordinate[2])-1,axis=coordinate[3].toUpperCase(),value=Number(coordinate[4])
    if(!r.nodes[j])throw Error('节点编号超出当前路径')
    if(axis==='权重'){
     if(coordinate[5]||value<.1||value>10)throw Error('权重为 0.1 到 10 之间的数值')
     r.nurbs=r.nodes.map((_,k)=>k===j?value:r.nurbs?.[k]??1)
    }else if(axis==='圆滑度'){
     r.nurbs=undefined
     if(!coordinate[5]||value<0||value>100)throw Error('圆滑度需在 0% 至 100% 之间')
     r.smoothness=r.nodes.map((_,k)=>k===j?value/100:r.smoothness?.[k]??1)
    }else{
     const k=['X','横向'].includes(axis)?0:['Y','纵向'].includes(axis)?1:2
     if(coordinate[5]||Math.abs(value)>(k===2?25:50))throw Error('坐标为画板值，X、Y 范围 ±50，Z 范围 ±25')
     r.nodes=r.nodes.map((pt,n)=>n===j?pt.map((x,d)=>d===k?value:x) as typeof pt:pt)
    }
   }
   else if(v==='整条折线'||v==='整条圆滑'){r.nurbs=undefined;r.smoothness=v==='整条折线'?r.nodes.map(()=>0):undefined}
   else if(['链条','串珠','圆线','扁带'].includes(v))r.mode=v as Rail['mode']
   else if(solid&&v==='单股')r.braid=undefined
   else if(solid&&(rope||v==='三股平编'||v==='3股平编'))r.braid={...braidDefaults,...r.braid,style:rope?'绞线':'平编',strands:rope?+rope[1]:3}
   else if(solid&&r.braid&&cycles&&+cycles[1]>0&&+cycles[1]<=18)r.braid={...r.braid,cycles:+cycles[1]}
   else if(solid&&r.braid&&/^(正向|反向)编织$/.test(v))r.braid={...r.braid,reverse:v.startsWith('反')}
   else if(twist&&solid&&Math.abs(+twist[1])<=4)r.turns=+twist[1]
   else if(section&&+section[2]>=1&&+section[2]<=16&&+section[3]>=25&&+section[3]<=165){
    const key=section[1]==='链节轮廓'?'motif':section[1]==='末截面'?'endProfile':'profile'
    if(key==='motif'?r.mode!=='链条':!solid)throw Error('链节轮廓适用于链条，截面适用于圆线和扁带')
    if(r.section&&key!=='motif')throw Error('当前使用自绘多边形，请在自由结构返回径向截面后再调轮廓点')
    const previous=r[key]??(key==='endProfile'?r.profile:undefined)
    r[key]=Array.from({length:16},(_,j)=>j===+section[2]-1?+section[3]/100:previous?.[j]??1)
   }
   else if(/^循环色(?:#[a-f0-9]{6}){1,8}$/i.test(v)&&(!solid||r.braid))r.repeatColors=v.match(/#[a-f0-9]{6}/ig)!
   else if(count&&+count[2]>=2&&+count[2]<=64&&r.mode===(count[1]==='节数'?'链条':'串珠'))r.count=+count[2]
   else if(turn&&Math.abs(+turn[1])<=180)r.angle=+turn[1]
   else if(v==='换端挂接'){
    if(r.closed||r.parent<0||r.endAt!==undefined)throw Error('换端挂接只适用于单端连接的开放路径')
    if(r.pinEnd)delete r.pinEnd
    else r.pinEnd=true
   }
   else if(anchor){
    const parent=+anchor[2]-1,station=+anchor[3]/100
    if(parent<0||parent>=i||station>1)throw Error('请指定在先路径和 0 至 100% 的位置')
    if(anchor[1]){
     Object.assign(r,attachFreeEnd(r,parent,station))
    }else{r.parent=parent;r.at=station}
    if(r.mode==='链条'||rails[parent].mode==='链条')r.joinRadius??=.45
   }
   else if(joint&&+joint[1]>=.1&&+joint[1]<=2&&r.parent>=0)r.joinRadius=+joint[1]
   else if(v==='错开挂点'||v==='错开冲突挂点')r.at=offsetChain(rails,part.label,i)
   else if(v==='收细至无干涉'||v==='收细链节')r.radius=fitWire(rails,part.label,i)
   else if(bend){
    if(v==='节间弯角')throw Error('请指定节间弯角，例如节间弯角16度')
    r.bendLimit=Number(bend[1]??16);r.swingLimit??=32;r.joinRadius??=.45
   }
   else if(v==='关闭逐节摆动')delete r.bendLimit
   else if(swing)r.swingLimit=+swing[1]
   else if(v==='固定连接'||v==='停止摆动'){delete r.swingLimit;delete r.bendLimit}
   else if(v==='松开末端'){delete r.endParent;delete r.endAt}
   else if(at&&r.parent>=0&&+at[1]<=100)r.at=+at[1]/100
   else if(/^加(垂链|素环|曲线|开口弧|扁带|串珠)$/.test(v)&&rails.length<12)rails.push(newRail(v.slice(1),rails,i))
   else throw Error('请检查路径类型和数值。可用「路径1改成链条，路径1节数24」')
   rails[i]=r
   const fault=issue(rails)
   if(fault)throw Error(fault)
   edits.set(part.id,{...patch,rails,widthMm:null})
   continue
  }
  const ring=shapeCommand({...part,...patch},body)??ringCommand({...part,...patch},body)
  if(ring){
   edits.set(part.id,{...patch,...ring})
   continue
  }
  const layout=rowCommand({...part,...patch},body)
  if(layout){
   edits.set(part.id,{...patch,...layout})
   continue
  }
  const chain=patch.chain??chainOf(part)
  const count=body.match(/^(?:链节数?|节数)\s*(?:改为|改成|设为)?\s*(\d+)\s*节?$/)
  const style=body.match(/^链型(?:改为|改成|换成)\s*(双环|圆角长链|椭圆)$/)
  const pendant=body.match(/^挂坠(?:移到|设为|移至)\s*(\d{1,3})[%％]$/)
  const finish=body.match(/^(?:整件)?底材(?:改成|改为|换成)\s*(.+)$/)
  if(count||style||pendant||body==='移除挂坠'){
   if(!chain)throw Error('请先选中可编辑链节的项链、手链或脚链。')
   if(count&&(+count[1]<16||+count[1]>80||+count[1]%2))throw Error('链节数须为 16 至 80 之间的偶数。')
   if(pendant&&+pendant[1]>100)throw Error('挂坠位置须在 0% 至 100% 之间。')
   patch.chain={...chain,count:count?+count[1]:chain.count,style:style?style[1] as typeof chain.style:chain.style,charm:pendant?+pendant[1]/100:body==='移除挂坠'?null:chain.charm}
  }else if(finish){
   if(!part.photo||!Object.hasOwn(shades,finish[1]))throw Error('请选中照片首饰并指定材料库中的底材。')
   patch.photoFinish={base:finish[1] as Coating,marks:part.photoFinish?.marks??[]}
  }else{
   ordinary.push(explicit?'@'+part.id+' '+body:body)
   continue
  }
  edits.set(part.id,patch)
 }
 if(grading===p.template.grading&&marker===p.template.marker&&!changed&&!edits.size&&!sizes.length)return compose(input,p.parts,target,linked)
 const ops:Ops=[]
 if(grading!==p.template.grading||changed||sizes.length||marker!==p.template.marker){
  const template=sizes.length?resizeByCommand(p.template,sizes):{...p.template}
  if(changed)template.panelFabric=panels
  if(marker!==p.template.marker){
   template.marker=marker
   cuttingPlan(template)
  }
  if(grading!==p.template.grading){
   template.grading=grading
   gradeSeries(template)
  }
  ops.push({type:'template',template})
 }
 for(const [id,patch] of edits){
  const candidate={...p.parts.find(a=>a.id===id)!,...patch}
  if(candidate.ringSet&&candidate.band){
   const {issue}=layoutRing(candidate)
   if(issue)throw Error(issue)
  }
  ops.push({type:'edit',target:id,patch})
 }
 if(ordinary.length){
  const rest=compose(ordinary.join('，'),p.parts,target,linked)
  if(rest.some(op=>op.type==='edit'&&op.patch.pieces&&edits.get(op.target)?.pieces))throw Error('请先应用排石，再单独修改部件颜色')
  ops.push(...rest)
 }
 return ops
}
