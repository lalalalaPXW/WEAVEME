import {useRef,useState,type PointerEvent} from 'react'

type XY=[number,number]
export function photoRect(start:XY,end:XY,w:number,h:number){
 const scale=Math.min(960/w,720/h)
 const clamp=(x:number,extent:number,size:number)=>Math.max(0,Math.min(size,Math.round((x-extent/2)/scale+size/2)))
 const xs=[start[0],end[0]].map(x=>clamp(x,960,w)),ys=[start[1],end[1]].map(y=>clamp(y,720,h))
 const width=Math.abs(xs[0]-xs[1]),height=Math.abs(ys[0]-ys[1])
 if(Math.min(width,height)<32||Math.min(width,height)*scale<16)return
 return {x:Math.min(...xs),y:Math.min(...ys),width,height}
}

export function WearCrop({image,apply}:{image:HTMLImageElement,apply:(source:HTMLCanvasElement)=>void}){
 const [path,show]=useState<XY[]>([]),[short,warn]=useState(false)
 const anchor=useRef<{xy:XY,id:number}|undefined>(undefined)
 function pos(e:PointerEvent<SVGSVGElement>):XY{
  const box=e.currentTarget.getBoundingClientRect()
  return [960*(e.clientX-box.left)/box.width,720*(e.clientY-box.top)/box.height]
 }
 const [p,q]=path
 return <><canvas ref={node=>{
  if(!node)return
  const k=Math.min(960/image.naturalWidth,720/image.naturalHeight)
  const w=image.naturalWidth*k,h=image.naturalHeight*k
  node.getContext('2d')!.drawImage(image,(960-w)/2,(720-h)/2,w,h)
 }} width="960" height="720" style={{position:'absolute',inset:0,width:'100%',height:'100%',background:'#eeeae4'}}/>
 <svg viewBox="0 0 960 720" aria-label="框选照片局部" style={{position:'absolute',inset:0,width:'100%',height:'100%',touchAction:'none',cursor:'crosshair'}}
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  anchor.current={xy:pos(e),id:e.pointerId};warn(false);show([])
  e.currentTarget.setPointerCapture(e.pointerId)
 }}
 onPointerMove={e=>{if(anchor.current?.id===e.pointerId)show([anchor.current.xy,pos(e)])}}
 onLostPointerCapture={()=>{anchor.current=undefined;show([])}}
 onPointerUp={e=>{
  if(anchor.current?.id!==e.pointerId)return
  const area=photoRect(anchor.current.xy,pos(e),image.naturalWidth,image.naturalHeight)
  if(!area){warn(true);return}
  const c=document.createElement('canvas'),k=960/Math.max(area.width,area.height)
  c.width=Math.max(1,Math.round(area.width*k));c.height=Math.max(1,Math.round(area.height*k))
  c.getContext('2d')!.drawImage(image,area.x,area.y,area.width,area.height,0,0,c.width,c.height)
  apply(c)
 }}>

 {p&&q&&<rect x={Math.min(p[0],q[0])} y={Math.min(p[1],q[1])} width={Math.abs(p[0]-q[0])} height={Math.abs(p[1]-q[1])} stroke="white" strokeWidth="4" fill="#0e7b5b40"/>}
 <rect width="960" height="56" fill="#19191ad9" pointerEvents="none"/>
 <text x="18" y="37" fill="white" fontSize="26" pointerEvents="none">{short?'选区太小，请重新框选':'拖动框选试戴区域，手指试戴请保留整只手'}</text>
 </svg></>
}
