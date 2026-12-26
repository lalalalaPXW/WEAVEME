import {useEffect,useState} from 'react'
import {loadLocal} from '../modules/project-delivery'
import {cuts} from '../modules/garments'
import type {Project} from '../contracts'

type RecordData=NonNullable<Awaited<ReturnType<typeof loadLocal>>>
export const dateLabel=(stamp:number)=>stamp?new Date(stamp).toLocaleString('zh-CN',{hour12:false}):'早期存档 · 时间未知'

function Summary({p,other}:{p:Project,other:Project}){
 const c=p.costs
 return <article>
  <h3>{p.name} · 修订 {p.revision}</h3>
  <p>{cuts[Number(p.template.id.slice(3))]} · {p.parts.length} 层 · {p.assets.length} 件素材</p>
  <p>{c?c.fabric+' / '+c.process+' · '+c.count+' 件，单价（成衣 / 印花 / 首饰）'+[c.shirt,c.printing,c.pin].map(x=>x?'¥'+x:'待报价').join(' / ')+'，打样 '+(c.setup?'¥'+c.setup:'待报价'):'尚未设置预算'}</p>
  {p.parts.map(t=>{
   const match=other.parts.find(x=>x.id===t.id)
   if(JSON.stringify(t)===JSON.stringify(match))return null
   return <div key={t.id} style={{borderTop:'1px solid #ddd',padding:'10px 0'}}>
    <b>{match?'变更':'此稿独有'} · {t.label}</b> {t.locked?'锁定':''} {t.visible?'':'隐藏'}
    <div><span style={{color:t.color}}>■</span> {t.color} {t.widthMm?.value} {t.widthMm?'mm':''}</div>
    {t.kind!=='fabric'&&<small>{t.regionId.startsWith('back')?'背面':'正面'} · 位置 {t.anchorXY.map(n=>(100*n).toFixed(1)+'%').join(' / ')} · 宽 {(100*t.sizeXY[0]).toFixed(1)}% · {t.rotationDeg}°</small>}
    {t.pieces?.map(x=><div key={x.id}><span style={{color:x.color}}>◆</span> {x.material} {x.color} · 光泽 {x.gloss} · 阴影 {x.shadow} · {x.points.length} 节点</div>)}
   </div>
  })}
 </article>
}

export function Versions({latest,restore}:{latest:RecordData,restore:(d:RecordData)=>void}){
 const [stamp,select]=useState(latest.history[0])
 const [old,set]=useState<RecordData>()
 const [error,fail]=useState(false)
 useEffect(()=>{
  if(stamp===undefined)return
  let live=true
  loadLocal(latest.project.id,stamp).then(d=>{if(live){set(d);fail(!d)}},()=>{if(live)fail(true)})
  return ()=>{live=false}
 },[latest,stamp])
 if(!latest.history.length)return <p>还没有历史版本。下一次保存修改后，可在这里对比。</p>
 return <>
 <p>保留最近 10 个旧版本。下方列出有变化的图层。恢复会另存副本，当前工程保持打开。</p>
 <div className="row"><select aria-label="选择历史版本" value={stamp} onChange={e=>{set(undefined);fail(false);select(Number(e.target.value))}}>
 {latest.history.map((t,i)=><option key={t} value={t}>{i+1} · {dateLabel(t)}</option>)}</select>
 <button className="primary" disabled={!old} onClick={()=>old&&restore(old)}>恢复为独立副本</button></div>
 {old?<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:24,overflowWrap:'anywhere',marginTop:24}}>
 <div>历史稿 · {dateLabel(stamp)}<Summary p={old.project} other={latest.project}/></div>
 <div>最新存档 · {dateLabel(latest.savedAt)}<Summary p={latest.project} other={old.project}/></div>
 </div>:<p>{error?'此版本已过期或损坏，请选择其他版本。':'正在校验历史稿…'}</p>}
 </>
}
