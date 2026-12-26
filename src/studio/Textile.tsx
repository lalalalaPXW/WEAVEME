import {guest} from '../guest'
import {FabricModel} from './FabricModel'
import {SwatchReturn} from './SwatchReturn'
import {fabricPack} from './fabricExchange'
import type {Edge} from '../../vendor/bridges/expand'
import {matchRepeat} from './repeatTile'
import {ExtractMaps,exportChannels} from './ExtractMaps'
import type {Derived} from './SwatchMaps'
import {relief} from './Fibre'
import {download} from './media'
import {zipSync,strToU8} from 'fflate'
import {findCloth} from './Extract'
import {useEffect,useRef,useState} from 'react'
import {dataURL,decode} from './media'
type Point=[number,number]
const corners:Point[]=[[.07,.07],[.93,.07],[.93,.93],[.07,.93]]

export function rectify([a,b,c,d]:Point[]){
 const dx=b[0]-c[0],dy=b[1]-c[1],ex=d[0]-c[0],ey=d[1]-c[1]
 const rx=a[0]-b[0]+c[0]-d[0],ry=a[1]-b[1]+c[1]-d[1]
 const det=dx*ey-dy*ex
 const g=(rx*ey-ry*ex)/det,h=(dx*ry-dy*rx)/det
 if(!Number.isFinite(g+h)||Math.abs(det)<.001||Math.min(1+g,1+h,1+g+h)<.01)throw Error('四角需要按顺序围成凸四边形')
 return (u:number,v:number):Point=>[0,1].map(i=>(a[i]*(1-u-v)+b[i]*(1+g)*u+d[i]*(1+h)*v)/(1+g*u+h*v)) as Point
}

