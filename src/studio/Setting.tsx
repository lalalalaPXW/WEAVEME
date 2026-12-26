import {useState} from 'react'
import {defaultProng} from '../../vendor/jewelcraft/jewelry'
import type {Part} from '../modules/garments'

export function Setting({a,save,locked}:{a:Part,save:(v:Partial<Part>)=>boolean,locked:boolean}){
 const [draft,set]=useState(a.setting??defaultProng)
 const controls=[
  ['diameter','爪径 / 石半径 %',12,44],['taper','爪根加粗 %',0,70],
  ['dome','圆顶高度 %',10,150],['overlap','吃石量 %',10,85],['rotation','起始角度 °',-90,90]
 ] as const
 return <details><summary>JewelCraft · 镶爪参数</summary>
 <fieldset disabled={locked}>
 {controls.map(([key,label,min,max])=><label key={key}>{label}
 <input aria-label={label} type="range" min={min} max={max} value={draft[key]} onChange={e=>set({...draft,[key]:+e.target.value})}/>{draft[key]}</label>)}
 <button onClick={()=>set(defaultProng)}>恢复默认参数</button>
 <button className="primary" onClick={()=>save({setting:draft,prongs:a.prongs??4})}>应用镶爪</button>
 <small>相对主石的造型参数。吃石量按爪径计算，制作前需检查爪位与公差。</small>
 </fieldset></details>
}
