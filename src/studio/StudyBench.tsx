import {useState} from 'react'
import type {Paper} from './sewingEngine'
import {cutPlan,studies,studyScope,unfold,type Study,type Join} from './sewingStudies'
import {download} from './media'
import type {Project} from '../contracts'

type Template=Project['template']
export type Inspection={template:Template,title:string,measurements:{l:number,r:number,delta:number}[]}
type Props={
 design:string,pieces:Paper[],current?:Inspection,
 make:(plan:Study)=>void,flat:(p:Paper)=>void,clear:()=>void
}
function csv(pieces:Paper[]){
 const q=(v:unknown)=>'"'+String(v??'').replaceAll('"','""')+'"'
 return '\ufeff'+[['原版裁片','材料','份数','方向','对折','轮廓'],...cutPlan(pieces).map(row=>Object.values(row))].map(row=>row.map(q).join(',')).join('\r\n')
}
export function StudyBench({design,pieces,current,make,flat,clear}:Props){
 const plan=studies[design]
 const cuts=cutPlan(pieces)
 const closed=pieces.filter(p=>p.lines.length>0)
 const [skip,exclude]=useState<number[]>([])
 const [choices,choose]=useState([0,Math.min(1,closed.length-1)])
 const [edges,set]=useState([0,0])
 const [flip,turn]=useState(true)
 const [copy,duplicate]=useState(false)
 const start=(i:number)=>{const a=choices.slice();return (n:number)=>{
  a[i]=n;choose(a);set(edges.map((v,j)=>i===j?0:v));clear()
 }}
 function manual(){
  const [x,y]=edges,same=choices[0]===choices[1]&&!copy
  const parts=(same?choices.slice(0,1):choices).map((id):[string,number]=>[closed[id].name.split('.').at(-1)!,closed[id].lines.length])
  make({title:'自选缝边',parts,joins:[[0,x,x+1,same?0:1,flip?y+1:y,flip?y:y+1]]})
 }
 function adjust(){
  const joins=plan.joins.filter((_,i)=>!skip.includes(i))
  const ids=[...new Set(joins.flatMap(([a,,,b])=>[a,b]))].sort((a,b)=>a-b)
  make({title:plan.title+(skip.length?' · 已减缝':''),parts:ids.map(i=>plan.parts[i]),joins:joins.map(([a,x,y,b,u,v]):Join=>[ids.indexOf(a),x,y,ids.indexOf(b),u,v])})
 }
 const expanded=pieces.flatMap(p=>{try{return [unfold(p)]}catch{return []}})
 return <div className="studyBench">
 <details><summary>裁剪清单 · {cuts.length} 行</summary>
 <p>沿用原版材料与份数。带折线的半片可单独展开，斜裁、布纹和缝份请对照原图。</p>
 {cuts.map((r,i)=><p key={i}>{r.part.split('.').at(-1)} · {r.material} × {r.count??'待核'}　{r.direction} {r.fold} {r.outline==='仅 SVG'?' · 仅 SVG':''}</p>)}
 <button onClick={()=>download(new Blob([csv(pieces)],{type:'text/csv;charset=utf-8'}),design+'-裁剪清单.csv')}>导出裁剪清单 CSV</button>
 </details>
 {expanded.length>0&&<details><summary>按折线展开 · {expanded.length} 片</summary>
 {expanded.map(p=><button key={p.name} onClick={()=>flat(p)}>展开 {p.name.split('.').at(-2)}</button>)}</details>}
 {plan&&<>
 <strong>{studyScope(design)} · {plan.title}</strong>
 <details><summary>选择缝线组 · {plan.joins.length-skip.length}/{plan.joins.length}</summary>
 {plan.joins.map(([a,,,b],i)=><label key={i}>{i+1}　{plan.parts[a][0].replace(/^[~+]/,'')} {a===b?'片内':('↔ '+plan.parts[b][0].replace(/^[~+]/,''))}
 <input type="checkbox" aria-label={'保留第 '+(i+1)+' 组缝线'} checked={!skip.includes(i)} onChange={()=>{exclude(skip.includes(i)?skip.filter(v=>v!==i):[...skip,i]);clear()}}/></label>)}
 </details>
 <button disabled={skip.length===plan.joins.length} onClick={adjust}>预览所选缝线</button></>}
 {closed.length>0&&<details><summary>自由选边试缝</summary><p>点选两条边或按序号选择。仅预览这组连接，保留原版文件。</p>
 {choices.map((idx,i)=>{
  const {lines}=closed[idx],points=lines.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,pad=Math.max(w,h)*.04
  const change=(n:number)=>{set(edges.map((v,k)=>k===i?n:v));clear()}
  return <div key={i}>
   <label>裁片 {i+1}<select aria-label={'试缝裁片 '+(i+1)} value={idx} onChange={e=>start(i)(+e.target.value)}>{closed.map((p,j)=><option value={j} key={p.name}>{p.name}</option>)}</select></label>
   <svg viewBox={[x-pad,y-pad,w+pad*2,h+pad*2].join(' ')} aria-label={'试缝轮廓 '+(i+1)}>
   <polygon fill="#f3eee6" stroke="none" points={points.join(' ')}/>
   {lines.map((line,j)=><g key={j} onClick={()=>change(j)} style={{cursor:'pointer'}}>
    <polyline fill="none" stroke={j===edges[i]?'#b84920':'#164c41'} strokeWidth={pad*(j===edges[i] ? .55 : .17)} points={line.join(' ')}/>
    <polyline fill="none" stroke="transparent" strokeWidth={pad} points={line.join(' ')}/>
   </g>)}
   <circle cx={lines[edges[i]][0][0]} cy={lines[edges[i]][0][1]} r={pad*.48} fill="#b84920" pointerEvents="none"/>
   </svg>
   <label>边序号<select aria-label={'试缝边 '+(i+1)} value={edges[i]} onChange={e=>change(+e.target.value)}>{lines.map((v,j)=><option value={j} key={j}>{j+1} · {v.reduce((a,p,n)=>n?a+Math.hypot(p[0]-v[n-1][0],p[1]-v[n-1][1]):0,0).toFixed(1)} mm</option>)}</select></label>
  </div>
 })}
 {choices[0]===choices[1]&&<label>复制一片进行拼合<input type="checkbox" checked={copy} onChange={()=>{duplicate(!copy);clear()}}/></label>}
 <label>第二条边反向对齐<input type="checkbox" checked={flip} onChange={()=>{turn(!flip);clear()}}/></label>
 <button onClick={manual}>试缝这两条边</button>
 </details>}
 {current&&<div><b>{current.title}</b>
 <p>只载入参与试缝的部件。橙线为缝边，长度差较大时请核实松量和缝向。</p>
 <details><summary>缝长核对 · {current.measurements.length} 组</summary>
 {current.measurements.map(({l,r,delta},i)=><div key={i} style={{color:Math.abs(delta)>.05*Math.min(l,r)?'#ab4822':'inherit'}}>{i+1}　{l.toFixed(1)} / {r.toFixed(1)} mm　差 {Math.abs(delta).toFixed(1)}</div>)}</details></div>}
 </div>
}

export function SeamOverlay({template}:{template:Template}){
 const points=template.sections!
 return <g stroke="#bb481d" strokeWidth={1.55} fill="none">{template.stitches?.flatMap((pair,i)=>pair.map(([j,k],v)=>{
  const a=points[j][k],b=points[j][(k+1)%points[j].length]
  return <line key={i+'-'+v} x1={200*a[0]} y1={200*a[1]} x2={200*b[0]} y2={200*b[1]}/>
 }))}</g>
}
