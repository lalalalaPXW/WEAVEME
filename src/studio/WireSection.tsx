import {useRef,useState,type PointerEvent} from 'react'
import {sectionError,type SectionPoint as Point} from '../contracts'
import {cutCorner} from './sectionCorner'
import type {Rail} from './rails'
type Shape=NonNullable<Rail['section']>
type Loop=keyof Shape
const path=(r:Point[])=>'M'+r.map(([x,y])=>(25*x)+' '+(-25*y)).join('L')+'Z'
function point(e:PointerEvent<SVGSVGElement>):Point{
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
 const limit=(x:number)=>Math.min(1.65,Math.max(-1.65,Math.round(x*4)/100))
 return [limit(p.x),limit(-p.y)]
}
export function WireSection({r,patch}:{r:Rail,patch:(change:Partial<Rail>)=>void}){
 const [mode,draw]=useState<Loop>(),[draft,stage]=useState<Point[]>([])
 const [hint,tell]=useState(''),drag=useRef<{k:Loop,i:number}|null>(null)
 const s=r.section,drawing=mode==='hole'&&!s?undefined:mode
 const [loop,pickLoop]=useState<Loop>('outer'),[corner,pickCorner]=useState(-1)
 const [radius,round]=useState(18),[segments,divide]=useState(3)
 const rim=loop==='hole'&&s?.hole?'hole':'outer'
 const selected=s&&corner<(s[rim]?.length??0)?corner:-1
 let trial:Shape|undefined,reason=''
 if(s&&!drawing){
  try{trial=cutCorner(s,rim,selected,radius/100,segments)}catch(e){reason=(e as Error).message}
 }
 function start(k?:Loop){stage([]);draw(k);tell('')}
 function save(next:Shape){
  const error=sectionError(next)
  if(error){tell(error);return}
  patch({section:next});start()
 }
 function begin(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary)return
  if(drawing){
   if(draft.length<24){stage([...draft,point(e)]);tell('')}
   return
  }
  const {loop,index}=(e.target as SVGElement).dataset
  if(!loop||index===undefined)return
  pickLoop(loop as Loop);pickCorner(+index)
  drag.current={k:loop as Loop,i:+index}
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(!drag.current||!s||!e.currentTarget.hasPointerCapture(e.pointerId))return
  const {k,i}=drag.current,position=point(e)
  const next={...s,[k]:s[k]!.map((p,j)=>j===i?position:p)}
  const error=sectionError(next)
  tell(error)
  if(!error)patch({section:next})
 }
 return <details data-drawing={!!drawing} className="profileTool"><summary>自由多边形与内孔{s?.hole?' · 空心':s?' · 已启用':''}</summary>
 <div className="cutStarts">
 <button aria-pressed={drawing==='outer'} onClick={()=>start('outer')}>画外轮廓</button>
 <button disabled={!s} aria-pressed={drawing==='hole'} onClick={()=>start('hole')}>画内孔</button>
 {s?.hole&&<button onClick={()=>save({outer:s.outer})}>去掉内孔</button>}
 </div>
 <svg aria-label="自由截面画板" viewBox="-50 -50 100 100" onPointerDown={begin} onPointerMove={move} onLostPointerCapture={()=>drag.current=null}>
 <path d="M-48 0H48M0 -48V48" stroke="#a6a098" strokeWidth=".35" strokeDasharray="1 2"/>
 {s&&drawing!=='outer'&&<path d={path(s.outer)+(s.hole&&drawing!=='hole'?path(s.hole):'')} fillRule="evenodd" fill={r.color??'#d8be92'} stroke="#195753" strokeWidth=".5"/>}
 {!drawing&&s&&(['outer','hole'] as const).map(k=>s[k]?.map(([x,y],i)=><circle data-loop={k} data-index={i} key={k+i} cx={25*x} cy={-25*y} r="2.2" stroke="#175853" strokeWidth=".55" fill={k==='hole'?'#ecad73':'white'}/>))}
 {trial&&<path pointerEvents="none" d={path(trial[rim]!)} fill="none" stroke="#116f6b" strokeWidth=".8" strokeDasharray="1.7 1"/>}
 {drawing&&!!draft.length&&<><polyline points={draft.map(([x,y])=>[25*x,-25*y]).join(' ')} stroke="#185852" strokeWidth=".65" fill="none"/>
 {draft.map(([x,y],i)=><circle key={i} cx={25*x} cy={-25*y} r="1.4" fill="#185852"/>)}</>}
 </svg>
 {drawing?<div className="cutStarts">
 <button disabled={draft.length<3} onClick={()=>save(drawing==='outer'?{outer:draft}:{outer:s!.outer,hole:draft})}>闭合{drawing==='outer'?'外轮廓':'内孔'} · {draft.length}</button>
 <button disabled={!draft.length} onClick={()=>stage(draft.slice(0,-1))}>退一点</button>
 <button onClick={()=>start()}>取消绘制</button></div>:s&&<button onClick={()=>{patch({section:undefined});start()}}>返回径向截面</button>}
 {!drawing&&s&&<div className="sectionCorners">
  <div className="cutStarts"><b>截面倒角</b>
   <select aria-label="处理轮廓" value={rim} onChange={e=>{pickLoop(e.target.value as Loop);pickCorner(-1)}}>
    <option value="outer">外轮廓</option>{s.hole&&<option value="hole">内孔</option>}
   </select>
   <select aria-label="处理角点" value={selected} onChange={e=>pickCorner(+e.target.value)}>
    <option value={-1}>全部角点</option>{s[rim]!.map((_,i)=><option key={i} value={i}>角点 {i+1}</option>)}
   </select>
  </div>
  <label>圆角半径<input aria-label="圆角半径" type="range" min={3} max={85} value={radius} onChange={e=>round(+e.target.value)}/>{radius}%</label>
  <label>圆弧分段<input aria-label="圆弧分段" type="range" min={1} max={8} value={segments} onChange={e=>divide(+e.target.value)}/>{segments}</label>
  <small>{reason||'虚线预览。半径按线半径计，1 段为直切。确认后仍可拖动各点。'}</small>
  <button disabled={!trial} onClick={()=>{if(trial){save(trial);pickCorner(-1)}}}>{segments===1?'直切倒角':'生成圆角'}</button>
 </div>}
 <small role="status">{hint||(drawing?'依次点 3 至 24 个角点。重画外轮廓会同时替换原内孔。':'可画凹形或空心截面。拖点修改，扭转沿用原设置。扁带会压扁截面。')}</small>
 </details>
}
