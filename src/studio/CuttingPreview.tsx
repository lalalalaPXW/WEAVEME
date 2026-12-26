import {useState,useMemo} from 'react'
import {paperSide,type Project} from '../contracts'
import {apparelDxf} from '../../vendor/fashioncraft/apparelDxf'
import {cuttingDxf,cuttingPlan} from './cuttingPlan'
import {download} from './media'

type T=Project['template']
export function CuttingPreview({t,apply,panel,node,rear}:{t:T,panel:number,node:number,rear:boolean,apply:(next:T)=>void}){
 const [open,setOpen]=useState(false)
 const [values,set]=useState([t.referenceMm?.width,t.referenceMm?.height,t.marker?.allowance,t.marker?.roll,t.marker?.gap??5].map(v=>String(v??'')))
 const [width,height,allowance,roll,gap]=values.map(Number)
 const [edges,change]=useState(t.marker?.edges??[])
 const [amount,enter]=useState('20')
 const ring=paperSide(t,rear).sections![panel]
 const except=edges.filter(e=>e.rear!==rear||e.panel!==panel||e.node!==node)
 const current=edges.find(e=>!except.includes(e))
 const result=useMemo(()=>{
  if(!open||values.some(v=>!v))return
  const next:T={...t,referenceMm:{width,height,source:t.referenceMm?.width===width&&t.referenceMm.height===height?t.referenceMm.source:'用户输入画板宽高'},marker:{allowance,roll,gap,...(edges.length?{edges}:{})}}
  try{return {plan:cuttingPlan(next),next}}catch(e){return {error:(e as Error).message}}
 },[t,open,values,width,height,allowance,roll,gap,edges])
 const plan=result?.plan
 return <details className="markerPlan" onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary>缝份与排料 · 毫米</summary>
 <p>填写整个画板对应的实测宽高。布幅填可用宽度，间距在裁片外缘之间。每项单位均为毫米。</p>
 <div className="markerFields">{['画板宽','画板高','统一缝份','可用布幅','片间距'].map((label,i)=><label key={label}>{label}
 <input aria-label={label} type="number" step="any" min="0" value={values[i]} onChange={e=>set(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
 <details><summary>逐边缝份 · {edges.length} 条</summary>
 <p>选画板节点，设置从该点出发的橙边。折边可设 0。正背同形时两面共用。</p>
 <label>{rear?'背':'前'}片 {panel+1} · 边 {node+1} · {current?current.mm+' mm':'随统一值'}
 <input aria-label="单边缝份" min={0} max={80} step=".1" type="number" value={amount} onChange={e=>enter(e.target.value)}/></label>
 <div className="paperTools"><button disabled={!amount||+amount<0||+amount>80||except.length>=384} onClick={()=>change([...except,{rear,panel,node,a:ring[node],b:ring[(node+1)%ring.length],mm:+amount}])}>设置本边</button>
 <button disabled={!current} onClick={()=>change(except)}>本边随统一值</button>
 <button disabled={!edges.length} onClick={()=>change([])}>清除独立缝份</button></div>
 <small>{edges.map(v=>(v.rear?'背':'前')+(v.panel+1)+' 边'+(v.node+1)+' '+v.mm+' mm').join(' / ')}</small>
 </details>
 {result?.error&&<p role="alert">{result.error}</p>}
 {plan&&<>
 {plan.groups.map(({fabric,list,length},i)=><div key={fabric}>
 <strong>布组 {i+1} · {fabric} · 约 {Math.ceil(length)} mm</strong>
 <svg aria-label={'排料布组 '+(i+1)} viewBox={[-8,-8,roll+16,length+16].join(' ')} style={{width:'100%',maxHeight:220,background:'#f7f6f3'}}>
 <rect width={roll} height={length} fill="#fff" stroke="#b9b2a8" strokeWidth="2"/>
 {list.map(p=><g transform={'translate('+p.x+' '+p.y+')'} key={p.id}>
 <polygon points={p.cut.join(' ')} stroke="#ac5927" strokeWidth="2" fill="#edcfbb"/>
 <polygon points={p.net.join(' ')} stroke="#1d625d" strokeWidth="2" fill="#d6e9e4"/>
 <text x={p.w/2} y={p.h/2} textAnchor="middle" fontSize={Math.min(roll*.042,p.w*.25,p.h*.32)}>{p.id}</text></g>)}
 </svg></div>)}
 <small>绿色为净样，橙色为缝份。按面料、颜色分组并对齐经向。F 为前片，B 为背片，P 为独立裁片。估算一套的矩形排料长度，未计缩水、对花或损耗。请核对尖角、省道、开孔与折边。</small>
 <div className="paperTools"><button onClick={()=>apply(result.next)}>记入剪裁草稿</button>
 <button onClick={()=>download(new Blob([cuttingDxf(plan)],{type:'application/dxf'}),'分层排料-沟通稿-mm.dxf')}>下载排料 DXF</button>
 <button onClick={()=>download(new Blob([apparelDxf(plan)],{type:'application/dxf'}),'分块交换-AAMA子集-mm.dxf')}>下载分块 DXF</button></div>
 <small>分块 DXF 为 AAMA 试验子集。按片保留裁线、净样、折线顶点和经向。没有剪口或放码规则表，需复核。</small>
 </>}
 {t.marker&&<button onClick={()=>apply({...t,marker:undefined})}>移除排料设置</button>}
 <p>记入草稿后点「应用自由剪裁」，制作包将随工程重新计算。</p>
 </details>
}
