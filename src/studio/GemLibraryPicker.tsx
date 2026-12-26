import {useState} from 'react'
import {carats,STONES,CUTS,cutLabels,gemLabels,type Mineral,type CutKey} from './gemLibrary'

export function GemLibraryPicker({color,tint,shape}:{color:string,tint:(hex:string)=>void,shape:string}){
 const current=(Object.keys(gemLabels) as Mineral[]).find(key=>gemLabels[key][1]===color)
 const [comparison,choose]=useState<Mineral>(current??'DIAMOND')
 const [cut,pick]=useState<CutKey>(shape==='水滴'?'PEAR':'ROUND')
 const [sizes,change]=useState(['','',''])
 const weight=carats(comparison,cut,sizes.map(Number))
 return <details className="stoneLibrary"><summary>JewelCraft · 18 种宝石</summary>
 <label>对照石种<select aria-label="对照石种" value={comparison} onChange={e=>choose(e.target.value as Mineral)}>
 {Object.entries(STONES).map(([key,stone])=><option key={key} value={key}>{gemLabels[key as Mineral][0]} · {stone.name}</option>)}</select></label>
 <button type="button" onClick={()=>tint(gemLabels[comparison][1])}><span style={{color:gemLabels[comparison][1]}}>◆ </span>使用{gemLabels[comparison][0]}色样</button>
 <label>估重用切型<select aria-label="估重用切型" value={cut} onChange={e=>pick(e.target.value as CutKey)}>
 {Object.keys(CUTS).map(key=><option key={key} value={key}>{cutLabels[key as CutKey]}</option>)}</select></label>
 <div style={{display:'flex',gap:4}}>{['宽','长','深'].map((s,i)=><label key={s} style={{minWidth:0}}>{s} mm
 <input type="number" min=".01" step=".01" max="200" style={{width:'100%'}} aria-label={'实物'+s} value={sizes[i]} onChange={e=>change(sizes.map((n,j)=>j===i?e.target.value:n))}/></label>)}</div>
 <p role="status">{weight===undefined?'请填入三项实物尺寸，范围 0 至 200 mm，须大于零。':'估计 '+(weight===0?'低于 0.001':weight.toFixed(3))+' ct · 密度 '+STONES[comparison].density+' g/cm³'}</p>
 <small>切型与毫米数仅用于估重。画板使用相对尺寸。色样可用于镶嵌，不能据此鉴别材质。</small>
 </details>
}
