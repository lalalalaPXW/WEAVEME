import {useEffect,useState,useRef} from 'react'
import {readGaussians,splat,type Cloud} from './gaussianView'
import {download} from './media'

export function GaussianPanel({trace,place}:{trace?:(url:string)=>void,place?:(file:File)=>Promise<void>}){
 const [cloud,show]=useState<Cloud>(),[error,warn]=useState(''),[busy,wait]=useState(false)
 const [yaw,turn]=useState(0),[pitch,tilt]=useState(0),[zoom,magnify]=useState(100)
 const [ready,paint]=useState('')
 const ref=useRef<HTMLCanvasElement>(null)
 const key=[yaw,pitch,zoom].join('/')
 useEffect(()=>{
  if(!cloud)return
  const frame=setTimeout(()=>{
   const c=ref.current
   if(!c)return
   try{
    const pixels=splat(cloud,c.width,yaw*Math.PI/180,pitch*Math.PI/180,zoom/100)
    c.getContext('2d')!.putImageData(new ImageData(pixels,c.width,c.width),0,0)
    warn('');paint(key)
   }catch(e){warn((e as Error).message)}
  },100)
  return ()=>clearTimeout(frame)
 },[key,yaw,pitch,zoom,cloud])
 async function snapshot(asLayer:boolean){
  if(!ref.current||ready!==key)return
  wait(true)
  try{
   const c=ref.current
   const file=await new Promise<File>((ok,fail)=>c.toBlob(b=>b?ok(new File([b],'高斯视图.png',{type:'image/png'})):fail(Error('取图失败'))))
   if(asLayer&&place)await place(file)
   else download(file,file.name)
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 return <details><summary>三维取景 · TRELLIS / 高斯 PLY</summary>
 <p>读取本地二进制高斯点云。使用基础颜色和椭圆投影，上限 64 MiB，超出 18 万点时抽样。只保存选定角度的图像，不改变源文件。</p>
 <input aria-label="高斯点云" type="file" accept=".ply" disabled={busy} onChange={async e=>{
  const f=e.target.files?.[0];e.target.value=''
  if(!f)return
  show(undefined);paint('');warn('');wait(true)
  try{
   if(f.size>64*1024**2)throw Error('文件超过 64 MiB')
   turn(0);tilt(0);magnify(100)
   show(readGaussians(await f.arrayBuffer()))
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }}/>
 {error&&<p role="alert">{error}</p>}
 {cloud&&<>
 <div>{cloud.size.toLocaleString()} / {cloud.count.toLocaleString()} 点</div>
 <canvas ref={ref} aria-label="高斯投影预览" width={512} height={512} style={{width:'100%',maxWidth:460,display:'block',background:'#172726',opacity:ready===key?1:.45}}/>
 {([['水平转角',yaw,turn,-180,180],['俯仰',pitch,tilt,-90,90],['取景比例',zoom,magnify,40,190]] as const).map(([label,v,set,min,max])=>
 <label key={label}>{label} {v}<input aria-label={label} type="range" min={min} max={max} value={v} onChange={e=>set(+e.target.value)}/></label>)}
 <button disabled={busy||ready!==key} onClick={()=>void snapshot(false)}>保存透明视图</button>
 {place&&<button disabled={busy||ready!==key} onClick={()=>void snapshot(true)}>做成印花</button>}
 {trace&&<button disabled={busy||ready!==key} onClick={()=>trace(ref.current!.toDataURL())}>铺到正视画板描线</button>}
 </>}
 </details>
}
