import {gradeSeries,seamRisk} from './grading'
import {layoutRing} from '../contracts/ringSeats'
import {stoneNotes} from './StoneMap'
import {markerAnswer} from './cuttingPlan'
import {seamMeasure} from './paperTopology'
import {backSeams,paperSide,type Project} from '../contracts'
import {panelLayout} from '../modules/surface'
import {inspectAssembly} from './AssemblyStl'
import {inspectionNotes} from './jewelInspection'

// Answer measurements from the committed design, before any generation or
// network request. A follow-up inherits the selected part, never a scale.
export function projectQuestion(p:Project,target:string,q:string,history:string[]){
 if(/价格|成本|报价|多少钱|真伪|品牌|缩水率|今日|最新/.test(q))return ''
 if(/分码|放码|档差|缝长差/.test(q)&&/当前|多少|哪些|几档|最大|哪里|多大|本稿/.test(q)){
  const t=p.template
  if(!t.sections||!t.referenceMm)return '请先为裁片设置画板毫米基准。'
  if(!t.grading&&!/缝长差/.test(q))return '当前工程没有记录分码。请先在自由剪裁保存分码或下发横向与纵向档差。'
  try{
   const seam=seamRisk(t)[0]
   return ['工程修订 '+p.revision+' · 裁片缝长核对',
    seam?seam.row[1]+' 边 '+seam.row[2]+' 与 '+seam.row[4]+' 边 '+seam.row[5]+' 最大差 '+seam.gap+' mm，需核对是否为有意吃势。':'没有缝长配对。',
    ...(t.grading?['横向档差 '+t.grading.width+' mm · 纵向档差 '+t.grading.height+' mm',...gradeSeries(t).map(v=>v.size+' · 裁片整体跨度 '+v.width.toFixed(1)+' × '+v.height.toFixed(1)+' mm · 最大缝长差 '+(v.seams[0]?.gap??0)+' mm'),'M 为当前稿，不能推断穿着尺码。']:[])].join('\n')
  }catch(e){return (e as Error).message}
 }
 const marker=markerAnswer(p.template,p.revision,q,history)
 if(marker)return marker
 if(/差量缝|正背缝|前后缝|缝边差/.test(q)&&/多少|哪些|哪里|几条|当前|本稿|这件|差值|多长|几对/.test(q)){
  const t=p.template,links=(backSeams(t)??[]).filter(l=>l.eased)
  if(!links.length)return '当前修订没有设置正背差量缝。可在自由剪裁的缝合面板设置。'
  const rows=links.map(({front,back,reverse})=>{
   const {first,second,unit}=seamMeasure(t,front,back)
   return {delta:Math.abs(first-second),line:'前片 '+(front[0]+1)+' 边 '+(front[1]+1)+' 对背片 '+(back[0]+1)+' 边 '+(back[1]+1)+' · '+(reverse?'反向':'同向')+' · 前减背 '+ +(first-second).toFixed(5)+' '+unit}
  }).sort((a,b)=>b.delta-a.delta)
  return ['工程修订 '+p.revision+' · 正背差量缝 '+links.length+' 对，按差值绝对值从大到小列出前 12 对。',...rows.slice(0,12).map(v=>v.line),
   t.referenceMm?'按工程参考尺寸折算，需实物复核。':'尚未标定毫米尺寸，不能据此确定实物吃势。','依据 · 裁片节点与正背配对记录'].join('\n')
 }
 const face=q.match(/(正面|前片|正片|背面|后片|背片)\s*第?\s*(\d{1,2})(?!\d)\s*片?/)
 if(face&&/面料|布料|颜色|色号|经向|节点|几条边|几条缝/.test(q)){
  const rear=/背|后/.test(face[1]),index=Number(face[2])-1,t=paperSide(p.template,rear)
  const {rings,joins}=panelLayout(t)
  const title=(rear?'背片 ':'前片 ')+(index+1)+' · 工程修订 '+p.revision
  if(t.assembly)return '空间裁片按装配件命名。请查看制作包中的裁片坐标和缝边配对。'
  if(!rings[index])return title+'\n此面只有 '+rings.length+' 片，请核对片号。'
  const fabric=t.panelFabric?.[index]
  return [title,...(rear&&!p.template.backPanels?['沿用正面轮廓，未单独设计背片。']:[]),
   fabric?'面料 '+fabric.kind+' · 经向 '+fabric.angle+'°':'沿用整件面料 · '+(p.costs?.fabric??'材质待确认'),
   fabric?.color?'屏幕参考色 '+fabric.color:'未指定分片参考色',
   rings[index].length+' 个节点 · 本面相关缝段 '+joins.filter(pair=>pair.some(([i])=>i===index)).length+' 对',
   '依据 · 当前裁片与分片面料记录'].join('\n')
 }
 const mentioned=p.parts.filter(t=>t.kind==='brooch'&&t.label&&q.includes(t.label))
 const item=mentioned.length===1?mentioned[0]:p.parts.find(v=>v.id===target)
 if(/配石|密镶|镶位|石距/.test(q)&&/当前|本稿|多少|几颗|最近|几排|间距/.test(q)){
  if(!item?.ringSet||!item.band)return '请先选中带联动镶嵌的参数戒圈。'
  const {seats}=layoutRing(item)
  return ['工程修订 '+p.revision+' · '+(item.ringSet.rows??1)+' 排 · 配石 '+(seats.length-1)+' 颗 · 共 '+seats.length+' 个镶位',stoneNotes(seats),'依据 · 石腰中心与预留半径，未校验实际镶爪及铸造公差。'].join('\n')
 }
 if(/放样/.test(q)&&/多少|哪些|当前|这条|本稿|几个|位置/.test(q)){
  const rows=item?.rails?.flatMap((r,i)=>r.mode==='圆线'||r.mode==='扁带'?r.loft?.map((s,j)=>
   '路径 '+(i+1)+' · 截面 '+(j+1)+' · 位置 '+s.at+'% · 大小 '+Math.round(s.gain*100)+'% · 纵向 '+Math.round(s.aspect*100)+'% · 转角 '+s.turn+'°')??[]:[])
  if(!rows?.length)return '当前对象没有生效的中间放样截面。请选中使用圆线或扁带的自由结构首饰。'
  return ['工程修订 '+p.revision+' · '+item?.label+' · 放样截面 '+rows.length+' 个',...rows,'位置为沿路径的长度百分比。'].join('\n')
 }
 const title='本机几何检查 · '+item?.label+' · 部件 '+(p.parts.indexOf(item!)+1)+' · 修订 '+p.revision
 const follow=history.at(-1)?.startsWith(title+'\n')&&/^(那|如果|改成|换成|总宽|按|再算)/.test(q)
 if(!follow&&!/壁厚|内外壁|自交|网格相交|检查穿插/.test(q))return ''
 if(!item?.rails||mentioned.length>1&&!mentioned.includes(item))return '请先在首饰工坊选中要检查的自由结构，再询问壁厚或网格相交情况。'
 const prefix=title+'\n'
 if(item.band||item.photo)return prefix+'请在「几何检查与 STL」中加载完整模型再检查。'
 const widths=Array.from(q.matchAll(/(?:总宽|外宽|宽度|整件宽|按|改成|换成)\s*(?:为|是|到)?\s*(\d+(?:\.\d+)?)\s*(毫米|mm|厘米|cm)/gi))
 if(widths.length>1)return prefix+'请每次指定一个目标总宽。'
 const width=widths.length?Number(widths[0][1])*(/厘米|cm/i.test(widths[0][2])?10:1):item.widthMm?.value
 if(!width||width>9999.99||(!widths.length&&/宽|毫米|厘米|mm|cm/i.test(q)))
  return prefix+'请明确整件总宽和单位，例如「总宽 60 毫米时壁厚多少」。检查按本次比例计算，不改动原稿。'
 if(!item.rails.some(r=>r.section?.hole?.length)&&/壁厚|内外壁/.test(q))
  return prefix+'当前路径没有可测内外壁的自绘空心截面。圆线直径不能代替壁厚。'
 try{
  const result=inspectAssembly(item,width)
  const notes=inspectionNotes(result)
  return [title,'按'+(widths.length?'本次指定':'工程记录')+'总宽 '+width+' mm 计算，未改动工程。',
   ...notes.slice(0,10),...(notes.length>10?['完整明细可在「几何检查与 STL」按同一总宽下载。',notes.at(-1)]:[]),
   '依据 · 当前工程的三角网格，测量结果只用于设计复核。'].join('\n')
 }catch(e){return prefix+'无法完成检查。'+(e as Error).message}
}
