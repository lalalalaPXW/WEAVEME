import {useState} from 'react'
import {bridgeRail,linkReport,restoreLinks} from './railConnections'
import type {Rail} from './rails'
export function BridgeBench({rows,label,add,replace,warn}:{rows:Rail[],label:string,add:(r:Rail)=>void,replace:(r:Rail[])=>void,warn:(s:string)=>void}){
 const [open,show]=useState(false),[start,a]=useState(0),[end,b]=useState(rows.length-1)
 const [from,at]=useState(25),[to,until]=useState(75)
 const [sag,bend]=useState(12),[kind,style]=useState<Rail['mode']>('圆线')
 const report=open?linkReport(rows,label):undefined
 const list=rows.map((row,i)=><option value={i} key={i}>路径 {i+1} · {row.mode} · {row.side}</option>)
 return <details className="railBridge" onToggle={e=>show(e.currentTarget.open)}>
 <summary>双端搭桥与连接核对</summary>
 <p>指定两处挂点。曲线随两端移动，可在画板调节弧度。</p>
 <label>起点<select aria-label="搭桥起点" value={start} onChange={e=>a(+e.target.value)}>{list}</select></label>
 <label>位置 {from}%<input aria-label="搭桥起点位置" type="range" value={from} onChange={e=>at(+e.target.value)}/></label>
 <label>终点<select aria-label="搭桥终点" value={end} onChange={e=>b(+e.target.value)}>{list}</select></label>
 <label>位置 {to}%<input aria-label="搭桥终点位置" type="range" value={to} onChange={e=>until(+e.target.value)}/></label>
 <label>垂量 {sag}<input aria-label="搭桥垂量" type="range" min="-30" max="30" value={sag} onChange={e=>bend(+e.target.value)}/></label>
 <label>形式<select aria-label="连接桥形式" value={kind} onChange={e=>style(e.target.value as Rail['mode'])}>
 {['圆线','扁带','链条'].map(k=><option key={k}>{k}</option>)}</select></label>
 <button disabled={rows.length>=12} onClick={()=>{
  try{add(bridgeRail(rows,start,from/100,end,to/100,sag,kind))}catch(e){warn((e as Error).message)}
 }}>添加双端连接桥</button>
 {report&&<>
 <p>独立起点 {report.roots} 条 · 末端挂接 {report.bridges} 条 · 实例连接杆 {report.rods} 根</p>
 {report.missing.length>0&&<><p>链节挂点缺少固定杆，涉及路径 {report.missing.map(i=>i+1).join('、')}。</p>
 <button onClick={()=>{replace(restoreLinks(rows));warn('')}}>补齐链节连接杆</button></>}
 {report.short.length>0&&<p>检查过短或折返路径 {report.short.map(i=>i+1).join('、')}。</p>}
 <small>根据挂接关系和线材中心检查，未验证实体焊接与活动间隙。</small>
 </>}
 </details>
}
