import {useState} from 'react'
import type {Swatch} from './PanelWeave'
import type {Project} from '../contracts'

export function PanelMaterial({index,initial,color,kind,disabled,submit}:{index:number,initial?:Swatch|null,color:string,kind:NonNullable<Project['costs']>['fabric'],disabled:boolean,submit:(v:Swatch|null)=>void}){
 const [v,set]=useState<Swatch>(initial??{kind:kind==='待确认'?'纯棉平纹':kind,angle:0})
 return <fieldset disabled={disabled} style={{border:0,minWidth:0,padding:0}}>
 <p>第 {index+1} 片 · 纹理随裁片移动</p>
 <label>分片面料<select aria-label="分片面料" value={v.kind} onChange={e=>set({...v,kind:e.target.value as Swatch['kind'],surcharge:undefined})}>
 {['纯棉平纹','棉涤混纺','亚麻混纺','运动网眼','缎面','羊毛呢','绗缝尼龙','牛仔斜纹'].map(t=><option key={t}>{t}</option>)}</select></label>
 <label>经向 {v.angle}°<input type="range" min="-90" max="90" step="5" value={v.angle} onChange={e=>set({...v,angle:+e.target.value})}/></label>
 <label>分片参考色<input type="color" value={v.color??color} onChange={e=>set({...v,color:e.target.value})}/></label>
 <button onClick={()=>set({...v,color:undefined})} disabled={!v.color}>沿用原色</button>
 <label>每件额外加价（元）<input type="number" step=".01" min=".01" max="1000000" value={v.surcharge??''} placeholder="待报价" onChange={e=>set({...v,surcharge:e.target.value?+e.target.value:undefined})}/></label>
 <p>按成衣基础价另计，避免重复计价。经向与柔软度为模拟值。</p>
 <button className="primary" onClick={()=>submit(v)}>应用到此片</button>
 <button disabled={!initial} onClick={()=>submit(null)}>恢复整衣面料</button>
 </fieldset>
}
