import {useMemo,useState} from 'react'
import type {Project} from '../contracts'
import {type XY} from './drafting'
import {gradeFiles,gradeColors,defaultGrade,gradeSeries,seamRisk} from './grading'
import {download} from './media'
import {zipSync} from 'fflate'
type T=Project['template']
export function GradePanel({t,at,apply,rear,locate}:{t:T,at:XY,apply:(next:T)=>void,rear:boolean,locate:(i:number,j:number,back:boolean)=>void}){
 const [open,show]=useState(false),[rule,set]=useState(t.grading??defaultGrade)
 const [pos,pick]=useState(2)
 const pin=rule.points.find(p=>p.at.join()===at.join())
 const [dx,x]=useState('0'),[dy,y]=useState('0')
 const result=useMemo(()=>{
  if(!open)return
  try{return {sizes:gradeSeries(t,rule)}}catch(e){return {error:(e as Error).message}}
 },[open,t,rule])
 const seams=useMemo(()=>open?seamRisk(t):[],[open,t])
 const sizes=result?.sizes
 if(t.assembly)return null
 const remove=()=>rule.points.filter(p=>p!==pin)
 return <details className="markerPlan" onToggle={e=>show(e.currentTarget.open)}>
 <summary>分码放码与缝长检查</summary>
 {!!seams.length&&<><p>原稿缝长差 · 点左侧裁片定位</p>
 {seams.slice(0,3).map(({row,gap},n)=><button key={n} onClick={()=>{
  locate(+row[1].split(' ').at(-1)!-1,+row[2]-1,row[1].startsWith('背'))
 }}>{row[1]} 边 {row[2]} ↔ {row[4]} 边 {row[5]} · {gap} {t.referenceMm?'mm':'画板单位'}</button>)}
 <small>按长度差排序。差量缝可能有意留出吃势。</small></>}
 {!t.referenceMm?<p>先在「缝份与排料」填入画板宽高和排料参数，记入剪裁草稿。</p>:<>
 <p>M 为原稿。每档毫米差作用于全部裁片的包围框，横向以中心为基准，纵向固定顶边。示意码需另核对量体数据。</p>
 <div className="markerFields">{(['width','height'] as const).map((k,i)=><label key={k}>{i?'纵向档差':'横向档差'}
 <input type="number" aria-label={i?'纵向档差':'横向档差'} min={0} max={150} value={rule[k]} onChange={e=>set({...rule,[k]:Number(e.target.value)})}/></label>)}</div>
 {sizes&&<>
 <svg aria-label="三码套叠" viewBox="-.02 -.02 1.04 1.04" style={{width:'100%',maxHeight:240,background:'#f6f4f0'}}>
 {sizes.map(({size,pattern},i)=>(rear&&pattern.backPanels?pattern.backPanels:pattern).sections!.map((r,j)=>
 <polygon key={size+j} points={r.join(' ')} fill="none" stroke={gradeColors[i]} strokeWidth={i===pos?.005:.0027}/>))}
 <circle cx={at[0]} cy={at[1]} r=".015" fill="#ae5115"/>
 </svg>
 <div className="paperTools">{sizes.map(({size},i)=><button key={size} aria-pressed={pos===i} onClick={()=>pick(i)} style={{borderBottom:'3px solid '+gradeColors[i]}}>{size}</button>)}</div>
 <p>{sizes[pos].size} · {+sizes[pos].width.toFixed(1)} × {+sizes[pos].height.toFixed(1)} mm · 最大缝长差 {sizes[pos].seams[0]?.gap??0} mm</p></>}
 <details><summary>当前节点独立档差 · 已设 {rule.points.length} 点</summary>
 <small>在左图选择节点。重合坐标一起移动，向右和向下为正。{pin?'当前为 '+pin.dx+' / '+pin.dy+' mm':'当前随整体'}</small>
 <div className="markerFields">{[dx,dy].map((v,i)=><label key={i}>{i?'节点 Y':'节点 X'}<input type="number" aria-label={i?'节点 Y 档差':'节点 X 档差'} value={v} onChange={e=>(i?y:x)(e.target.value)}/></label>)}</div>
 <button disabled={!dx||!dy||Math.abs(+dx)>100||Math.abs(+dy)>100||remove().length>=128} onClick={()=>set({...rule,points:[...remove(),{at,dx:+dx,dy:+dy}]})}>设置该点</button>
 <button disabled={!pin} onClick={()=>set({...rule,points:remove()})}>该点随整体</button>
 <button onClick={()=>set({...rule,points:[]})}>清除局部档差</button></details>
 {result?.error&&<p role="alert">{result.error}</p>}
 {sizes&&<div className="paperTools">
 <button onClick={()=>apply({...t,grading:rule})}>保存分码到剪裁草稿</button>
 <button disabled={pos===1} onClick={()=>apply(sizes[pos].pattern)}>将 {sizes[pos].size} 作为新底稿</button>
 <button onClick={()=>download(new Blob([new Uint8Array(zipSync(gradeFiles({...t,grading:rule})))]),'三码复核.zip')}>下载三码 DXF 与对码表</button>
 </div>}
 <small>新底稿取消原分码，保留画板尺寸。完成后点「应用自由剪裁」。</small>
 </>}
 {t.grading&&<button onClick={()=>apply({...t,grading:undefined})}>移除分码</button>}
 </details>
}