function tile(image:HTMLImageElement,points:Point[],remove:number,mirror:boolean,match=false,band=48){
 const project=rectify(points),n=512
 const source=document.createElement('canvas'),w=source.width=Math.min(2048,image.width),h=source.height=Math.min(2048,image.height)
 const ctx=source.getContext('2d')!
 ctx.drawImage(image,0,0,w,h)
 const pixels=ctx.getImageData(0,0,w,h).data
 const out=document.createElement('canvas');out.width=out.height=n
 const c=out.getContext('2d')!,map=c.createImageData(n,n)
 let avg=0
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const [x,y]=project(i/n,j/n),start=4*(Math.min(w-1,Math.floor(x*w))+w*Math.min(h-1,Math.floor(y*h)))
  map.data.set(pixels.subarray(start,start+4),4*(j*n+i))
  avg+=(.213*pixels[start]+.715*pixels[start+1]+.072*pixels[start+2])/(n*n)
 }
 c.putImageData(map,0,0)
 c.filter='blur(24px)';c.drawImage(out,0,0);c.filter='none'
 const blur=c.getImageData(0,0,n,n).data
 for(let i=0;i<map.data.length;i+=4){
  const factor=1+remove*(Math.min(2,avg/Math.max(8,.213*blur[i]+.715*blur[i+1]+.072*blur[i+2]))-1)
  for(let k=0;k<3;k++)map.data[i+k]*=factor
 }
 c.putImageData(map,0,0)
 if(!band)return out
 if(!mirror){
  // Overlap opposite edges, keeping the grain direction consistent.
  const period=n-band
  const result=document.createElement('canvas');result.width=result.height=period
  const dst=result.getContext('2d')!,pixels=dst.createImageData(period,period)
  const weight=(x:number)=>x>=band?1:.5-.5*Math.cos(x*Math.PI/band)
  if(match)pixels.data.set(matchRepeat(map.data,n,band))
  else for(let y=0;y<period;y++)for(let x=0;x<period;x++){
   const wx=weight(x),wy=weight(y)
   for(let k=0;k<4;k++){
    const at=(i:number,j:number)=>map.data[(j*n+i)*4+k]
    const row=(v:number)=>at(x,v)*wx+(x<band?at(x+period,v)*(1-wx):0)
    pixels.data[(y*period+x)*4+k]=row(y)*wy+(y<band?row(y+period)*(1-wy):0)
   }
  }
  dst.putImageData(pixels,0,0)
  return result
 }
 const result=document.createElement('canvas');result.width=result.height=n*2
 const r=result.getContext('2d')!
 for(const x of [1,-1])for(const y of [1,-1]){r.setTransform(x,0,0,y,x<0?n*2:0,y<0?n*2:0);r.drawImage(out,0,0)}
 return result
}
async function maps(tile:HTMLCanvasElement,strength:number){
 const {width:w,height:h}=tile
 const base=tile.getContext('2d')!.getImageData(0,0,w,h)
 const result:Record<string,Uint8Array>={}
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 for(const [name,bytes] of Object.entries({baseColor:base.data,...relief(base,strength)})){
  const frame=new ImageData(w,h)
  frame.data.set(bytes)
  canvas.getContext('2d')!.putImageData(frame,0,0)
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve))
  if(!blob)throw Error()
  result[name+'.png']=new Uint8Array(await blob.arrayBuffer())
 }
 result['说明.txt']=strToU8('设计沟通草稿。baseColor 为屏幕 sRGB，其他贴图为线性数据。normal 以图像向下为纹理 V 正方向。高度是相对亮度残差，粗糙度与法线均为单图近似，非实测。')
 download(new Blob([new Uint8Array(zipSync(result,{level:1}))]),'织物贴图-设计沟通草稿.zip')
}
export function Textile({apply,place}:{place:(file:File)=>void,apply:(file:File,bytes:Uint8Array,repeat:number,strength:number,usage:'personal'|'commercial',maps?:Derived)=>void}){
 const [derived,setDerived]=useState<Derived&{baseColor:Uint8Array}>()
 const [source,set]=useState<{file:File,image:HTMLImageElement}>()
 const [points,move]=useState(corners),[repeat,scale]=useState(5),[strength,adjust]=useState(.45),[remove,shade]=useState(.6)
 const [usage,permit]=useState(''),[error,warn]=useState(''),[url,show]=useState('')
 const [match,align]=useState(false),[band,overlap]=useState(48)
 const [edge,setEdge]=useState<Edge>('right'),[percent,expand]=useState(20)
 const [mirror,reflect]=useState(false)
 const [finding,setFinding]=useState(false)
 const output=useRef<HTMLCanvasElement|null>(null)
 const version=JSON.stringify([points,strength,remove,mirror,match,band,usage])
 useEffect(()=>setDerived(undefined),[version,source])
 useEffect(()=>{
  if(!source)return
  try{output.current=tile(source.image,points,remove,mirror,match,band);show(output.current.toDataURL());warn('')}
  catch{warn('请按顺序调整取样四角');output.current=null;show('')}
 },[source,points,remove,mirror,match,band])
 return <div><SwatchReturn apply={apply}/><p>选择一张有权使用的面料近照。拖动四角框住一块织纹，避免文字、阴影与大褶皱。原图只存本机。</p>
 <input disabled={finding} aria-label="面料照片" type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
  const f=e.target.files?.[0];if(!f)return
  set(undefined);permit('');warn('')
  try{
   if(f.size>12*1024*1024)throw Error()
   const image=await decode(dataURL(new Uint8Array(await f.arrayBuffer())))
   setFinding(true)
   let box=corners
   try{box=await findCloth(image)}catch{box=corners}
   set({file:f,image});move(box)
   setFinding(false)
  }catch{warn('无法读取图片，请用 12 MiB 以内的 PNG、JPEG 或 WebP')}
 }}/>
  {finding&&!source&&<p>正在本机查找连续织纹…</p>}
  {source&&<><button disabled={finding} onClick={async()=>{
  setFinding(true)
  try{move(await findCloth(source.image))}catch{warn('未识别到连续衣料，请手动调整四角。')}finally{setFinding(false)}
 }}>{finding?'正在本机识别…':'自动框选衣料'}</button>
 <button onClick={()=>move([[0,0],[1,0],[1,1],[0,1]])}>取整张布样</button>
 <button onClick={()=>reflect(!mirror)}>{mirror?'镜像平铺':'同向平铺'} ⇄</button>
 {!mirror&&<><label><input type="checkbox" checked={match} onChange={e=>align(e.target.checked)}/>沿花纹找拼接线</label>
 <label>重叠 {band} 像素<input aria-label="平铺重叠" type="range" min={12} max={128} step={4} value={band} onChange={e=>overlap(+e.target.value)}/></label>
 <small>同向印花可沿低色差路径拼接，避免重影。四向照明解算固定使用 48 像素渐变拼接。</small></>}
 <div className="row"  style={{marginTop:18}}>
 <svg width="310" height="290" viewBox="0 0 310 290" style={{touchAction:'none'}}>
 <image href={source.image.src} width="310" height="290" preserveAspectRatio="none"/>
 <polygon fill="#ffffff11" stroke="white" points={points.map(([x,y])=>[x*310,y*290].join(',')).join(' ')}/>
 {points.map(([x,y],i)=><circle key={i} cx={x*310} cy={y*290} r={8} fill="white" stroke="black" cursor="move" onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{
  if(!e.currentTarget.hasPointerCapture(e.pointerId))return
  const r=e.currentTarget.ownerSVGElement!.getBoundingClientRect()
  const bound=(x:number)=>Math.min(1,Math.max(0,x))
  move(points.map((v,j)=>j===i?[bound((e.clientX-r.left)/r.width),bound((e.clientY-r.top)/r.height)]:v))
 }}/>)}</svg>
 <div style={{width:312,height:290,backgroundImage:'url('+(derived?dataURL(derived.baseColor):url)+')',backgroundSize:Math.max(32,600/repeat)+'px'}}/></div>
 <div className="row"><label>去阴影 {Math.round(remove*100)}%<input type="range" min="0" max="1" step=".05" value={remove} onChange={e=>shade(+e.target.value)}/></label>
 <label>平铺 {repeat} 次<input type="range" min="1" max="24" value={repeat} onChange={e=>scale(+e.target.value)}/></label>
 <label>凹凸 {Math.round(strength*100)}%<input type="range" min="0" max="1" step=".05" value={strength} onChange={e=>adjust(+e.target.value)}/></label></div>
 <details><summary>补纹与扩边 · ComfyUI</summary>
 <p>导出布样、Core 羽化遮罩、Diffusers 扩边图和控制图。prepared 目录可直接查看。不会上传或自动执行模型。</p>
 <select aria-label="补纹方向" value={edge} onChange={e=>setEdge(e.target.value as Edge)}><option value="right">右边</option><option value="left">左边</option><option value="top">上边</option><option value="bottom">下边</option></select>
 <label>预留 {percent}%<input type="range" min="10" max="50" value={percent} onChange={e=>expand(+e.target.value)}/></label>
 <button disabled={!usage||finding||!url||!!derived} onClick={()=>{if(output.current)void (fabricPack(output.current,edge,percent)).catch(()=>warn('布样导出失败'))}}>导出布样与遮罩</button>
 {derived&&<small>使用派生色图时请直接导出四张贴图。</small>}</details>
 <ExtractMaps key={version} src={source.image} build={(im,four)=>tile(im,points,0,!four&&mirror,!four&&match,four?48:band)} strength={strength} permitted={!!usage&&!!url} done={setDerived}/>
 <div className="row"><select aria-label="素材授权"  value={usage} onChange={e=>permit(e.target.value)}><option value="">确认素材使用范围</option><option value="personal">我有权个人使用</option><option value="commercial">我有商业使用授权</option></select>
 <button disabled={!usage||finding||!url} onClick={()=>{if(derived)return exportChannels(derived);if(output.current)void maps(output.current,strength).catch(()=>warn('贴图导出失败'))}}>导出四张贴图</button>
 <button className="primary" disabled={!usage||finding||!url} onClick={()=>derived?apply(source.file,derived.baseColor,repeat,strength,usage==='commercial'?'commercial':'personal',derived):output.current?.toBlob(async b=>{if(b)apply(source.file,new Uint8Array(await b.arrayBuffer()),repeat,strength,usage==='commercial'?'commercial':'personal')})}>应用到整件衣服</button></div>
 {!guest&&<FabricModel place={place} key={JSON.stringify([points,remove,usage])} allowed={usage==='personal'&&!finding&&!!url}
  sample={()=>tile(source.image,points,remove,false,false,0)} repeat={repeat}
  apply={(file,bytes)=>apply(file,bytes,repeat,strength,'personal')}/>}</>}
 <p role="status">{error||'本地透视校正与平铺 · 光照、凹凸为估算值'}</p></div>
}
