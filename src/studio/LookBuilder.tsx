import {useState} from 'react'
import type {Batch,Project} from '../contracts'
import {pattern} from '../modules/garments'
import {resizePattern} from './Patterns'
import {Canvas} from './Canvas'

const bodies=[[.50,.50,.67],[.48,.51,.89],[.42,.80,.97]] as const
const sleeves=[0,1,2,5,7]
export function combineLook(p:Project,body:number,sleeve:number,trim:string):Batch['operations']{
 const [waist,hem,height]=bodies[body]
 const base=pattern(sleeves[sleeve])
 const template=resizePattern(base,waist,hem,height)
 const ops:Batch['operations']=[{type:'template',template}]
 if(trim&&trim!==p.parts.find(a=>a.id==='zone3')?.color)ops.push({type:'edit',target:'zone3',patch:{color:trim}})
 return ops
}
export function LookBuilder({p,urls,preview,apply}:{p:Project,urls:Record<string,string>,preview:(ops:Batch['operations'])=>Project,apply:(ops:Batch['operations'])=>boolean}){
 const [body,set]=useState(1),[sleeve,change]=useState(0),[trim,tint]=useState(''),[open,expand]=useState(false)
 const ops=combineLook(p,body,sleeve,trim)
 let proof:Project|undefined
 if(open)try{proof=preview(ops)}catch{proof=undefined}
 return <details open={open} onToggle={e=>expand(e.currentTarget.open)}><summary>拼装款式 · 肩袖与衣摆</summary>
 {open&&<><label>衣身与下摆<select value={body} onChange={e=>set(+e.target.value)}>{['短款直身','常规直身','收腰长摆'].map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
 <label>肩袖组合<select value={sleeve} onChange={e=>change(+e.target.value)}>{['短袖','宽松长袖','无袖','七分袖','喇叭袖'].map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
 <label>领口配色<input type="color" value={trim||p.parts.find(a=>a.id==='zone3')?.color} onChange={e=>tint(e.target.value)}/></label>
 {proof?<div style={{aspectRatio:1,pointerEvents:'none'}}><Canvas p={proof} side="front" selected="" clean select={()=>{}} move={()=>{}} urls={urls} zoom={100}/></div>:<p>当前图层锁定或版型不支持此组合。</p>}
 <small>替换原版型，保留其他图层，清空尺寸基准。试穿及工艺需复核。</small>
 <button disabled={!proof} onClick={()=>apply(ops)}>应用拼装款式</button></>}
 </details>
}
