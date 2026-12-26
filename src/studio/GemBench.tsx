import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import {Jewel} from './Jewel'
import {object,type Part} from '../modules/garments'
import {reshapeWaist,cutStarts,startingCut,type GemCut} from '../contracts/gemCut'
import {stone,type Mount} from './goldsmith'
import {PieceArt} from './PieceArt'
import {Workbench} from './Workbench'
import './gemBench.css'

type Props={ring?:Part,mount:Mount,color:string,editing:boolean,close:()=>void,accept:(m:Mount)=>boolean}
const polar=(i:number,r:number)=>[Math.cos(i*Math.PI/4)*r,-Math.sin(i*Math.PI/4)*r]
const sizes=[['table','台面宽度',30,70],['crown','冠部高度',17,50],['pavilion','亭部深度',45,108]] as const
const urls={}
export function GemBench({ring,mount,color,editing,close,accept}:Props){
 const [cut,set]=useState<GemCut>(mount.custom??startingCut)
 const [error,warn]=useState('')
 const dialog=useRef<HTMLDialogElement>(null),svg=useRef<SVGSVGElement>(null)
 const [base]=useState(()=>object('brooch','自制首饰','front0',1))
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 const design={...mount,custom:cut}
 const preview=ring&&{...ring,catalogModel:{...ring.catalogModel!,recut:{size:100,...ring.catalogModel?.recut,cut:mount.cut,spin:mount.spin,custom:cut}}}
 const piece=stone(design,0,0,30,color,0)
 piece.id='sample'
 return createPortal(<dialog className="gemBench" ref={dialog} aria-label="自定宝石切型" onCancel={close}>
 <header><h2>自定宝石切型</h2><button onClick={close}>取消　×</button></header>
 <div className="lap">
 <CutControls metal={mount.metal} cut={cut} set={set} color={color} warn={warn}/>
 <section><h3>镶嵌预览</h3><div className="proofSurface">
 <Workbench tools part={preview??{...base,pieces:[piece]}} urls={urls} svg={svg}/>
 <svg ref={svg} width="100%" height="100%" viewBox="-50 -50 100 100">{preview?<Jewel a={preview}/>:<PieceArt piece={piece}/>}</svg></div>
 <p>在轮廓图拖动白点调整外形。{ring?'原镶爪不会跟着重切，请环视核对爪位和底尖。':'环视预览可检查爪位、包边和底尖。'}</p></section>
 </div>
 <footer><span role="status">{error||'仅作外观设计，尺寸与镶嵌间隙需打样核对。'}</span>
 <button onClick={()=>{set(startingCut);warn('')}}>重置切型</button>
 <button className="primary" onClick={()=>{if(!accept(design))warn(ring?'未应用，请检查当前工程状态。':'未应用。请减小半径，或将宝石移近白板中心。')}}>{ring?'应用到原主石':editing?'应用到这颗宝石':'下一步 · 选择镶位'}</button></footer>
 </dialog>,document.body)
}

export function CutControls({cut,set,color,warn,metal}:{metal:string,cut:GemCut,set:(v:GemCut)=>void,color:string,warn:(msg:string)=>void}){
 const [index,focus]=useState(2),[paired,pair]=useState(false)
 const pen=useRef<number|null>(null)
 const points=cut.radii.map((r,i)=>polar(i,r))
 function change(i:number,r:number){
  const radii=reshapeWaist(cut.radii,i,r,paired)
  set({...cut,radii})
  warn(radii[i]===Math.round(r)?'':'已停在凸轮廓的边界，先调整相邻点可继续。')
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(pen.current===null||!e.currentTarget.hasPointerCapture(e.pointerId))return
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
  const [x,y]=polar(pen.current,1)
  change(pen.current,x*pt.x+y*pt.y)
 }
 const {table,crown,pavilion}=cut
 return <>
 <section><h3>俯视轮廓</h3>
 <div className="cutStarts">{Object.entries(cutStarts).map(([label,value])=><button key={label} onClick={()=>{set(value);warn('')}}>{label}</button>)}</div>
 <svg viewBox="-154 -154 308 308" aria-label="宝石轮廓编辑" onPointerMove={move} onLostPointerCapture={()=>pen.current=null}
 onPointerUp={e=>{move(e);pen.current=null}}>
 {[50,100,135].map(v=><circle key={v} r={v} fill="none" stroke="#dcd7d0" strokeDasharray="2 3"/>)}
 {cut.radii.map((_,i)=>{const [x,y]=polar(i,135);return <line key={i} x2={x} y2={y} stroke="#ded9d2"/>})}
 <polygon points={points.join(' ')} stroke={metal} strokeWidth="3" fill={color} fillOpacity=".43"/>
 <polygon points={points.map(([x,y])=>[x*table/100,y*table/100]).join(' ')} stroke={color} fill={color} fillOpacity=".8"/>
 {points.map(([x,y],i)=><g key={i}>
 <line x1={x} y1={y} x2={x*table/100} y2={y*table/100} stroke="#fff" strokeWidth="1.6"/>
 <circle data-ray={i} cx={x} cy={y} r="7" fill={index===i?'#134f49':'white'} stroke="#134f49" strokeWidth="2" style={{cursor:'grab'}}
 onPointerDown={e=>{
  if(!e.isPrimary)return
  pen.current=i;focus(i);e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
 }}/></g>)}
 </svg>
 <label>节点 {index+1} · 半径 {cut.radii[index]}%<input aria-label="节点半径" type="range" min={45} max={135} value={cut.radii[index]} onChange={e=>change(index,+e.target.value)}/></label>
 <label><input type="checkbox" checked={paired} onChange={e=>pair(e.target.checked)}/> 同步对面的节点</label></section>
 <section><h3>侧面比例</h3>
 <svg viewBox="-120 -68 240 192" aria-label="切面侧视示意">
 <path d={`M -100 -3 L ${-table} ${-crown} H ${table} L 100 -3 V 3 L 0 ${pavilion} -100 3 Z`} stroke={color} fill={color} fillOpacity=".2"/>
 <path d={`M -100 0 H 100 M ${-table} ${-crown} L -44 0 0 ${pavilion} 44 0 ${table} ${-crown}`} stroke={color} fill="none"/>
 </svg>
 {sizes.map(([key,label,min,max])=><label key={key}>{label} · {cut[key]}%<input aria-label={label} type="range" min={min} max={max} value={cut[key]} onChange={e=>set({...cut,[key]:+e.target.value})}/></label>)}
 <small>台面按腰围宽度计，高度与深度按基准半径计。侧视图为比例示意。</small></section>
 </>
}
