import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {surface,type Kind} from './TryImage'
import {download} from './media'

const side=960
// An original long wrap silhouette. Both the neckline and the off-centre
// opening are transparent so the edges survive the garment-only restyle.
export function wrapSketch(){
 const g=surface()
 const cloth=g.createLinearGradient(140,105,820,294)
 for(const [t,color] of [[0,'#575f59'],[.21,'#bebeb2'],[.36,'#828a80'],[.58,'#cecab9'],[.8,'#757e75'],[1,'#aaa89c']] as const)cloth.addColorStop(t,color)
 function panel(path:string,fill:string|CanvasGradient,edge='#474f4b'){
  const p=new Path2D(path)
  g.fillStyle=fill;g.strokeStyle=edge;g.lineWidth=3;g.fill(p);g.stroke(p)
 }
 panel('M426 48 Q340 67 274 102 Q242 124 232 175 L119 428 Q123 486 243 493 L308 281 L300 396 Q276 667 142 866 Q290 952 444 873 L397 507 Q449 491 568 807 Q670 907 842 819 Q691 604 662 360 L649 253 L720 402 Q775 397 839 341 L730 136 Q712 96 525 43 L476 234 Z',cloth)
 panel('M412 56 Q308 49 251 148 Q215 198 208 282 Q263 259 368 305 L465 361 L510 325 Q405 216 412 56Z','#8d958a')
 panel('M379 69 L415 33 L480 233 L565 47 L633 115 L566 158 L590 178 Q547 254 403 371 L343 346 L448 259 L353 141 L391 122Z','#d4cec1')
 panel('M608 237 Q487 323 308 342 L289 438 Q361 438 480 397 L679 304 L655 231 Z','#757f74')
 panel('M288 359 Q429 414 664 324 L671 364 Q399 439 284 398 Z','#494f49')
 panel('M401 390 Q385 486 276 519 L196 732 Q370 624 501 452 L458 398 Z',cloth)
 panel('M454 407 C544 506 693 478 707 580 L792 749 Q526 652 454 407Z','#a9ab9c')
 g.lineCap='round'
 for(const [x,y,dx,dy,count] of [[216,257,164,52,55],[126,427,113,56,49],[724,379,101,-48,32],[295,349,100,26,33],[562,109,-101,169,48],[270,517,134,-83,50],[286,665,107,-98,27]]){
  for(let i=0;i<count;i++){
   const a=x+dx*i/count,b=y+dy*i/count,h=29+18*Math.sin(i*.79)+13*Math.cos(i*1.33)
   g.beginPath();g.moveTo(a,b)
   g.bezierCurveTo(a-4,b+7,a-11,b+h*.71,a-10+Math.sin(i)*8,b+h)
   g.lineWidth=i%3?3.6:5.2;g.strokeStyle=['#446954','#ece6d6','#7e8e80','#cbc2aa'][i%4];g.stroke()
  }
 }
 return g.canvas
}

type Props={source?:HTMLCanvasElement,kind:Kind,close:()=>void,done:(c:HTMLCanvasElement,kind:Kind)=>Promise<void>}
export function GarmentSketch({source,kind,close,done}:Props){
 const modal=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const last=useRef<[number,number]|null>(null),undo=useRef<{pixels:ImageData,kind:Kind}[]>([])
 const [canUndo,mark]=useState(false),[color,tint]=useState('#93a595'),[width,size]=useState(4)
 const [tool,choose]=useState('加布'),[cut,select]=useState<Kind>(source?kind:'overall')
 const [busy,wait]=useState(false),[error,warn]=useState('')
 useEffect(()=>{
  const el=modal.current!
  el.showModal()
  canvas.current!.getContext('2d',{willReadFrequently:true})!.drawImage(source??wrapSketch(),0,0,side,side)
  return ()=>el.close()
 },[source])
 function remember(){
  const g=canvas.current!.getContext('2d')!
  undo.current.push({pixels:g.getImageData(0,0,side,side),kind:cut})
  if(undo.current.length>8)undo.current.shift()
  mark(true);warn('')
 }
 function replace(blank:boolean){
  remember()
  const g=canvas.current!.getContext('2d')!
  g.clearRect(0,0,side,side)
  if(!blank){g.drawImage(wrapSketch(),0,0);select('overall')}
 }
 function draw(e:React.PointerEvent<HTMLCanvasElement>){
  const g=e.currentTarget.getContext('2d')!,rect=e.currentTarget.getBoundingClientRect()
  const x=(e.clientX-rect.left)*side/rect.width,y=(e.clientY-rect.top)*side/rect.height
  const [u,v]=last.current??[x-.01,y]
  g.save();g.lineCap='round';g.strokeStyle=color;g.lineWidth=width*side/100
  g.globalCompositeOperation=tool==='裁去'?'destination-out':tool==='画拼缝'?'source-atop':'source-over'
  g.beginPath();g.moveTo(u,v);g.lineTo(x,y);g.stroke();g.restore()
  last.current=[x,y]
 }
 return createPortal(<dialog ref={modal} className="mixDress" aria-label="手绘衣物" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
  <header><strong>手绘衣物</strong><button disabled={busy} onClick={close}>取消</button></header>
  <p>可以加宽单袖、挖空肩部或画斜襟。试穿取最大的连通块，独立饰件请到设计台添加。</p>
  <canvas aria-label="手绘衣物画布" width={side} height={side} ref={canvas} onPointerDown={e=>{
   if(busy||!e.isPrimary||e.button!==0)return
   remember();last.current=null;e.currentTarget.setPointerCapture(e.pointerId);draw(e)
  }} onPointerMove={e=>{if(last.current&&e.isPrimary&&!busy)draw(e)}} onLostPointerCapture={()=>last.current=null}/>
  <div>{['加布','裁去','画拼缝'].map(v=><button key={v} disabled={busy} aria-pressed={v===tool} onClick={()=>choose(v)}>{v}</button>)}
   <button disabled={!canUndo||busy} onClick={()=>{
    const prev=undo.current.pop()
    if(prev){canvas.current!.getContext('2d')!.putImageData(prev.pixels,0,0);select(prev.kind);mark(!!undo.current.length);warn('')}
   }}>撤销一笔</button>
  </div>
  <label>笔宽 {width}% <input aria-label="手绘笔宽" disabled={busy} type="range" min={.5} step={.5} max={25} value={width} onChange={e=>size(+e.target.value)}/>
   <input aria-label="手绘布色" type="color" disabled={busy} value={color} onChange={e=>tint(e.target.value)}/></label>
  <div>
   <button disabled={busy} onClick={()=>replace(false)}>斜襟长衣</button>
   <button disabled={busy} onClick={()=>replace(true)}>空白起稿</button>
   <button disabled={busy} onClick={()=>canvas.current!.toBlob(b=>{if(b)download(b,'手绘衣物.png')})}>保存草图</button>
  </div>
  <label>试穿方式<select aria-label="手绘衣物类别" disabled={busy} value={cut} onChange={e=>select(e.target.value as Kind)}>
   <option value="overall">长衣 / 连衣裙</option><option value="upper">上装</option><option value="lower">下装</option>
  </select></label>
  {error&&<p role="alert">{error}</p>}
  <button className="primary" disabled={busy} onClick={async()=>{
   wait(true)
   try{await done(canvas.current!,cut);close()}catch(e){warn((e as Error).message);wait(false)}
  }}>{busy?'提取轮廓中…':'用作试穿原款'}</button>
 </dialog>,document.body)
}
