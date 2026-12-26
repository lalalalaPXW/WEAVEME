import {useMemo,useState} from 'react'
import {fringeStyles,garmentChoices,type Batch,type Project} from '../contracts'
import {guest,staticSite} from '../guest'
import type {GarmentPlan} from './garmentAgent'
import {restylePlan,type StitchChoice} from './refitPlan'
import {BlenderDesk} from './BlenderDesk'
import {Canvas} from './Canvas'
import {RunwayProof} from './RunwayProof'
import './couture.css'

const sample:GarmentPlan={shape:'裹身长衣',lapel:'绒领',fabric:'粗花呢',trim:'流苏',direction:'偏左',volume:'收身',length:'长',
 base:'#91968f',lining:'#819c8b',accent:'#efe5d0',seed:19424,drop:.146,slope:.144,sites:['袖','摆'],sash:true}
const dimensions={shape:'轮廓',length:'衣长',volume:'摆量',direction:'倾向',lapel:'领型',fabric:'面料',trim:'饰边'} as const
type Props={p:Project,urls:Record<string,string>,preview:(ops:Batch['operations'])=>Project,apply:(ops:Batch['operations'])=>boolean}
export function HandCouture({p,urls,preview,apply}:Props){
 const initial=p.template.couture??sample
 const [history,record]=useState<GarmentPlan[]>([initial])
 const plan=history[history.length-1]
 const [back,turn]=useState(false),[proof,render]=useState<GarmentPlan>()
 const [error,warn]=useState('')
 const [keep,retain]=useState(!!p.template.couture)
 const [stitch,pair]=useState<StitchChoice>('沿用')
 const sleeves=plan.shape==='裹身长衣'||plan.shape==='短外套'
 const draft=useMemo<Partial<ReturnType<typeof restylePlan>>&{after?:Project,message?:string}>(()=>{
  try{
   const work=restylePlan(p,plan,keep,sleeves?stitch:'沿用')
   return {...work,after:preview(work.ops)}
  }catch(e){return {message:(e as Error).message}}
 },[p,plan,preview,keep,sleeves,stitch])
 function update(change:Partial<GarmentPlan>){
  const next={...plan,...change}
  if(next.shape==='单肩礼裙'||next.shape==='披风')next.sites=next.sites.filter(s=>s!=='袖')
  if(!next.sash||next.shape==='披风')next.sites=next.sites.filter(s=>s!=='腰')
  if(!next.sites.length){
   if(next.trim==='流苏')next.trim='无'
   next.sites=['摆']
  }
  record([...history.slice(-59),next]);warn('')
 }
 function write(){if(!draft.ops||!apply(draft.ops))warn('无法写入，请检查衣片是否锁定或版本已更新。')}
 const sites=['肩','袖','腰','摆'].filter(v=>v==='袖'?!['单肩礼裙','披风'].includes(plan.shape):v!=='腰'||(plan.sash&&plan.shape!=='披风'))
 return <div className="couture">
  <div className="coutureBoard">
   <div><b>{plan.shape}</b>　<span>{draft.after?.drapes?.length??0} 个可编辑叠层</span>
    <button onClick={()=>turn(!back)}>{back?'看正面':'看背面'}</button></div>
   <div className="coutureStage">
    {draft.after?<Canvas p={draft.after} urls={urls} side={back?'back':'front'} zoom={100} clean selected="" select={()=>{}} move={()=>{}}/>:<p role="alert">{draft.message}</p>}
    {proof===plan&&<RunwayProof key={JSON.stringify(plan)} plan={plan}/>}
   </div>
   <div className="coutureActions">
    {!guest&&!staticSite&&<button className="primary" onClick={()=>render(proof===plan?undefined:plan)}>{proof===plan?'收起概念图':'渲染立裁概念图'}</button>}
    {draft.after&&<BlenderDesk p={draft.after} urls={urls} label="渲染原稿网格"/>}
   </div>
  </div>
  <div className="coutureOptions">
   <div className="coutureTitle"><b>立裁参数</b><button disabled={history.length===1} onClick={()=>{record(history.slice(0,-1));warn('')}}>撤回一步</button><button onClick={()=>{record([...history.slice(-59),initial]);warn('')}}>复原</button></div>
   {sleeves&&<div className="coutureField"><small>肩袖侧缝</small><div>{(['沿用','缝合','留开'] as const).map(v=><button key={v} aria-pressed={stitch===v} onClick={()=>pair(v)}>{v}</button>)}</div></div>}
   {p.template.couture&&<label><input type="checkbox" checked={keep} onChange={e=>retain(e.target.checked)}/>同款保留局部修改和手绘层</label>}
   {(Object.keys(dimensions) as (keyof typeof dimensions)[]).map(k=><div key={k} className="coutureField">
    <small>{dimensions[k]}</small>
    <div>{garmentChoices.shape[k].options.map(v=><button key={v} aria-pressed={v===plan[k]} onClick={()=>update({[k]:v})}>{v}</button>)}</div>
   </div>)}
   <label>斜摆<input type="range" aria-label="斜摆" min="0" max="144" step="1" disabled={plan.direction==='居中'} value={plan.slope*1000} onChange={e=>update({slope:+e.target.value/1000})}/>{plan.direction==='居中'?0:(plan.slope*100).toFixed(1)}%</label>
   {plan.shape!=='披风'&&<label><input type="checkbox" checked={plan.sash} onChange={e=>update({sash:e.target.checked})}/>斜褶腰带</label>}
   <div className="coutureField"><small>披肩</small><div>
    {(['无','左','右','双'] as const).map(value=><button key={value} aria-pressed={(plan.shawlSide??'无')===value}
     onClick={()=>update(value==='无'?{shawlSide:undefined,shawlDrop:undefined}:{shawlSide:value})}>{value==='无'?'无披肩':value+'侧披肩'}</button>)}
   </div></div>
   {plan.shawlSide&&<label>披肩垂长<input aria-label="披肩垂长" type="range" min="80" max="240" value={(plan.shawlDrop??.168)*1000} onChange={e=>update({shawlDrop:+e.target.value/1000})}/>{((plan.shawlDrop??.168)*100).toFixed(1)}%</label>}
   {plan.trim==='流苏'&&<>
    <div className="coutureField"><small>穗型</small><div>{fringeStyles.map(fringeStyle=><button key={fringeStyle} aria-pressed={(plan.fringeStyle??'散穗')===fringeStyle} onClick={()=>update({fringeStyle})}>{fringeStyle}</button>)}</div></div>
    <div className="coutureField"><small>穗位</small><div>{sites.map(site=><button key={site} aria-pressed={plan.sites.includes(site)} disabled={plan.sites.length===1&&plan.sites.includes(site)} onClick={()=>update({sites:plan.sites.includes(site)?plan.sites.filter(s=>s!==site):[...plan.sites,site]})}>{site}</button>)}</div></div>
    {(['shoulderSide','cuffSide'] as const).map(key=>{
     const shoulder=key==='shoulderSide'
     if(!plan.sites.includes(shoulder?'肩':'袖')||shoulder&&plan.shape==='单肩礼裙')return null
     const value=plan[key]??(shoulder?'随款':'双')
     return <div className="coutureField" key={key}><small>{shoulder?'肩穗':'袖穗'}</small><div>
      {shoulder&&<button aria-pressed={value==='随款'} onClick={()=>update({shoulderSide:undefined})}>随衣身</button>}
      {(['左','右','双'] as const).map(side=><button key={side} aria-pressed={side===value} onClick={()=>update({[key]:side})}>{side}{shoulder?'肩':'袖口'}</button>)}
     </div></div>
    })}
    <label>穗长<input type="range" aria-label="穗长" min="20" max="200" value={plan.drop*1000} onChange={e=>update({drop:+e.target.value/1000})}/>{(plan.drop*100).toFixed(1)}%</label>
   </>}
   <div className="coutureColors">
    {(['base','lining','accent'] as const).map((k,i)=><label key={k}><input type="color" value={plan[k]} onChange={e=>update({[k]:e.target.value})}/>{['衣身','里襟','领饰'][i]}</label>)}
    <button onClick={()=>update({seed:(plan.seed+7919)%65536})}>换纹理</button>
   </div>
   <p>{p.template.couture?'已载入上次立裁参数。':''}{draft.notes?.join('')}{keep&&draft.after&&!draft.restored?'轮廓或结构已变。请撤回修改，或取消勾选保留局部修改后重新生成。':''}{guest?'':'概念图只使用立裁参数。'}</p>
   {error&&<p role="alert">{error}</p>}
   <button className="primary" disabled={!draft.ops||keep&&!draft.restored} onClick={write}>应用立裁方案</button>
  </div>
 </div>
}
