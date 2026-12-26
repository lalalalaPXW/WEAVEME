import {useRef,useState} from 'react'
import {measureMath} from './measureMath'
import {download} from './media'

// Identity fields and embedded images are never imported. Formulas are opt-in.
const fields:Record<string,string>={
 chest:'bust_circ',neck:'neck_circ',waist:'waist_circ',hips:'highhip_circ',seat:'hip_circ',
 highBust:'highbust_circ',underbust:'lowbust_circ',head:'head_circ',
 bustSpan:'bustpoint_to_bustpoint',bustFront:'bust_arc_f',highBustFront:'highbust_arc_f',
 wrist:'arm_wrist_circ',biceps:'arm_upper_circ',knee:'leg_knee_circ',ankle:'leg_ankle_circ',
 upperLeg:'leg_thigh_upper_circ',waistToFloor:'leg_waist_side_to_floor',
 waistToSeat:'waist_to_hip_side',waistToHips:'waist_to_highhip_side',waistToKnee:'leg_waist_side_to_knee',
 hpsToWaistBack:'neck_side_to_waist_b',hpsToBust:'neck_side_to_bust_f',
 shoulderToWrist:'arm_shoulder_tip_to_wrist',shoulderToElbow:'arm_shoulder_tip_to_elbow',
 waistBack:'waist_arc_b',seatBack:'hip_arc_b',waistToArmpit:'armpit_to_waist_side'
}
type Values=Record<string,number>
export function measureXML(values:Values,format:'smis'|'vit',modern=false){
 const v6=modern&&format==='vit'
 const rows=Object.entries(fields).filter(([k])=>Object.hasOwn(values,k)).map(([k,name])=>{
  if(!(values[k]>=1&&values[k]<=4000))throw Error('量体值须在 1 到 4000 mm 之间')
  return '<m name="'+name+'" value="'+values[k]+'"/>'
 })
 if(!rows.length)throw Error('此款暂无可交换的量体字段')
 return '<?xml version="1.0" encoding="UTF-8"?>\n<'+format+'><version>'+(format==='smis'?'0.3.4':v6?'0.6.2':'0.3.3')+
 '</version><read-only>false</read-only><notes>WEAVEME draft, may include example measurements</notes><unit>mm</unit><pm_system>'+(v6?'':'998')+'</pm_system>'+
 '<personal>'+(v6?'<customer/>':'<family-name/><given-name/>')+'<birth-date>1800-01-01</birth-date><gender>unknown</gender><email/></personal>'+
 '<body-measurements>'+rows.join('\n')+'</body-measurements></'+format+'>'
}
export function readMeasures(xml:string,keys:string[],arithmetic=false){
 if(xml.length>262144||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('不支持该文件内容')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const root=doc.documentElement
 if(!['smis','vit'].includes(root.tagName)||doc.querySelector('parsererror'))throw Error('请使用个人量体 SMIS 或 VIT 文件')
 const unit=root.querySelector(':scope > unit')?.textContent?.trim()
 const factor=unit==='mm'?1:unit==='cm'?10:unit==='inch'?25.4:0
 if(!factor)throw Error('无法识别量体单位')
 const rows=root.querySelectorAll(':scope > body-measurements > m')
 const values:Values={},derived=new Set<string>()
 const direct=Array.from(rows).filter(n=>n.getAttribute('type')!=='separator'&&!['true','1'].includes(n.getAttribute('specialUnits')??''))
 const evaluate=arithmetic?measureMath(direct.map(n=>[n.getAttribute('name')??'',n.getAttribute('value')?.trim()??''])):null
 for(const node of direct){
  const k=keys.find(k=>fields[k]===node.getAttribute('name')),v=node.getAttribute('value')?.trim()
  if(!k||!v)continue
  let num=Number(v)
  if(!/^\d+(?:\.\d+)?$/.test(v)){
   if(!evaluate)continue
   try{num=evaluate(fields[k])}catch{continue}
   derived.add(k)
  }
  if(!num)continue
  if(Object.hasOwn(values,k)||num*factor>4000||num*factor<1)throw Error('检测到重复或超范围的量体数据')
  values[k]=Math.round(num*factor*100)/100
 }
 if(!Object.keys(values).length)throw Error(arithmetic?'没有适合当前款式的可用数值，请检查公式。':'没有适合当前款式的直接数值。未执行公式。')
 return {values,derived,skipped:rows.length-Object.keys(values).length}
}
export function MeasureExchange({keys,base,values,terms,apply}:{keys:string[],base:Values,values:Values,terms:Record<string,string>,apply:(x:Values)=>void}){
 const [data,preview]=useState<ReturnType<typeof readMeasures>>(),[error,warn]=useState('')
 const seq=useRef(0),[arithmetic,allow]=useState(false)
 const entries=keys.filter(k=>Object.hasOwn(fields,k))
 return <details><summary>SeamlyMe / Valentina 量体交换</summary>
 <p>只填入本款对应尺寸，跳过个人资料、分隔行、特殊单位。默认只读直接数值。</p>
 <label><input type="checkbox" checked={arithmetic} onChange={e=>{seq.current++;preview(undefined);warn('');allow(e.target.checked)}}/>选文件时计算四则公式（仅数字、括号、同表量体引用）</label>
 <input type="file" aria-label="导入量体表" accept=".smis,.vit" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value=''
  const n=++seq.current
  preview(undefined);warn('')
  if(!file)return
  try{
   if(file.size>262144)throw Error('文件超过 256 KiB')
   const result=readMeasures(await file.text(),keys,arithmetic)
   if(n===seq.current)preview(result)
  }catch(e){if(n===seq.current)warn((e as Error).message)}
 }}/>
 {data&&<><p>已跳过 {data.skipped} 项。核对后写入草稿。</p>
 {Object.entries(data.values).map(([k,v])=><div key={k}>{terms[k]??k}{data.derived.has(k)?'（公式）':''}　{values[k]??base[k]} → {v} mm</div>)}
 <button onClick={()=>{apply(data.values);preview(undefined)}}>填入量体草稿</button>
 <button onClick={()=>preview(undefined)}>放弃导入</button></>}
 <p>导出 {entries.length} 项，含 {entries.filter(k=>values[k]===undefined).length} 项基准示例。VIT 为兼容子集。</p>
 {(['smis','vit','vit6'] as const).map(ext=><button key={ext} disabled={!entries.length} onClick={()=>{
  try{
   const rows=Object.fromEntries(entries.map(k=>[k,values[k]??base[k]]))
   download(new Blob([measureXML(rows,ext==='vit6'?'vit':ext,ext==='vit6')],{type:'application/xml'}),ext==='vit6'?'量体草稿-0.6.2.vit':'量体草稿.'+ext);warn('')
  }catch(e){warn((e as Error).message)}
 }}>导出 {ext==='vit6'?'VIT 0.6.2':ext.toUpperCase()}</button>)}
 {error&&<p role="alert">{error}</p>}</details>
}
