import {useReducer,useState} from 'react'
import type {Project} from '../contracts'
import {cuts} from '../modules/garments'
import {Canvas} from './Canvas'
import {PinView} from './Jewel'
import {initialViewport,viewport} from './PreviewViewportStore'

type Props={accept?:(index:number)=>void,p:Project,urls:Record<string,string>,base?:Project,pin:()=>void,close:()=>void}
export function Preview({accept,p,base,pin,close,urls}:Props){
 const [s,set]=useReducer(viewport,accept?{...initialViewport,layout:'双屏'}:initialViewport)
 const [index,choose]=useState(0)
 const pins=p.parts.filter(t=>t.kind==='brooch'&&t.visible)
 function render(q:Project,label:string){
  const t=q.parts.find(t=>t.kind==='brooch'&&t.visible&&t.id===pins[index]?.id)
  const shown=s.jewels?q:{...q,parts:q.parts.filter(t=>t.kind!=='brooch')}
  return <div className="vPanel">
   {s.view==='首饰微距'?t?<div className="proofSurface" style={{width:s.zoom+'%',height:s.zoom+'%',flexShrink:0}}><PinView pin={t} urls={urls}/></div>:<p>该稿没有对应的可见首饰</p>:
    (s.view==='正背面'?['front','back']:[s.view==='正面'?'front':'back']).map(side=><div key={side} style={{flex:1,height:'100%',display:'flex',alignItems:'center',justifyContent:'center',minWidth:0}}>
    <div className="proofSurface" style={{flexShrink:0,width:s.zoom+'%',height:s.zoom+'%'}}>
    <Canvas lit p={shown} side={side} selected="" urls={urls} clean zoom={100} select={()=>{}} move={()=>{}}/></div></div>)}
   {!s.clean&&s.hud&&<div className="vHud">{label} · R{q.revision}　{cuts[Number(q.template.id.slice(3))]}　sRGB {q.parts[0].color}　{t&&s.view==='首饰微距'?t.label+' · '+(t.widthMm?(t.widthMm.status==='confirmed'?'已确认':'估算')+t.widthMm.value+' mm':'宽度待确认'):'屏幕比例 '+s.zoom+'%'}</div>}
  </div>
 }
 return <div className="vPage" role="dialog" aria-label="只读预览">
 {!s.clean&&<div className="row"><button onClick={close}>← 返回编辑</button>
 <div>{(['正面','背面','正背面','首饰微距'] as const).map(view=><button className={s.view===view?'sel':''} key={view} onClick={()=>set({view})}>{view}</button>)}</div>
 {s.view==='首饰微距'?<select aria-label="选择首饰" value={index} onChange={e=>choose(+e.target.value)}>{pins.map((t,i)=><option value={i} key={t.id}>{t.label}</option>)}</select>:<button onClick={()=>set({jewels:!s.jewels})}>{s.jewels?'隐藏首饰':'显示首饰'}</button>}
 <button onClick={()=>set({hud:!s.hud})}>参数 HUD</button>
 <button onClick={()=>set({clean:true})}>纯净模式</button></div>}
 <div className={'vStage '+(s.layout==='卷帘'?'curtain':'')} onClick={()=>s.clean&&set({clean:false})}>
 {base&&s.layout!=='当前稿'&&render(base,'A')}
 <div style={{flex:1,minWidth:0,clipPath:s.layout==='卷帘'?'inset(0 0 0 '+s.split+'%)':'none'}}>{render(p,'B')}</div>
 {s.layout==='卷帘'&&!s.clean&&<div style={{position:'absolute',left:s.split+'%',height:'100%',borderLeft:'1px solid #806c51'}}/>}
 </div>
 {!s.clean&&<div className="row"> {accept?<div><button onClick={()=>accept(0)}>确认方案 A</button><button onClick={()=>accept(1)}>确认方案 B</button></div>:<button onClick={pin}>{base?'更新 A 快照':'固定当前稿为 A'}</button>}
 <small>{accept?'A 深色同调 / B 浅色撞领 · 确认后可撤销':base?'A · R'+base.revision+'　/　B · R'+p.revision:'固定 A 后返回编辑，再打开预览对比 · 仅本次工程会话'}　点击画面退出纯净模式</small>
 <div>{(['当前稿','双屏','卷帘'] as const).filter(l=>!accept||l!=='当前稿').map(layout=><button key={layout} disabled={!base&&layout!=='当前稿'} className={s.layout===layout?'sel':''} onClick={()=>set({layout})}>{layout}</button>)}</div>
 {s.layout==='卷帘'&&<input style={{width:140}} type="range" aria-label="卷帘位置" value={s.split} onChange={e=>set({split:+e.target.value})}/>}
 <input style={{width:120}} aria-label="同步缩放" type="range" min="55" max="165" value={s.zoom} onChange={e=>set({zoom:+e.target.value})}/></div>}
 </div>
}
