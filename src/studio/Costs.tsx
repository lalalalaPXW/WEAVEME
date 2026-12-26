import {panelMaterials} from './patternReport'
import {catalogLayers,designs,layerColor,layerFinish} from './JewelryLibrary'
import {describeForm} from '../contracts/groupForm'
import {useState} from 'react'
import type {Project} from '../contracts'
import {download} from './media'
import {orderScope,csvText,mountHeaders,mountRows,mountUnits,crownCaption} from './jewelOrder'
import {cuts,accessories} from '../modules/garments'
type Costs=NonNullable<Project['costs']>
const defaults:Costs={fabric:'待确认',process:'待确认',count:1,shirt:0,printing:0,pin:0,setup:0}
const fields=['count','shirt','printing','pin','setup'] as const
const labels=['套数','成衣单价','印花单价','每套首饰合计','一次性打样费']
export function estimate(p:Project,v=p.costs??defaults){
 const expired=!!v.validUntil&&new Date(v.validUntil+'T23:59:59.999')<new Date()
 const items=fields.slice(1).flatMap((field,i)=>{
  const k=field as Exclude<typeof field,'count'>
  if((k==='printing'||k==='pin')&&!p.parts.some(t=>t.visible&&t.kind===(k==='pin'?'brooch':'print')))return []
  const q=v.quotes?.[k],until=q?.until||v.validUntil,minimum=q?.minimum??1
  const reason=until&&new Date(until+'T23:59:59.999')<new Date()?'已过期':
   q?.date&&new Date(q.date+'T00:00:00')>new Date()?'尚未生效':
   minimum>v.count?'未达起订量 '+minimum+' 套':''
  return [{key:String(k),label:labels[i+1],price:reason?null:v[k]||null,qty:k==='setup'?1:v.count,
   source:q?.source||v.quoteSource,until,date:q?.date,supplier:q?.supplier,minimum,reason}]
 })
 panelMaterials(p.template).forEach(({fabric,key,name})=>{
  if(fabric)items.push({key,label:name+' · '+fabric.kind+' 加价',price:expired?null:fabric.surcharge??null,qty:v.count,
   source:v.quoteSource,until:v.validUntil,date:undefined,supplier:undefined,minimum:1,reason:expired?'已过期':''})
 })
 if(v.breakdown){
  const {meters,rate,loss,trim,labor}=v.breakdown
  const base=items[0]
  const material=meters&&rate&&loss!==undefined?Math.round(meters*(1+loss/100)*rate*100)/100:null
  const values=[material,trim,labor]
  items.splice(0,1,...['面料含损耗','辅料','工费'].map((label,i)=>({...base,
   key:['cloth','trim','labor'][i],label,price:base.reason?null:values[i]??null})))
 }
 const known=items.flatMap(t=>t.price===null?[]:[Math.round(t.price*100)*t.qty])
 const subtotal=known.length?known.reduce((a,b)=>a+b)/100:null,pending=items.length-known.length
 const excess=v.budget&&subtotal!==null?Math.round((subtotal-v.budget)*100)/100:null
 let alternative:number|undefined
 if(!pending&&excess!==null&&excess>0){
  const setup=items.find(t=>t.key==='setup')?.price??0
  const unit=items.reduce((s,t)=>s+(t.key==='setup'?0:Math.round(t.price!*100)),0)
  const count=unit?Math.floor(Math.round((v.budget!-setup)*100)/unit):0
  if(count<v.count&&count>=Math.max(1,...items.map(t=>t.minimum)))alternative=count
 }
 return {items,expired,subtotal,pending,excess,alternative}
}
export function Bom({p,v}:{p:Project,v?:Costs}){
 const {items,subtotal,pending,excess}=estimate(p,v)
 return <div className="bom">{items.map(t=><div className="row" key={t.label}><span>{t.label}{t.reason&&<small> · {t.reason}</small>}</span><span>{t.price===null?'待报价':'¥'+t.price+' × '+t.qty}</span></div>)}
 <p>{pending?'已知小计':'估算合计'}　{subtotal===null?'暂无报价':'¥'+subtotal.toFixed(2)}{pending?' · '+pending+' 项待报价':''}</p>
 {excess!==null&&<p>{excess>0?'已知费用超预算 ¥'+excess.toFixed(2):pending?'缺少报价，暂不判断是否满足预算':'按当前报价可余 ¥'+(-excess).toFixed(2)}</p>}</div>
}
export function CostsPanel({p,save}:{p:Project,save:(v:Costs)=>boolean}){
 const committed=p.costs??defaults
 const [v,set]=useState(committed)
 const jewels=p.parts.filter(a=>a.visible&&a.kind==='brooch')
 const print=p.parts.some(a=>a.visible&&a.kind==='print')
 const {alternative}=estimate(p,v)
 const changed=JSON.stringify(committed)!==JSON.stringify(v)
 return <form className="costs" onSubmit={e=>{e.preventDefault();save(v)}}>
 <label>面料<select value={v.fabric} onChange={e=>set({...v,fabric:e.target.value as Costs["fabric"]})}>{['待确认','纯棉平纹','棉涤混纺','亚麻混纺','运动网眼','缎面','羊毛呢','绗缝尼龙','牛仔斜纹'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>印花工艺<select disabled={!print} value={v.process} onChange={e=>set({...v,process:e.target.value as Costs["process"]})}>{['待确认','数码直喷','丝网印花','热转印','刺绣'].map(k=><option key={k}>{k}</option>)}</select></label>
 <details open={!!v.breakdown}><summary>按用量拆算成衣成本</summary>
 <label><input type="checkbox" checked={!!v.breakdown} onChange={e=>set({...v,breakdown:e.target.checked?{}:undefined})}/> 用明细替代成衣单价</label>
 {v.breakdown&&<>
 <small>按单件计算，沿用成衣报价来源、有效期和起订条件。用量须手填，空项待报价。辅料、工费可填 0。</small>
 {(['meters','rate','loss','trim','labor'] as const).map((k,i)=><label key={k}>{['净用量 m','每米单价 ¥','损耗 %','辅料 ¥','工费 ¥'][i]}
 <input type="number" min={i<2?.01:0} step=".01" max={i===0?1000:i===2?100:1000000} value={v.breakdown?.[k]??''} onChange={e=>set({...v,breakdown:{...v.breakdown,[k]:e.target.value===''?undefined:+e.target.value}})}/></label>)}</>}
 </details>
 {fields.map((k,i)=><label key={k}>{labels[i]}<input required={!i} placeholder="待报价" type="number" min={i?0.01:1} step={i ? 0.01 : 1} max={i?1000000:100000} disabled={(i===1&&!!v.breakdown)||(i===2&&!print)||(i===3&&!jewels.length)} value={v[k]||""} onChange={e=>set({...v,[k]:Number(e.target.value)})}/></label>)}
 <label>报价来源<input maxLength={120} value={v.quoteSource??''} placeholder="自估或供应商" onChange={e=>set({...v,quoteSource:e.target.value})}/></label>
 <label>报价有效期<input type="date" value={v.validUntil??''} onChange={e=>set({...v,validUntil:e.target.value})}/></label>
 <label>全稿预算上限 ¥<input type="number" min=".01" step=".01" max="10000000000" value={v.budget??''} onChange={e=>set({...v,budget:+e.target.value||undefined})}/></label>
 <details><summary>分项供应商与起订条件</summary>
 <p>分项来源及有效期优先。留空时沿用全稿数据。起订量按整套数量核对。</p>
 {(['shirt','printing','pin','setup'] as const).map((key,i)=>{
  if(key==='printing'&&!print||key==='pin'&&!jewels.length)return null
  const q=v.quotes?.[key]??{}
  const update=(patch:Partial<typeof q>)=>set({...v,quotes:{...v.quotes,[key]:{...q,...patch}}})
  return <details key={key}><summary>{labels[i+1]}</summary>
   <label>供应商<input maxLength={80} value={q.supplier??''} onChange={e=>update({supplier:e.target.value})}/></label>
   <label>分项来源<input maxLength={120} value={q.source??''} onChange={e=>update({source:e.target.value})}/></label>
   <label>报价日<input type="date" max={q.until||undefined} value={q.date??''} onChange={e=>update({date:e.target.value})}/></label>
   <label>有效至<input type="date" min={q.date||undefined} value={q.until??''} onChange={e=>update({until:e.target.value})}/></label>
   <label>起订套数<input type="number" min="1" max="100000" value={q.minimum??''} onChange={e=>update({minimum:+e.target.value||undefined})}/></label>
  </details>
 })}
 </details>
 <Bom p={p} v={v}/>
 {alternative&&<button type="button" onClick={()=>set({...v,count:alternative})}>试算 {alternative} 套 · 保持设计，按原单价需复询</button>}
 <button className="primary" disabled={!changed}>{changed?'应用材料与预算':'已应用'}</button>
 </form>
}
export function sheet(p:Project,jewels:boolean,id=''){
 const scope=orderScope(p,jewels?id:'')
 const bill=estimate(scope.pricing),cost=(key:string)=>bill.items.find(t=>t.key===key)?.price??0
 const v={...scope.pricing.costs??defaults,shirt:cost('shirt'),printing:cost('printing'),pin:cost('pin')},print=p.parts.some(a=>a.kind==='print'&&a.visible)
 const rows=jewels?[['设计沟通草稿 · R'+p.revision,'首饰',scope.single?'件数':'套数',scope.single?'单件（元）':'每套合计（元）','状态'],['饰品',scope.parts.map(t=>[t.label&&(accessories.includes(t.label)||t.label==='自制首饰')?t.label:'配饰',t.color,t.catalogModel?[designs[t.catalogModel.key],...catalogLayers(t.catalogModel.key).map((l,i)=>l.name+describeForm(t.catalogModel!.forms?.[i])+' '+layerColor(t,i)+' '+layerFinish(t,i))].join(' / '):'',crownCaption(t),t.jewel?.shape,t.jewel?.accent,t.jewel?'线宽倍率'+t.jewel.weight:'',t.widthMm?(t.widthMm.status==='confirmed'?'已确认宽度':'估算宽度')+t.widthMm.value+'mm':'尺寸待定'].filter(Boolean).join(' ')).join('、'),v.count,v.pin||'待报价','待核实尺寸与背扣']]:
 [['设计沟通草稿','面料','数量','成衣单价（元）','工艺','印花单价（元）','状态'],[cuts[Number(p.template.id.slice(3))],v.fabric,v.count,v.breakdown?'按明细另计':v.shirt||'待报价',print?v.process:'无',print?v.printing||'待报价':'无','待核实尺寸与工艺']]
 if(!jewels&&v.breakdown)for(const line of estimate(p).items.slice(0,3))rows.push([line.label,'明细替代成衣单价',v.count,line.price??'待报价','单件','—','待核实'])
 if(!jewels)panelMaterials(p.template).forEach(({fabric:a,name})=>{
  if(a)rows.push([name+'加价',a.kind,v.count,!estimate(p).expired&&a.surcharge||'待报价','经向 '+a.angle+'°',a.color??'原色','核对成衣价是否已含'])
 })
 if(jewels){
  const mounts=mountRows(scope.parts)
  if(mounts.length)rows.push([mountUnits],mountHeaders,...mounts)
 }
 download(new Blob([csvText(rows)],{type:'text/csv;charset=utf-8'}),jewels?'首饰询价.csv':'成衣询价.csv')
}

