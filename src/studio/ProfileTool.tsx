import {useRef,useState,type PointerEvent} from 'react'
import {addStation,type Station} from './loft'
import {WireSection} from './WireSection'
import {braidDefaults,type Rail,type Braid} from './rails'
type Target='profile'|'endProfile'|'motif'
const standard=Array<number>(16).fill(1)
export function ProfileTool({r,patch,slot,select}:{r:Rail,slot:number,select:(n:number)=>void,patch:(values:Partial<Rail>)=>void}){
 const [end,choose]=useState(false),[i,pick]=useState(0),[paired,pair]=useState(false)
 const drag=useRef<number|null>(null)
 const links=r.mode==='链条',beads=r.mode==='串珠'
 const braid=r.braid
 function weave(change:Partial<Braid>){patch({braid:{...braidDefaults,...braid,...change}})}
 const mid=!links&&!beads?r.loft?.[slot]:undefined
 function update(change:Partial<Station>){
  if(change.at&&mid){
   const step=change.at>mid.at?1:-1
   while((r.closed&&change.at===50)||r.loft!.some((s,k)=>k!==slot&&s.at===change.at))change.at+=step
   if(change.at<1||change.at>99)return
  }
  patch({loft:r.loft!.map((s,k)=>k===slot?{...s,...change}:s)})
 }
 const key:Target=links?'motif':end?'endProfile':'profile'
 const rays=mid?.rays??r[key]??(end&&!links?r.profile:undefined)??standard
 const points=rays.map((v,j)=>[v*26*Math.cos(j*Math.PI/8),-v*26*Math.sin(j*Math.PI/8)])
 function set(index:number,value:number){
  const next=rays.map((old,j)=>j===index||paired&&j===(index+8)%16?value:old)
  if(mid)update({rays:next});else patch({[key]:next})
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(drag.current===null||!e.currentTarget.hasPointerCapture(e.pointerId))return
  const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  const angle=drag.current*Math.PI/8
  set(drag.current,Math.max(.25,Math.min(1.65,Math.round((v.x*Math.cos(angle)-v.y*Math.sin(angle))*100/26)/100)))
 }
 return <>
 {!links&&!beads&&<WireSection r={r} patch={patch}/>}
 {!beads&&<details className="profileTool"><summary>{links?'自绘链节轮廓':'自绘截面与扭转'}</summary>
 {!links&&<>
 <div className="cutStarts">
 <button disabled={r.loft?.length===8} onClick={()=>{const loft=addStation(r);patch({loft});select(loft.length-1)}}>＋ 放样截面</button>
 {r.loft?.map((s,k)=><button aria-pressed={slot===k} key={k} onClick={()=>select(k)}>截面 {k+1} · {s.at}%</button>)}
 </div>
 {mid&&<>
 {([['at','截面位置',1,99,'%'],['gain','截面大小',20,250,'%'],['aspect','截面纵向比例',20,200,'%'],['turn','截面转角',-180,180,'°']] as const).map(([prop,title,min,max,unit])=>{
  const mult=prop==='gain'||prop==='aspect'?100:1
  const val=Math.round(mid[prop]*mult)
  return <label key={prop}>{title} · {val}{unit}<input aria-label={title} type="range" value={val} min={min} max={max} onChange={e=>update({[prop]:+e.target.value/mult})}/></label>
 })}
 <button onClick={()=>{const rest=r.loft!.filter((_,k)=>k!==slot);select(-1);patch({loft:rest.length?rest:undefined})}}>移除当前截面</button>
 </>}
 <small>按路径长度最多增加 8 个截面。闭环 50% 是半程截面。空心轮廓的内外壁一起变形。</small>
 </>}
 {!links&&r.section?<p>已沿路径使用自绘多边形，切换到径向截面可编辑起点和末端。</p>:<>
 {!links&&<div className="cutStarts">
 <button aria-pressed={!mid&&!end} onClick={()=>{select(-1);choose(false)}}>起点截面</button>
 <button aria-pressed={!mid&&end} onClick={()=>{select(-1);choose(true)}}>{r.closed?'半程截面':'终点截面'}</button></div>}
 <svg viewBox="-50 -50 100 100" aria-label="截面画板" onPointerDown={e=>{
  const n=(e.target as SVGElement).dataset.rayIndex
  if(!e.isPrimary||n===undefined)return
  pick(+n);drag.current=+n;e.currentTarget.setPointerCapture(e.pointerId)
 }} onPointerMove={move} onLostPointerCapture={()=>{drag.current=null}}>
 <circle r="26" fill="none" stroke="#afa89d" strokeWidth=".4" strokeDasharray="2 2"/>
 <polygon points={points.join(' ')} stroke="#185852" strokeWidth=".6" fill={links?'none':r.color??'#d8be92'}/>
 {points.map(([x,y],j)=><circle data-ray-index={j} key={j} cx={x} cy={y} r="2.4" fill={j===i?'#185852':'white'} stroke="#185852" strokeWidth=".55"/>)}
 </svg>
 <small>{links?'拖动轮廓点，整条链同步改变。请复核穿环间隙。':'拖动圆点改变截面。各截面之间沿路径渐变，闭环会逐渐回到起点。'}</small>
 <label>轮廓点 {i+1} · {Math.round(rays[i]*100)}%<input type="range" min="25" max="165" value={Math.round(rays[i]*100)} aria-label="轮廓半径" onChange={e=>set(i,+e.target.value/100)}/></label>
 <label><input type="checkbox" checked={paired} onChange={e=>pair(e.target.checked)}/> 同步对面点</label>
 <button onClick={()=>mid?update({rays:standard}):patch({[key]:undefined})}>{!mid&&key==='endProfile'?'跟随起点':'复原轮廓'}</button>
 </>}
 {!links&&<label>扭转 {r.turns??0} 圈<input type="range" aria-label="扭转圈数" min="-4" max="4" value={r.turns??0} onChange={e=>patch({turns:+e.target.value})}/></label>}
 </details>}
 {!beads&&!links&&<details><summary>多股编织{braid?' · '+braid.strands+' 股'+braid.style:''}</summary>
 <div className="cutStarts">
 <button aria-pressed={!braid} onClick={()=>patch({braid:undefined})}>单股</button>
 <button aria-pressed={braid?.style==='绞线'} onClick={()=>weave({style:'绞线'})}>绞线</button>
 <button aria-pressed={braid?.style==='平编'} onClick={()=>weave({style:'平编',strands:3})}>三股平编</button>
 </div>
 {braid&&<>
 {braid.style==='绞线'&&<label>股数 · {braid.strands}<input type="range" aria-label="股数" min="2" max="6" value={braid.strands} onChange={e=>weave({strands:+e.target.value})}/></label>}
 <label>编织周期 · {braid.cycles}<input type="range" aria-label="编织周期" min="1" max="18" value={braid.cycles} onChange={e=>weave({cycles:+e.target.value})}/></label>
 <label>股间距 · {Math.round(braid.spacing*100)}%<input type="range" aria-label="股间距" min="65" max="180" value={Math.round(braid.spacing*100)} onChange={e=>weave({spacing:+e.target.value/100})}/></label>
 <label>编织面转角 · {braid.phase}°<input type="range" aria-label="编织面转角" min="-180" max="180" value={braid.phase} onChange={e=>weave({phase:+e.target.value})}/></label>
 <label><input type="checkbox" checked={braid.reverse} onChange={e=>weave({reverse:e.target.checked})}/> 反向编织</label>
 <p>用循环配色给各股分色。截面与宽度会同步作用于各股。急弯或过密处请转动预览检查穿插。</p>
 </>}
 </details>}
 {(links||beads||braid)&&<details><summary>循环配色</summary>
 <small>从本段主色开始，按顺序重复。最多再加八色。</small>
 <div className="railRow">{r.repeatColors?.map((color,j)=><input key={j} type="color" aria-label={'循环色 '+(j+1)} value={color} onChange={e=>patch({repeatColors:r.repeatColors!.map((c,k)=>j===k?e.target.value:c)})}/>)}</div>
 <div className="cutStarts"><button disabled={r.repeatColors?.length===8} onClick={()=>patch({repeatColors:[...r.repeatColors??[],'#578580']})}>加一色</button>
 <button disabled={!r.repeatColors} onClick={()=>patch({repeatColors:r.repeatColors!.length===1?undefined:r.repeatColors!.slice(0,-1)})}>移除末色</button></div>
 </details>}</>
}
