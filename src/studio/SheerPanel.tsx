import {fillGround,type VeilFill} from './veilFill'
import {mixVeil,paintVeil,type BrushMode,type VeilStroke} from './sheerBrush'
import {useLayoutEffect,useMemo,useState,useRef,type PointerEvent} from 'react'
import {sheerPixels,type Ground} from './sheer'

export function Sheer({img,apply,close}:{img:HTMLCanvasElement,apply:(c:HTMLCanvasElement)=>void,close:()=>void}){
 const [swatches,pick]=useState<Ground[]>([]),[tolerance,set]=useState(32),[opacity,veil]=useState(28)
 const [threads,protect]=useState<Ground[]>([]),[tone,tint]=useState('#e5e4de')
 const silk=useMemo(()=>[1,3,5].map(i=>parseInt(tone.slice(i,i+2),16)) as Ground,[tone])
 const [original,compare]=useState(false)
 const src=useMemo(()=>img.getContext('2d')!.getImageData(0,0,img.width,img.height),[img])
 const [mode,tool]=useState<BrushMode|'取底色'|'取绣线色'|'选区去底'>('取底色'),[r,radius]=useState(20)
 const [ground,back]=useState(''),[history,count]=useState(0)
 const canvas=useRef<HTMLCanvasElement>(null)
 const painting=useRef<{id:number,stroke:VeilStroke}|undefined>(undefined)
 type Edit=VeilStroke|VeilFill
 const strokes=useRef<Edit[]>([]),redo=useRef<Edit[]>([])
 const [available,canRedo]=useState(false),[report,say]=useState('')
 function remember(s:Edit){
  strokes.current.push(s);redo.current=[];canRedo(false);count(strokes.current.length)
 }
 const mask=useMemo(()=>new Int8Array(img.width*img.height),[img])
 const auto=useMemo(()=>new ImageData(sheerPixels(src.data,swatches,tolerance,opacity/100,threads,silk),img.width,img.height),[src,swatches,tolerance,opacity,img,threads,silk])
 const result=useMemo(()=>new ImageData(img.width,img.height),[img])
 function refresh(){
  mixVeil(result,src,auto,mask,opacity/100,undefined,silk)
  canvas.current!.getContext('2d')!.putImageData(original?src:result,0,0)
 }
 useLayoutEffect(refresh,[auto,original,result,src,mask,opacity])
 function rewind(undo:boolean){
  if(undo&&strokes.current.length)redo.current.push(strokes.current.pop()!)
  canRedo(redo.current.length>0);say('')
  painting.current=undefined;mask.fill(0)
  for(const s of strokes.current){
   if('seed' in s)fillGround(mask,src,s)
   else s.points.forEach((_,i)=>paintVeil(mask,img.width,img.height,s,i))
  }
  count(strokes.current.length);refresh()
 }
 function pos(e:PointerEvent<HTMLCanvasElement>):[number,number]{
  const box=e.currentTarget.getBoundingClientRect()
  return [(e.clientX-box.left)*img.width/box.width,(e.clientY-box.top)*img.height/box.height]
 }
 function paint(e:PointerEvent<HTMLCanvasElement>){
  const active=painting.current
  if(!active||active.id!==e.pointerId)return
  const s=active.stroke,point=pos(e),last=s.points.at(-1)
  if(last&&Math.hypot(point[0]-last[0],point[1]-last[1])<1)return
  s.points.push(point)
  const box=paintVeil(mask,img.width,img.height,s,s.points.length-1)
  const {left,top,right,bottom}=box
  if(right<=left||bottom<=top)return
  mixVeil(result,src,auto,mask,opacity/100,box,silk)
  canvas.current!.getContext('2d')!.putImageData(result,0,0,left,top,right-left,bottom-top)
 }
 return <><canvas width={img.width} height={img.height} ref={canvas} aria-label="薄纱局部修整"
 style={{cursor:'crosshair',touchAction:'none',background:ground||'repeating-conic-gradient(#ddd 0 25%,white 0 50%) 0/24px 24px'}}
 onPointerDown={e=>{
  if((original&&mode!=='取底色'&&mode!=='取绣线色')||!e.isPrimary||e.button!==0||painting.current)return
  if(mode==='选区去底'){
   const [x,y]=pos(e)
   if(x<0||x>=img.width||y<0||y>=img.height)return
   const edit={seed:Math.floor(y)*img.width+Math.floor(x),tolerance}
   const pixels=fillGround(mask,src,edit)
   if(pixels){remember(edit);refresh()}
   say(pixels?'已处理相连区域 · '+pixels+' 像素':'请点选有底色且未保护的区域')
   return
  }
  say('')
  if(mode==='取底色'||mode==='取绣线色'){
   const [x,y]=pos(e),k=4*(Math.floor(y)*img.width+Math.floor(x))
   if(x>=0&&x<img.width&&y>=0&&y<img.height&&src.data[k+3]>30){
    const sample:Ground=[src.data[k],src.data[k+1],src.data[k+2]]
    if(mode==='取底色')pick([...swatches.slice(-5),sample])
    else protect([...threads.slice(-3),sample])
    if(original)compare(false)
   }
   return
  }
  e.currentTarget.setPointerCapture(e.pointerId)
  painting.current={id:e.pointerId,stroke:{mode,r,points:[]}};paint(e)
 }} onPointerMove={paint} onPointerUp={e=>{
  if(painting.current?.id!==e.pointerId)return
  paint(e)
  remember(painting.current.stroke);painting.current=undefined
 }} onLostPointerCapture={e=>{if(painting.current?.id===e.pointerId)rewind(false)}}/>
 <div><h3>薄纱去底 · 当前原片</h3>
 <p>先检查自动估计。若底色仍露出，点选纱下的底色，最多取 6 个样点。避开花朵和绣线。</p>
 <p>{swatches.length?swatches.map(([r,g,b],i)=><button key={i} style={{background:'rgb('+[r,g,b].join(',')+')'}} aria-label={'删除样点'+(i+1)} onClick={()=>pick(swatches.filter((_,j)=>j!==i))}>×</button>):'自动估计浅色底布'}</p>
 <p>绣线色 {threads.map(([r,g,b],i)=><button key={i} aria-label={'删除绣线色'+(i+1)} style={{background:'rgb('+[r,g,b].join(',')+')'}} onClick={()=>protect(threads.filter((_,j)=>j!==i))}>×</button>)}</p>
 <button onClick={()=>{pick([]);protect([])}}>恢复自动估计</button>
 <label>替换纱色 <input type="color" aria-label="替换纱色" value={tone} onChange={e=>tint(e.target.value)}/></label>
 <fieldset disabled={original}><legend>局部修整</legend>
 {(['取底色','取绣线色','选区去底','去残底','保留绣线','恢复自动'] as const).map(m=><button key={m} className={m===mode?'primary':''} aria-pressed={m===mode} onClick={()=>tool(m)}>{m}</button>)}
 {mode==='取绣线色'?<p>先取纱下底色，再点原片上的实色绣线，最多 4 色。按两种颜色估计边缘覆盖率。两者太接近时请用笔刷修整。</p>:mode==='选区去底'?<p>先用「保留绣线」保护细节，再点一下残底。只处理相连的近色区域，范围过大时撤回并调低去底范围。<br/>{report}</p>:<p>去残底会将笔下区域替换为薄纱。保留绣线会带回局部原图，请避开人物和背景。</p>}
 <label>笔刷半径 {r}<input aria-label="薄纱笔刷半径" type="range" min="2" max="80" value={r} onChange={e=>radius(+e.target.value)}/></label>
 <button disabled={!history} onClick={()=>rewind(true)}>撤回一笔</button>
 <button disabled={!available} onClick={()=>{if(redo.current.length)strokes.current.push(redo.current.pop()!);rewind(false)}}>重做一笔</button>
 <button disabled={!history} onClick={()=>{redo.current.push(...strokes.current.reverse());strokes.current=[];rewind(false)}}>清空笔迹</button></fieldset>
 <label>检查底色<select aria-label="检查底色" value={ground} onChange={e=>back(e.target.value)}>
 <option value="">透明网格</option><option value="#333335">深灰</option><option value="#fff">纯白</option></select></label>
 <label>去底范围 {tolerance}<input type="range" min="6" max="80" value={tolerance} onChange={e=>set(+e.target.value)}/></label>
 <label>纱底不透明度 {opacity}%<input type="range" min="0" max="100" value={opacity} onChange={e=>veil(+e.target.value)}/></label>
 <p>用所选纱色替代相近颜色，实际纱线和透光率无法从单张照片还原。相近的刺绣也可能淡化。</p>
 {original&&(mode==='取底色'||mode==='取绣线色')&&<small>点原片{mode}后自动返回预览。</small>}
 <button onClick={()=>compare(!original)}>{original?'查看处理结果':'对照原片'}</button>
 <button onClick={close}>取消</button>
 <button disabled={original} className="primary" onClick={()=>{
  const copy=document.createElement('canvas')
  copy.width=img.width;copy.height=img.height
  copy.getContext('2d')!.putImageData(result,0,0)
  apply(copy)
 }}>应用薄纱去底</button>
 </div></>
}
