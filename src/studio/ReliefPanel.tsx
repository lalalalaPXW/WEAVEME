import {useEffect,useRef,useState} from 'react'
import {Color,type BufferGeometry} from 'three'
import {reliefDefaults,reliefFile,reliefShape,type ReliefOptions} from './voxelRelief'
import {decode,download} from './media'

// Rotatable software preview. It works when WebGL or the AI service is absent.
function preview(canvas:HTMLCanvasElement,geo:BufferGeometry,angle:number,metal:boolean){
 const ctx=canvas.getContext('2d')!,n=canvas.width,frame=ctx.createImageData(n,n)
 const depth=new Float32Array(n*n).fill(-Infinity)
 const {position,normal,color}=geo.attributes,faces=geo.index!.array
 const screen=new Float32Array(position.count*6),sample=new Color()
 const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
 for(let v=0;v<position.count;v++){
  const x=position.getX(v),y=position.getY(v),z=position.getZ(v)
  const i=v*6
  screen[i]=n*(.5+.89*(x*c+z*s));screen[i+1]=n*(.5-.89*y)
  screen[i+2]=z*c-x*s
  const nx=normal.getX(v)*c+normal.getZ(v)*s,nz=normal.getZ(v)*c-normal.getX(v)*s
  const light=-.4*nx+.45*normal.getY(v)+.798*nz
  const spec=metal?.6*Math.max(0,-.22*nx+.23*normal.getY(v)+.948*nz)**42:0
  sample.fromBufferAttribute(color,v).multiplyScalar(.35+.74*Math.max(0,light)).addScalar(spec).convertLinearToSRGB()
  screen[i+3]=sample.r*255;screen[i+4]=sample.g*255;screen[i+5]=sample.b*255
 }
 for(let t=0;t<faces.length;t+=3){
  const a=6*faces[t],b=6*faces[t+1],d=6*faces[t+2],x=screen[a],y=screen[a+1]
  const dx=screen[b]-x,dy=screen[b+1]-y,ex=screen[d]-x,ey=screen[d+1]-y
  const det=dx*ey-dy*ex
  if(Math.abs(det)<1e-6)continue
  const l=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),r=Math.min(n-1,Math.floor(x+Math.max(0,dx,ex)))
  const top=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),bottom=Math.min(n-1,Math.floor(y+Math.max(0,dy,ey)))
  for(let j=top;j<=bottom;j++)for(let i=l;i<=r;i++){
   const v=((i-x)*ey-(j-y)*ex)/det,w=((j-y)*dx-(i-x)*dy)/det,u=1-v-w
   if(Math.min(u,v,w)<-1e-5)continue
   const z=u*screen[a+2]+v*screen[b+2]+w*screen[d+2],p=i+n*j
   if(z<=depth[p])continue
   depth[p]=z
   for(let k=3;k<=5;k++)frame.data[p*4+k-3]=u*screen[a+k]+v*screen[b+k]+w*screen[d+k]
   frame.data[p*4+3]=255
  }
 }
 ctx.putImageData(frame,0,0)
}

