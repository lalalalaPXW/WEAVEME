import {inferenceHost,inference} from '../guest'
import {useRef,useState,useEffect} from 'react'
import {dataURL,decode,download} from './media'
import {strToU8,zipSync} from 'fflate'
import type {Derived} from './SwatchMaps'

type Channels=Derived&{baseColor:Uint8Array}
const names=['baseColor','normal','roughness','height'] as const
const labels=['底色','法线','粗糙度','相对高度']

export function ExtractMaps({src,build,strength,permitted,done}:{src:HTMLImageElement,build:(im:HTMLImageElement,four:boolean)=>HTMLCanvasElement,strength:number,permitted:boolean,done:(maps?:Channels)=>void}){
 const [four,multi]=useState(false),[others,store]=useState<(File|undefined)[]>([undefined,undefined,undefined])
 const [consent,allow]=useState(false),[busy,wait]=useState(false),[status,say]=useState('')
 const [result,show]=useState<Channels>()
 const request=useRef<AbortController|null>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 function reset(){
  request.current?.abort();wait(false);request.current=null
  show(undefined);done();allow(false);say('')
 }
 async function process(){
  if(!consent||!permitted||request.current)return
  const ctrl=request.current=new AbortController()
  const timeout=setTimeout(()=>ctrl.abort(),90000)
  wait(true);say('正在解算织纹…')
  try{
   const tiles=[build(src,four).toDataURL()]
   if(four)for(const file of others){
    if(!file||file.size>12*1024*1024)throw Error('请补齐每张不超过 12 MiB 的同机位照片。')
    const im=await decode(dataURL(new Uint8Array(await file.arrayBuffer())))
    if(im.width!==src.width||im.height!==src.height)throw Error('请使用同一机位、相同像素尺寸的四张照片。')
    tiles.push(build(im,true).toDataURL())
   }
   const response=await inference('extract-pbr',{method:'POST',signal:ctrl.signal,redirect:'error',credentials:'omit',
    headers:{'Content-Type':'application/json','X-Weaveme-Local':'extract-pbr'},body:JSON.stringify({tiles,strength,user_consent_upload:consent})})
   if(!response.ok)throw Error(response.status===409?'本机服务繁忙，请稍后重试。':response.status===422?'解算失败，请核对光照方向、曝光及相机位置。':'本机解算不可用，请重新启动工作室。')
   const payload=await response.json()
   const maps:Channels={lighting:four?'four':'single'} as Channels
   for(const key of names){
    const url=payload.maps[key]
    if(typeof url!=='string'||!url.startsWith('data:image/png;base64,')||url.length>6300000)throw Error('未收到完整贴图。')
    const im=await decode(url)
    if(im.width!==im.height||im.width>1024)throw Error('贴图尺寸异常。')
    maps[key]=Uint8Array.from(atob(url.split(',')[1]),s=>s.charCodeAt(0))
   }
   ctrl.signal.throwIfAborted()
   show(maps);done(maps)
   say((payload.device==='cuda'?'GPU':'CPU')+' · '+(four?'四向照明':'单图估算')+'，应用后贴图随工程保留。')
  }catch(e){
   if(request.current===ctrl)say(ctrl.signal.aborted?'解算超时，仍可使用离线贴图。':e instanceof TypeError?'请先运行「启动织我工作室.cmd」。离线贴图仍可用。':(e as Error).message)
  }finally{
   clearTimeout(timeout)
   if(request.current===ctrl){request.current=null;wait(false)}
  }
 }
 return <details className="pbrExtract"><summary>{inferenceHost}增强 · 单图 / 四向照明</summary>
 <p>只向{inferenceHost}发送校正后的小样。粗糙度与高度为估算。授权范围应覆盖全部输入。</p>
 <label><input type="checkbox" checked={four} onChange={e=>{reset();multi(e.target.checked)}}/> 使用四向照明</label>
 {four&&<><p>固定平铺布样、机位、曝光及白平衡。用同一盏灯从左、右、上、下各拍一次，仰角约 45°。上方主照片用左光，依次补齐其余三张。不做镜像或预去阴影。</p>
 {['右光','上光','下光'].map((label,i)=><label key={label}>{label}<input aria-label={label} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
  const file=e.target.files?.[0];reset();store(a=>a.map((v,j)=>j===i?file:v))
 }}/></label>)}</>}
 <label><input type="checkbox" checked={consent} onChange={e=>{reset();allow(e.target.checked)}}/> 同意将本次小样交给{inferenceHost}处理</label>
 <button className="primary" disabled={!permitted||busy||!consent||four&&others.some(f=>!f)} onClick={()=>void process()}>解算材质</button>
 {(busy||result)&&<button onClick={reset}>{busy?'取消解算':'返回离线贴图'}</button>}
 <p role="status">{status}</p>
 {result&&<div className="row">{names.map((key,i)=><div key={key}><img width="112" src={dataURL(result[key])} alt={labels[i]}/><div>{labels[i]}</div></div>)}</div>}
 </details>
}

export function exportChannels(result:Channels){
 const files:Record<string,Uint8Array>={}
 for(const key of names)files[key+'.png']=result[key]
 files['说明.txt']=strToU8('设计沟通草稿。'+(result.lighting==='four'?'四向照明光度立体估计。':'单图亮度与微纹理估计。')+'底色为屏幕 sRGB。法线以图像向下为 V 正向。高度和粗糙度未标定。')
 download(new Blob([new Uint8Array(zipSync(files,{level:1}))]),'织物贴图-设计沟通草稿.zip')
}
