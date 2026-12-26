import {resizePattern} from './patternSize'
export {resizePattern} from './patternSize'
import {useState} from 'react'
import {cuts,pattern,uid} from '../modules/garments'
import type {Project,Batch} from '../contracts'
type Saved={template?:Project["template"],id:string,name:string,cut:number,seams:Project['parts'][number]['seams']}
const key='weaveme:patterns:v1'
export function Patterns({p,apply}:{p:Project,apply:(ops:Batch['operations'])=>boolean}){
 const [items,list]=useState<Saved[]>(()=>{
  try{const saved=JSON.parse(localStorage.getItem(key)??'[]');return Array.isArray(saved)?saved:[]}catch{return []}
 })
 const [msg,say]=useState('')
 function store(next:Saved[]){
  try{localStorage.setItem(key,JSON.stringify(next));list(next);say('已保存到本机版型库')}catch{say('无法写入本机，请备份工程')}
 }
 const cut=Number(p.template.id.slice(3)),seams=p.parts[0].seams??[]
 return <details><summary>自存版型 · {items.length}</summary>
 <p>只保存版型、分割线和下片颜色。</p>
 <button onClick={()=>{
  const name=prompt('版型名称',cuts[cut])?.trim()
  if(name)store([...items,{id:uid(),name:name.slice(0,50),cut,seams,template:p.template}])
 }}>保存当前版型</button>
 {items.map(t=><div key={t.id}>
 <button onClick={()=>apply([{type:'template',template:t.template??pattern(t.cut)},{type:'edit',target:'zone0',patch:{seams:t.seams??[]}}])}>{t.name}</button>
 <div><button onClick={()=>{if(confirm('将当前版型覆盖到「'+t.name+'」？'))store(items.map(a=>t===a?{...t,cut,seams,template:p.template}:a))}}>更新</button>
 <button onClick={()=>{if(confirm('移除自存版型？现有作品不受影响。'))store(items.filter(a=>a!==t))}}>移除</button></div></div>)}
 <p role="status">{msg}</p></details>
}

export function ShapeTools({p,onApply}:{p:Project,onApply:(template:Project['template'])=>boolean}){
 const q=p.template.regions[0].outline
 const [w,W]=useState(Math.round((q[5][0]-.5)*200)),[h,H]=useState(Math.round((q[6][0]-.5)*200)),[l,L]=useState(Math.round(q.length===24?(q[6][1]+q.at(-2)![1])*50:q[6][1]*100))
 const candidate=resizePattern(p.template,w/100,h/100,l/100)
 return <details><summary>调整围宽、下摆和长度</summary>
 <svg width="180" height="150" viewBox="0 0 1 1">{[p.template,candidate].map((t,i)=><polygon key={i} points={t.regions[0].outline.map(v=>v.join(',')).join(' ')} fill={i?'#aa875855':'none'} stroke={i?'#80512c':'#878787'} strokeWidth=".009"/>)}</svg>
 <label>腰部宽度 {w}%<input type="range" min="32" max="74" value={w} onChange={e=>W(+e.target.value)}/></label>
 <label>下摆总宽 {h}%<input type="range" min="30" max="96" value={h} onChange={e=>H(+e.target.value)}/></label>
 <label>下摆位置 {l}%<input type="range" min="48" max="98" value={l} onChange={e=>L(+e.target.value)}/></label>
 <p>按画布比例调整正背面，原尺寸基准将清空。</p>
 <button onClick={()=>onApply(candidate)}>应用轮廓</button></details>
}