const controls=[['thickness','底厚',1,15],['height','起伏',0,12],['bend','弧度',-20,20]] as const
type Props={source?:string,disabled:boolean,locked:boolean,commit:(file:File)=>Promise<void>}
export function ReliefPanel({source,disabled,locked,commit}:Props){
 const canvas=useRef<HTMLCanvasElement>(null)
 const [image,select]=useState<HTMLImageElement>(),[error,warn]=useState(''),[loading,wait]=useState(false)
 const [settings,configure]=useState<ReliefOptions>(reliefDefaults),[angle,rotate]=useState(28),[size,scale]=useState(128)
 const [shape,show]=useState<{geo:BufferGeometry,src:HTMLImageElement,settings:ReliefOptions,n:number}>()
 const ready=shape&&image===shape.src&&settings===shape.settings&&size===shape.n?shape.geo:undefined
 const busy=loading||disabled
 useEffect(()=>{
  if(!image)return
  let geo:BufferGeometry|undefined
  const timer=window.setTimeout(()=>{
   try{
    const input=document.createElement('canvas')
    input.width=input.height=size
    const g=input.getContext('2d')!
    const k=size/Math.max(image.width,image.height),w=image.width*k,h=image.height*k
    g.imageSmoothingQuality='high'
    g.drawImage(image,(size-w)/2,(size-h)/2,w,h)
    geo=reliefShape(g.getImageData(0,0,size,size),settings)
    show({geo,src:image,settings,n:size});warn('')
   }catch(e){warn((e as Error).message);show(undefined)}
  },110)
  return ()=>{clearTimeout(timer);geo?.dispose()}
 },[image,settings,size])
 useEffect(()=>{
  if(ready&&canvas.current)preview(canvas.current,ready,angle,settings.metal)
 },[ready,angle,settings.metal])
 async function load(src:string|File){
  wait(true);warn('');select(undefined);show(undefined)
  let handle:string|undefined
  try{
   if(typeof src!=='string'){
    if(src.size>12*1024**2||src.type!=='image/png')throw Error('请选择 12 MiB 内的透明 PNG。')
    handle=URL.createObjectURL(src)
   }
   const img=await decode(typeof src==='string'?src:handle!)
   const test=document.createElement('canvas')
   test.width=test.height=96
   const g=test.getContext('2d')!
   g.drawImage(img,0,0,96,96)
   if(!g.getImageData(0,0,96,96).data.some((b,i)=>i%4===3&&b<127))throw Error('请先去除图片背景。')
   select(img)
  }catch(e){warn((e as Error).message)}finally{if(handle)URL.revokeObjectURL(handle);wait(false)}
 }
 async function output(save:boolean){
  if(!ready||busy)return
  wait(true);warn('')
  try{
   const file=await reliefFile(ready,settings.metal)
   if(save)await commit(file)
   else download(file,file.name)
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 return <details className="linkFit reliefPanel">
  <summary>透明图做浮雕 · O-Voxel</summary>
  <p>用胸针、吊坠或衣片的透明图在浏览器内塑形。透明孔会留空，亮处凸起。背面和厚度由参数决定。</p>
  {source&&<button disabled={busy} onClick={()=>void load(source)}>使用当前抠图</button>}
  <input aria-label="浮雕透明图" type="file" accept="image/png" disabled={busy} onChange={e=>{
   const file=e.target.files?.[0];e.target.value='';if(file)void load(file)
  }}/>
  {image&&<>
   <canvas aria-label="浮雕预览" ref={canvas} width="380" height="380" data-ready={!!ready} style={{width:'100%',maxWidth:380,background:'#ece8df',opacity:ready?1:.45}}/>
   <label>预览角度 {angle}°<input aria-label="浮雕角度" type="range" min="-180" max="180" value={angle} onChange={e=>rotate(+e.target.value)}/></label>
   <label>采样<select aria-label="浮雕分辨率" disabled={busy} value={size} onChange={e=>scale(+e.target.value)}>
    <option value={80}>快速 · 80</option><option value={128}>标准 · 128</option><option value={192}>精细 · 192</option>
   </select></label>
   {controls.map(([key,label,min,max])=><label key={key}>{label} {settings[key]}%<input aria-label={'浮雕'+label} type="range" min={min} max={max} value={settings[key]} disabled={busy} onChange={e=>configure({...settings,[key]:+e.target.value})}/></label>)}
   <label>暗处凸起<input type="checkbox" checked={settings.invert} disabled={busy} onChange={e=>configure({...settings,invert:e.target.checked})}/></label>
   <label>金属光泽<input type="checkbox" checked={settings.metal} disabled={busy} onChange={e=>configure({...settings,metal:e.target.checked})}/></label>
   <p>{ready?ready.index!.count/3+' 个三角面。':''}按图片长边的百分比塑形，底厚至少 1.6 格。细线与小孔可能丢失。用于外观预览，未校验加工公差。</p>
   <button disabled={!ready||busy} onClick={()=>void output(false)}>下载浮雕 GLB</button>
   <button disabled={!ready||busy||locked} onClick={()=>void output(true)}>{locked?'请先解锁实体':'采用浮雕并替换实体'}</button>
  </>}
  {error&&<p role="alert">{error}</p>}
 </details>
}
