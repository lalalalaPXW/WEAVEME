import {useState} from 'react'
import type {Project} from '../contracts'
import {coatEdges,withWrap} from './wrapDraft'

type Props={p:Project,disabled:boolean,active:boolean,show:(q?:Project)=>void,apply:(t:Project['template'])=>boolean}
export function WrapPanel({p,disabled,active,show,apply}:Props){
 const t=p.template,ring=t.sections![0],suggestion=coatEdges(ring)
 const original=(t.wrapEdges??[]).map(v=>v[1]).sort((a,b)=>a-b)
 const [selection,choose]=useState(original)
 const [error,say]=useState('')
 const dirty=original.join(',')!==selection.join(',')
 function change(ids:number[]){
  if(active)show()
  say('');choose([...ids].sort((a,b)=>a-b))
 }
 function toggle(i:number){change(selection.includes(i)?selection.filter(k=>k!==i):[...selection,i])}
 function preview(commit:boolean){
  try{
   const template=withWrap(t,selection)
   if(commit){
    if(!apply(template))throw Error('不能写入，请核对锁定状态')
    show()
   }else show({...p,template})
  }catch(e){say((e as Error).message)}
 }
 return <details className="patternFiles wrapPanel" onToggle={e=>{if(!e.currentTarget.open&&active)show()}}>
  <summary>多边试缝 · 同形背片</summary>
  <p>点选一组边，绿色缝合，灰色留开。试缝保留原稿，应用后一次写入。</p>
  <fieldset disabled={disabled} style={{border:0,padding:0,minWidth:0}}>
   {suggestion.length>0&&<button onClick={()=>change(suggestion)}>选中肩袖和侧缝</button>}
   <button onClick={()=>change([])}>全部留开</button>
   <svg viewBox="0 0 300 300" style={{width:'100%',height:220}} aria-label="前后缝边选择">
    <polygon points={ring.map(([x,y])=>300*x+','+300*y).join(' ')} fill="#e5efec"/>
    {ring.map(([x,y],i)=>{
     const [a,b]=ring[(i+1)%ring.length],selected=selection.includes(i)
     return <g key={i} role="button" aria-label={'边 '+(i+1)} aria-pressed={selected} tabIndex={disabled?-1:0}
      style={{cursor:disabled?'default':'pointer'}} onClick={()=>{if(!disabled)toggle(i)}}
      onKeyDown={e=>{if(!disabled&&['Enter',' '].includes(e.key)){e.preventDefault();toggle(i)}}}>
      <title>边 {i+1} · {selected?'缝合':'留开'}</title>
      <path d={'M'+300*x+' '+300*y+'L'+300*a+' '+300*b} stroke={selected?'#0a795a':'#959da0'} strokeWidth={selected?4:2} strokeDasharray={selected?'':'4 2'}/>
      <path d={'M'+300*x+' '+300*y+'L'+300*a+' '+300*b} stroke="transparent" strokeWidth="16"/>
      <circle cx={x*300} cy={y*300} r="2.5" fill="#fff" stroke="#456"/>
     </g>
    })}
   </svg>
   <div aria-live="polite">{selection.length} / {ring.length} 条边 · {active?'正在预览':dirty?'尚未应用':'当前工程'}</div>
   <button disabled={!dirty||active} onClick={()=>preview(false)}>预览试缝</button>
   <button disabled={!dirty} onClick={()=>change(original)}>放弃试缝</button>
   <button className="primary" disabled={!dirty} onClick={()=>preview(true)}>应用这组缝边</button>
   {error&&<p role="alert">{error}</p>}
  </fieldset>
 </details>
}
