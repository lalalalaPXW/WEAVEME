import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {surface,type Product} from './TryImage'
import {mixFabric} from './garmentMix'

type Props={item:Product,variant:Product,done:(c:HTMLCanvasElement)=>void,close:()=>void}
const side=960
export function GarmentMix({item,variant,done,close}:Props){
 const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [brush,size]=useState(9),[protect,choose]=useState(true),[undoable,mark]=useState(false)
 const last=useRef<[number,number]|null>(null)
 const [mask]=useState(()=>surface()),history=useRef<ImageData[]>([])
 const [sources]=useState(()=>[item,variant].map(v=>v.image.getContext('2d')!.getImageData(0,0,side,side).data))
 function paint(){
  const g=canvas.current!.getContext('2d')!,out=g.createImageData(side,side)
  mixFabric(sources[0],sources[1],mask.getImageData(0,0,side,side).data,out.data)
  g.putImageData(out,0,0)
 }
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  canvas.current!.getContext('2d')!.drawImage(variant.image,0,0)
  return ()=>el.close()
 },[variant])
 function remember(){
  history.current.push(mask.getImageData(0,0,side,side))
  if(history.current.length>6)history.current.shift()
  mark(true)
 }
 function preset(mode:'original'|'diagonal'|'redraw'){
  remember()
  mask.clearRect(0,0,side,side)
  if(mode!=='redraw'){
   mask.fillStyle='white'
   if(mode==='original')mask.fillRect(0,0,side,side)
   else{
    mask.beginPath();mask.moveTo(0,0);mask.lineTo(side,0);mask.lineTo(0,side);mask.closePath();mask.fill()
   }
  }
  paint()
 }
 function stroke(e:React.PointerEvent<HTMLCanvasElement>){
  const rect=e.currentTarget.getBoundingClientRect()
  const x=(e.clientX-rect.left)*side/rect.width,y=(e.clientY-rect.top)*side/rect.height
  const [u,v]=last.current??[x-.1,y]
  mask.lineCap='round';mask.lineWidth=side*brush/100;mask.strokeStyle=protect?'white':'black'
  mask.beginPath();mask.moveTo(u,v);mask.lineTo(x,y);mask.stroke()
  last.current=[x,y];paint()
 }
 return createPortal(<dialog ref={dialog} aria-label="手绘拼色" className="mixDress" onCancel={close}>
  <header><strong>手绘拼色</strong><button onClick={close}>取消</button></header>
  <p>涂回原款的领口、徽章或袖口。保留透明边缘，不需要再次生成。</p>
  <canvas ref={canvas} width={side} height={side} aria-label="拼色画布" onPointerDown={e=>{
   if(!e.isPrimary||e.button!==0)return
   remember();last.current=null;e.currentTarget.setPointerCapture(e.pointerId);stroke(e)
  }} onPointerMove={e=>{if(last.current&&e.isPrimary)stroke(e)}} onLostPointerCapture={()=>last.current=null}/>
  <div>
   <button onClick={()=>preset('original')}>全用原款</button>
   <button onClick={()=>preset('diagonal')}>斜向拼接</button>
   <button onClick={()=>preset('redraw')}>全用改款</button>
  </div>
  <label>笔宽 {brush}% <input aria-label="拼色笔宽" type="range" min={1} max={35} value={brush} onChange={e=>size(+e.target.value)}/></label>
  <div>
   <button aria-pressed={protect} onClick={()=>choose(true)}>涂回原款</button>
   <button aria-pressed={!protect} onClick={()=>choose(false)}>涂上改款</button>
   <button disabled={!undoable} onClick={()=>{
    const before=history.current.pop()
    if(before){mask.putImageData(before,0,0);mark(!!history.current.length);paint()}
   }}>撤销一笔</button>
  </div>
  <button className="primary" onClick={()=>done(canvas.current!)}>另存为拼色款</button>
 </dialog>,document.body)
}
