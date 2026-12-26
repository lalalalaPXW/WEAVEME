import {useState} from 'react'
import type {Batch} from '../contracts'
import {uid,type Part} from '../modules/garments'
export function Layers({items,apply}:{items:Part[],apply:(ops:Batch['operations'])=>boolean}){
 const [selected,pick]=useState<string[]>([]),[color,set]=useState('#38516b')
 const list=items.filter(t=>t.kind!=='fabric'),targets=list.filter(t=>selected.includes(t.id))
 const edit=(patch:Partial<Part>)=>apply(targets.map(t=>({type:'edit',target:t.id,patch})))
 return <details><summary>多选与编组 · {targets.length}</summary>
 {list.map(t=><label key={t.id}><input type="checkbox" checked={selected.includes(t.id)} onChange={e=>pick(e.target.checked?[...selected,t.id]:selected.filter(x=>x!==t.id))}/>{t.label}{t.group?' · 组 '+t.group.slice(0,4):''}</label>)}
 {!list.length&&<p>先添加印花或首饰。</p>}
 <fieldset disabled={!targets.length}>
 <button disabled={targets.length<2} onClick={()=>edit({group:uid()})}>编为一组</button>
 <button onClick={()=>edit({group:null})}>取消编组</button>
 <input aria-label="多选改色" type="color" value={color} onChange={e=>set(e.target.value)}/>
 <button disabled={targets.some(t=>!!t.assetId)} onClick={()=>edit({color})}>统一主色</button>
 <button onClick={()=>apply(targets.map(t=>({type:'edit',target:t.id,patch:{anchorXY:[.5,t.anchorXY[1]]}})))}>水平居中</button>
 <button onClick={()=>apply(targets.map(t=>({type:'lock',target:t.id,locked:!targets.every(x=>x.locked)})))}>{targets.every(x=>x.locked)?'全部解锁':'全部锁定'}</button>
 </fieldset></details>
}
