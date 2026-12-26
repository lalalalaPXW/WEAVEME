import {deltaE2000,hexToOklch,mapToSrgb,type OKLCH} from '../modules/color'
import './colorProof.css'

export type Trial={value:string,channels?:OKLCH,original?:boolean}
export function resolveTrial(trial:Trial){
 if(trial.channels)return mapToSrgb(trial.channels)
 const value=trial.value.trim()
 if(/^#?[a-f0-9]{6}$/i.test(value))return {hex:'#'+value.replace('#','').toUpperCase(),warning:null}
}

type Props={base:string,trial:Trial,set:(t?:Trial)=>void,targets:string,issue:string,apply:()=>void,changed:boolean}
export function ColorProof({base,trial,set,targets,issue,apply,changed}:Props){
 const mapped=resolveTrial(trial),hex=mapped?.hex??base
 const values=trial.channels??hexToOklch(hex)
 const rows=[['l','明度',1,.001],['c','彩度',.4,.001],['h','色相',360,1]] as const
 return <div className="proofColors">
 <div className="pair">{[base,hex].map((color,i)=><button key={i} disabled={!mapped||!!issue} aria-pressed={i===Number(!trial.original)} onClick={()=>set({...trial,original:i===0})}>
 <span style={{background:color}}/>{i?'试色':'原色'}　{color.toUpperCase()}</button>)}</div>
 <div className="row"><small>ΔE₀₀　{mapped?deltaE2000(base,hex).toFixed(2):'—'}</small>
 <input aria-label="候选颜色" type="color" value={hex} onChange={e=>set({value:e.target.value})}/>
 <input aria-label="候选色值" value={trial.channels?hex:trial.value} maxLength={7} onChange={e=>set({value:e.target.value})}/></div>
 <div className="channels">{rows.map(([key,label,max,step])=><label key={key}>{label}
 <input type="range" aria-label={label} min={0} max={max} step={step} value={values[key]} onChange={e=>set({value:hex,channels:{...values,[key]:+e.target.value}})}/>
 <small>{key==='l'?(values.l*100).toFixed(1)+'%':key==='c'?values.c.toFixed(3):Math.round(values.h)+'°'}</small></label>)}</div>
 {mapped?.warning&&<small>超出 sRGB 色域，已降低彩度。应用时使用上方色值。</small>}
 <p role="status">{!mapped?'请输入六位 HEX 色值。':issue||(trial.original?'查看原色，点「试色」返回。':(changed?'预览中 · ':'')+targets)}</p>
 <div className="row"><button className="primary" disabled={!mapped||!!issue||!changed||trial.original} onClick={apply}>应用配色</button>
 <button onClick={()=>set()}>重置</button></div>
 </div>
}