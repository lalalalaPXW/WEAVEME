import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {object,type Part} from '../modules/garments'
import {createRow,fitRow,newRail,paths,resizeRow,rowPatch,type GemRow,type RowDraft} from './gemRow'
import {stones,type Piece,type XY,type Mount} from './goldsmith'
import {PieceArt} from './PieceArt'
import {gemLabels} from './gemLibrary'
import {Jewel} from './Jewel'
import {Workbench} from './Workbench'
import './gemBench.css'

type Props={item?:Part,selected?:Piece,row?:GemRow,urls:Record<string,string>,close:()=>void,save:(patch:ReturnType<typeof rowPatch>['patch'])=>boolean}
export function RowBench({item,selected,row,urls,close,save}:Props){
 const [a]=useState(()=>item??object('brooch','自制首饰','front0',1))
 const [d,set]=useState(()=>createRow(a,selected,row))
 const [index,focus]=useState(Math.max(0,d.stones.findIndex(b=>b.id===selected?.id)))
 const [error,warn]=useState(''),[all,whole]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 const drag=useRef<{index:number,id:number}|undefined>(undefined)
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 const result=useMemo(()=>{
  try{return rowPatch(a,d,row)}catch(e){return (e as Error).message}
 },[a,d,row])
 const out=typeof result==='string'?undefined:result
 const preview=useMemo(()=>out?{...a,...out.patch}:a,[out,a])
 function change(p:Partial<RowDraft>){warn('');set(old=>({...old,...p}))}
 function edit(fn:(b:Piece)=>Piece){change({stones:d.stones.map((b,i)=>all||i===index?fn(b):b)})}
 function mount(p:Partial<Mount>){edit(b=>({...b,mount:{...b.mount!,...p}}))}
 const current=d.stones[index],m=current.mount!,n=d.stones.length
 const [p,q,r,s]=d.curve
 const issue=error||(typeof result==='string'?result:result.error)
 const gap=out?.gap
 return createPortal(<dialog ref={dialog} className="gemBench rowBench" aria-label="曲线排石" onCancel={close}>
 <header><h2>曲线排石</h2><button onClick={close}>取消　×</button></header>
 <div className="lap"><section>
 <h3>拖动四个控制点</h3>
 <div className="cutStarts">{Object.entries(paths).map(([k,v])=><button key={k} onClick={()=>change({curve:v})}>{k}</button>)}</div>
 <svg viewBox="-56 -56 112 112" aria-label="排石曲线编辑" onPointerMove={e=>{
  const active=drag.current
  if(!active||active.id!==e.pointerId)return
  const t=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  const bound=(v:number)=>Math.min(50,Math.max(-50,Math.round(v*10)/10))
  change({curve:d.curve.map((v,i):XY=>i===active.index?[bound(t.x),bound(t.y)]:v)})
 }} onLostPointerCapture={()=>drag.current=undefined}>
 <rect x="-50" y="-50" width="100" height="100" fill="none" stroke="#d6d0c9" strokeWidth=".3"/>
 <g opacity=".32" pointerEvents="none">
 {a.photo&&a.sourceAsset&&<image href={urls[a.sourceAsset]} x="-50" y="-50" width="100" height="100"/>}
 <Jewel a={{...a,pieces:a.pieces?.filter(b=>!row?.members.includes(b.id)&&b.id!==row?.rail)}}/></g>
 {out?.rail&&<PieceArt piece={out.rail}/>}
 <path d={`M${p} C${q} ${r} ${s}`} stroke="#9a7548" strokeWidth=".48" fill="none"/>
 <path d={`M${p} L${q} M${r} L${s}`} stroke="#766b60" strokeWidth=".35" strokeDasharray="1.3 1"/>
 {out?.stones.map((b,i)=><g key={b.id} onPointerDown={()=>focus(i)} style={{cursor:'pointer'}}>
 <PieceArt piece={b}/>{(all||index===i)&&<polygon points={b.points.join(' ')} fill="none" stroke="#127260" strokeWidth=".7"/>}</g>)}
 {d.curve.map(([x,y],i)=><g key={i} data-knot={i} style={{cursor:'grab'}} onPointerDown={e=>{
  if(!e.isPrimary)return
  drag.current={id:e.pointerId,index:i}
  e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
 }}>
 <circle cx={x} cy={y} r="4.3" fill="transparent"/><circle cx={x} cy={y} r="1.95" fill={i===0||i===3?'#184c40':'white'} stroke="#184c40" strokeWidth=".5"/>
 </g>)}</svg>
 <label>排石数量 · {n}<input type="range" aria-label="排石数量" min="2" max="24" value={n} onChange={e=>{
  const count=+e.target.value;focus(Math.min(index,count-1));change(resizeRow(d,count))
 }}/></label>
 <label><input type="checkbox" checked={!!d.bySize} onChange={e=>change({bySize:e.target.checked})}/> 按石径分配间距</label>
 <label><input type="checkbox" checked={d.follow} onChange={e=>change({follow:e.target.checked})}/> 切型随曲线转动</label>
 <label><input type="checkbox" checked={!!d.rail} onChange={e=>change({rail:e.target.checked?newRail(m.metal,current.lift??3):undefined})}/> 生成金属底托</label>
 {d.rail&&<label>底托颜色 <input type="color" value={d.rail.color} onChange={e=>change({rail:{...d.rail!,color:e.target.value}})}/></label>}
 </section><section><h3>逐颗选石</h3>
 <div className="stoneNumbers">{d.stones.map((b,i)=><button key={b.id} aria-pressed={all||index===i} onClick={()=>{focus(i);whole(false)}}><i style={{background:b.color}}/>{i+1}</button>)}</div>
 <label><input type="checkbox" checked={all} onChange={e=>whole(e.target.checked)}/> 同时修改整排</label>
 <label>切型<select aria-label="排石切型" value={m.custom?'自定':m.cut} onChange={e=>mount({cut:e.target.value as Mount['cut'],custom:undefined})}>
 {m.custom&&<option disabled>自定</option>}{['圆形','菱形','水滴'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>镶法<select aria-label="排石镶法" value={m.claws} onChange={e=>mount({claws:+e.target.value as Mount['claws']})}>
 {[0,4,6,8].map(k=><option key={k} value={k}>{k?k+' 爪':'包边'}</option>)}</select></label>
 <div className="rowColors">{stones.map(([name,color])=><button key={name} title={name} aria-label={name} style={{background:color}} onClick={()=>edit(b=>({...b,color}))}/>)}</div>
 <label>JewelCraft 色样<select aria-label="排石宝石库" value={Object.values(gemLabels).find(v=>v[1]===current.color)?.[1]??''} onChange={e=>edit(b=>({...b,color:e.target.value}))}>
 <option value="" disabled>选择 18 种石色</option>{Object.entries(gemLabels).map(([id,[name,color]])=><option key={id} value={color}>{name}</option>)}</select></label>
 <label>石色 <input type="color" value={current.color} onChange={e=>edit(b=>({...b,color:e.target.value}))}/></label>
 <label>镶托色 <input type="color" value={m.metal} onChange={e=>mount({metal:e.target.value})}/></label>
 <label>相对半径 · {current.depth}<input type="range" aria-label="排石半径" min="1" max="19" step=".01" value={current.depth} onChange={e=>edit(b=>({...b,depth:+e.target.value}))}/></label>
 <label>额外旋转 · {Math.round(m.spin)}°<input type="range" min="-180" max="180" value={m.spin} onChange={e=>mount({spin:+e.target.value})}/></label>
 <button onClick={()=>change({stones:d.stones.map((b,i)=>({...b,depth:Math.max(1,Math.round(current.depth!*(1-.48*Math.abs(2*i/(n-1)-1))*100)/100)}))})}>从中间向两端渐小</button>
 </section><section><h3>整件预览</h3><div className="proofSurface">
 <Workbench tools part={preview} urls={urls} svg={svg}/>
 <svg ref={svg} width="100%" height="100%" viewBox="-52 -52 104 104">
 {a.photo&&a.sourceAsset&&<image href={urls[a.sourceAsset]} x="-50" y="-50" width="100" height="100"/>}
 <Jewel a={preview}/></svg></div>
 {out&&gap&&<><p>{d.bySize?'按石径排布':'沿弧等距'} · 平均中心距约 {(out.length/(n-1)).toFixed(2)}<br/>预计最小净距 {gap.min.toFixed(2)}</p>
 {gap.min<0&&<p className="rowAlert">第 {gap.pair[0]} 颗和{gap.pair[1]>n?'已有镶石':'第 '+gap.pair[1]+' 颗'}可能相碰，请环视检查。</p>}
 <button onClick={()=>{try{change(fitRow(d))}catch(e){warn((e as Error).message)}}}>缩小整排避让</button></>}
 <small>按白板相对单位估算，仅校核平面石腰与包边，未计镶爪和高度。避让只调整本排内部间距。应用将清空旧实测外宽。</small>
 </section></div>
 <footer><span role="status">{issue||'应用后仍可编辑整排。解除联动后可独立移动每颗宝石。'}</span>
 <button className="primary" disabled={!out||!!out.error} onClick={()=>{if(out&&!save(out.patch))warn('未应用，请检查工程状态。')}}>{row?'更新整排':'应用排石'}</button></footer>
 </dialog>,document.body)
}
