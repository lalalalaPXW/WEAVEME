import {guest} from '../guest'
import {Sheer} from './SheerPanel'
import {SegmentPhoto} from './SegmentPhoto'
import {ItemCamera} from './ItemCamera'
import {fabricCanvas} from './BackFabric'
import {accessories} from '../modules/garments'
import {garment,cutProduct,readImage,registerBack,type Kind} from './TryImage'
import {estimateDepth} from './Depth'
import {warp,shifted,type Pull} from './reshape'
import {photoPalette} from './photoPalette'
import {fillUnderlay,islands,partition,similarRegion,sleeves,sleeveJoint} from './photoParts'
import {photoLimit,type Project} from '../contracts'
import {useRef,useState,useEffect} from 'react'
import {decode,dataURL} from './media'
import {isolate,boundary,splitMask,type XY} from './photoShape'
import {clothLibrary} from './atelierFabrics'
import {safeRadius,shapeLayer,shiftStitch,drawLayer,hitLayer,pivotOf,resizeLayer,toLocal,replacePivot,type Layer} from './photoLayer'

const N=960
type Scene={pulls?:Pull[],layers:Layer[],line:XY[]}
type StoredLayer=Omit<Layer,'img'>&{bytes:Uint8Array}
export type Transfer={pulls?:Pull[],replaceJewel?:boolean,wearAs?:string,estimatedBack?:boolean,rearBytes?:Uint8Array,photoExtent?:number,photoFit?:Project["template"]["photoFit"],photoDepth?:number[],layers:StoredLayer[],line:XY[],file:File,bytes:Uint8Array,usage:'personal'|'commercial',rings:XY[][],jewel:boolean}
function blank(){
 const c=document.createElement('canvas')
 c.width=c.height=N
 return c
}
function maskOf(c:HTMLCanvasElement){
 const d=c.getContext('2d')!.getImageData(0,0,N,N).data
 const mask=new Uint8ClampedArray(N*N)
 for(let i=0;i<mask.length;i++)mask[i]=d[i*4+3]
 return mask
}
// Keep the sheer ground connected for tracing without hardening its visual alpha.
function outlineMask(c:HTMLCanvasElement){return maskOf(c).map(v=>v>=32?255:0)}
function masked(src:HTMLCanvasElement,mask:Uint8ClampedArray){
 const c=blank(),ctx=c.getContext('2d')!,img=src.getContext('2d')!.getImageData(0,0,N,N)
 for(let i=0;i<mask.length;i++)img.data[i*4+3]=mask[i]
 ctx.putImageData(img,0,0)
 return {img:c,w:1,h:1,x:0,y:0}
}
function render(scene:Scene){
 const c=blank(),ctx=c.getContext('2d')!
 for(const l of scene.layers)drawLayer(ctx,l)
 if(scene.line.length){
  ctx.globalCompositeOperation='source-atop'
  ctx.beginPath()
  scene.line.forEach(([x,y])=>ctx.lineTo(x,y))
  ctx.lineWidth=5;ctx.strokeStyle='#1a140d80';ctx.stroke()
  ctx.setLineDash([6,4]);ctx.lineWidth=2;ctx.strokeStyle='#fff3d9';ctx.stroke()
 }
 return c
}
type Photo=Project['assets'][number]
function sculpted(layers:Layer[],pulls:Pull[]=[]):Layer[]{
 if(!pulls.length)return layers
 return layers.map(l=>({x:0,y:0,w:1,h:1,img:warp(render({layers:[l],line:[]}),pulls)}))
}
async function restore(layers:(Omit<Layer,'img'>&{url:string})[],pulls:Pull[]=[]){
 return sculpted(await Promise.all(layers.map(async({url,...transform})=>{
  const img=blank()
  img.getContext('2d')!.drawImage(await decode(url),0,0,N,N)
  return {...transform,img}
 })),pulls)
}
export async function reshapePhoto(asset:Photo,urls:Record<string,string>,pull:Pull,jewel:boolean){
 if(!asset.photoLayers)throw Error('请重新迁移照片')
 const pulls=[...asset.pulls??[],pull]
 if(pulls.length>96)throw Error('请先在照片迁移中重新确认分片，再继续塑形')
 const layers=await restore(asset.photoLayers.map(({image,...t})=>({...t,url:urls[image]})),pulls)
 const line=(asset.photoLine??[]).map(([x,y]):XY=>{
  const [u,v]=shifted(x/N,y/N,pull)
  return [u*N,v*N]
 })
 const out=render({layers,line})
 const rings=jewel?[]:layers.map(l=>boundary(outlineMask(l.img),N,N,256))
 const blob=await new Promise<Blob|null>(done=>out.toBlob(done))
 if(!blob)throw Error('塑形失败')
 const bytes=new Uint8Array(await blob.arrayBuffer())
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 const sha256=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
 return {bytes,rings,surface:{...asset,pulls,photoLine:line,sha256}}
}
export function PhotoStudio({previous,jewel,commit,existing,sections,saved}:{previous?:{photoExtent?:number,label?:string,kind?:Kind,rear?:string,estimated?:boolean},saved?:{pulls?:Pull[],layers:(Omit<Layer,'img'>&{url:string})[],line:XY[],raw?:string},sections?:XY[][],jewel:boolean,commit:(v:Transfer)=>Promise<void>,existing?:string}){
 const [sheer,removeGround]=useState(false)
 const [replaceJewel,replaceCurrent]=useState(false)
 const [picking,pick]=useState<'subject'|'part'>()
 const [palette,extract]=useState<ReturnType<typeof photoPalette>&{img:HTMLCanvasElement}>()
 const [tolerance,range]=useState(32)
 const [fill,enableFill]=useState(false)
 const [widthBias,measure]=useState(0)
 const [sculptPreview,previewSculpt]=useState(false)
 const [taking,shoot]=useState<'front'|'back'>()
 const [wearAs,wear]=useState('自制首饰'),[kind,fit]=useState<Kind>('upper')
 const [rear,back]=useState<HTMLCanvasElement>(),[prior,keepPrior]=useState(false)
 const [method,methodOf]=useState('商品图')
 async function addBack(f:File,mask?:Uint8ClampedArray){
  wait(true);say('正在本机处理背照…')
  const abort=pending.current=new AbortController()
  try{
   const c=await readImage(f)
   if(mask){
    const g=c.getContext('2d')!,d=g.getImageData(0,0,c.width,c.height)
    mask.forEach((a,i)=>{d.data[i*4+3]=a})
    g.putImageData(d,0,0)
   }
   const product=await cutProduct(c,mask?'透明图':method,abort.signal,false)
   abort.signal.throwIfAborted()
   back(product.image);keepPrior(false);say('已读取背照，提交时按衣物外轮廓对齐。')
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 const pending=useRef<AbortController|null>(null)
 useEffect(()=>()=>pending.current?.abort(),[])
 const canvas=useRef<HTMLCanvasElement>(null),source=useRef<HTMLCanvasElement|null>(null),file=useRef<File|null>(null),resumed=useRef(false)
 const [scene,set]=useState<Scene>({layers:[],line:[]}),[selected,select]=useState(0)
 const [undo,history]=useState<Scene[]>([]),[busy,wait]=useState(false),[note,say]=useState('')
 const [mode,tool]=useState('移动'),[threshold,level]=useState(46),[usage,permit]=useState('')
 const [thread,threadColor]=useState('#fff3d9'),[weight,thickness]=useState(2)
 const [reach,setReach]=useState(12),[protect,setProtect]=useState(true)
 const [solo,isolateLayer]=useState(false)
 const [lineIndex,chooseLine]=useState(0)
 const drag=useRef<{id:number,index:number,points:XY[],before:Scene,radius:number}|null>(null)
 const [redo,future]=useState<Scene[]>([])
 const slider=useRef<Scene|null>(null)
 const seed=useRef<XY|undefined>(undefined)
 function update(next:Scene,before=scene){
  if(!slider.current||slider.current===before)history(p=>[...p.slice(-19),before])
  future([]);set(next)
 }
 function step(forward:boolean){
  const stack=forward?redo:undo
  const next=stack.at(-1)!
  if(forward){history([...undo,scene]);future(stack.slice(0,-1))}
  else{future([...redo,scene]);history(stack.slice(0,-1))}
  set(next);select(Math.min(selected,next.layers.length-1))
 }
 function show(next:Scene){
  const ctx=canvas.current!.getContext('2d')!
  ctx.clearRect(0,0,N,N);ctx.drawImage(render(solo&&next.layers[selected]?{layers:[next.layers[selected]],line:[]}:next),0,0)
 }
 useEffect(()=>{show(sculptPreview?{...scene,layers:sculpted(scene.layers,scene.pulls)}:scene)},[scene,sculptPreview,solo,selected])
 function reset(mask:Uint8ClampedArray){
  update({layers:[masked(source.current!,mask)],line:[]});select(0);tool('移动')
 }
 function strip(value:number,point?:XY){
  seed.current=point
  const ctx=source.current!.getContext('2d')!
  reset(isolate(ctx.getImageData(0,0,N,N),value,point))
  say('按背景色提取。孔洞或反光处可用恢复笔修正。')
 }
 async function load(f:File,resume=false,mask?:Uint8ClampedArray,replace=false){
  replaceCurrent(replace);isolateLayer(false);chooseLine(0)
  previewSculpt(false);wait(true);say('正在本机提取…');permit('');history([]);future([]);seed.current=undefined
  try{
   if(f.size>12*1024*1024)throw Error('请使用 12 MiB 以内的图片')
   const im=await decode(dataURL(new Uint8Array(await f.arrayBuffer())))
   const c=blank(),ctx=c.getContext('2d',{willReadFrequently:true})!
   const k=N/Math.max(im.width,im.height)
   ctx.drawImage(im,(N-im.width*k)/2,(N-im.height*k)/2,im.width*k,im.height*k)
   source.current=c;file.current=f;resumed.current=resume
   back(undefined);keepPrior(!!(resume&&previous?.rear&&!previous.estimated))
   wear(resume&&previous?.label||'自制首饰');fit(resume&&previous?.kind||'upper')
   if(mask){reset(mask);say('已提取实物。请检查边缘、孔洞与反光处。')}
   else if(resume&&saved?.layers.length){
    const layers=await restore(saved.layers)
    if(saved.raw){
     const raw=await (await fetch(saved.raw)).blob()
     file.current=new File([raw],'原始照片')
     const im=await decode(saved.raw),k=N/Math.max(im.width,im.height)
     ctx.clearRect(0,0,N,N)
     ctx.drawImage(im,(N-im.width*k)/2,(N-im.height*k)/2,im.width*k,im.height*k)
    }
    set({layers,line:saved.line,pulls:saved.pulls});select(0);tool('移动');say('已还原独立分片与走线。')
   }else if(resume){
    if(sections){
     const layers=sections.map(r=>{
      const img=blank(),g=img.getContext('2d')!
      g.beginPath();r.forEach(([x,y])=>g.lineTo(x*N,y*N));g.closePath();g.clip();g.drawImage(c,0,0)
      return {img,w:1,h:1,x:0,y:0}
     })
     set({layers,line:[]});select(0);tool('移动')
    }else reset(maskOf(c))
    say('已读取工作台图样。重叠区域仅保留可见表面。')
   }
   else if(!jewel){
    try{reset(await garment(c));say('已按衣物分区提取。请检查漏选和原图遮挡。')}
    catch{strip(threshold,[Math.floor((N-im.width*k)/2)+3,Math.floor((N-im.height*k)/2)+3])}
   }else strip(threshold,[Math.floor((N-im.width*k)/2)+3,Math.floor((N-im.height*k)/2)+3])
   history([])
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 const layer=scene.layers[selected]
 const lines=layer?.stitches??[]
 const focused=Math.min(lineIndex,lines.length-1)
 const current=lines[focused]
 function styleStitch(patch:{color?:string,weight?:number}){
  change({...layer,stitches:lines.map((s,i)=>i===focused?{...s,...patch}:s)})
 }
 function change(l:Layer,prior=scene,index=selected){update({...prior,layers:prior.layers.map((a,i)=>index===i?l:a)},prior)}
 function addDye(hex:string){
  const groups=layer.dyes??[]
  if(groups.some(d=>d.from===hex)){say('这个色组已在列表中，可直接调整目标色。');return}
  if(groups.length>=8){say('每片最多 8 组，请先移除不需要的色组。');return}
  change({...layer,tint:undefined,gradient:undefined,dyes:[...groups,{from:hex,to:hex,radius:58}]})
  say('已添加第 '+(groups.length+1)+' 组。修改右侧目标色即可更换同色花纹。')
 }
 function separate(selection?:Uint8ClampedArray,shirt=false){
  try{
   const slots=photoLimit-scene.layers.length+1
   if(slots<2)throw Error('分片数量已达上限。')
   const alpha=maskOf(layer.img)
   const masks=shirt?sleeves(alpha,N,widthBias):selection?partition(alpha,selection):islands(alpha,N,slots)
   if(masks.length>slots)throw Error('拆袖需要两个空闲分片。')
   const center=pivotOf(layer)
   const underlay=selection&&fill&&!jewel
   const parts=masks.map((m,i)=>{
    const img=masked(layer.img,m).img
    if(!i&&underlay){
     const g=img.getContext('2d')!,frame=g.getImageData(0,0,N,N)
     frame.data.set(fillUnderlay(frame,masks[1]));g.putImageData(frame,0,0)
    }
    const part={...layer,img,name:shirt?['衣身','原图左袖','原图右袖'][i]:i?undefined:layer.name,
     cuff:layer.cuff??(shirt&&i?sleeveJoint(m,N):undefined),estimatedFill:layer.estimatedFill||(!i&&underlay)||undefined}
    const placed=replacePivot(part,center,pivotOf(part))
    if(!jewel)boundary(outlineMask(render({layers:[placed],line:[]})),N,N,256)
    return placed
   })
   update({...scene,layers:scene.layers.flatMap((l,i)=>i===selected?parts:[l])})
   select(selected+1);tool('移动')
   say(shirt?'已按正面轮廓估计袖窿。检查三片，偏差大时退一步调整宽度。':'已拆为 '+parts.length+' 片。'+(underlay?'原位底布按周围颜色估算，未恢复隐藏纹理。':'可以分别命名、移动和换色，未拆出的细点保留在原片。'))
  }catch(e){say((e as Error).message)}
 }
 function reorder(to:number,copy=false){
  const layers=scene.layers.slice()
  if(!copy)layers.splice(selected,1)
  layers.splice(to,0,copy?{...layer,x:layer.x+24,y:layer.y+24}:layer)
  update({...scene,layers});select(to);tool('移动')
 }
 function pos(e:React.PointerEvent<HTMLCanvasElement>):XY{
  const r=e.currentTarget.getBoundingClientRect()
  return [Math.max(0,Math.min(N-1,Math.round((e.clientX-r.left)*N/r.width))),Math.max(0,Math.min(N-1,Math.round((e.clientY-r.top)*N/r.height)))]
 }
 function draw(e:React.PointerEvent<HTMLCanvasElement>,end=false){
  const g=drag.current
  if(!g||g.id!==e.pointerId)return
  const point=pos(e),[x,y]=point,[a,b]=g.points[0]
  g.points.push(point)
  const original=g.before.layers[g.index]
  if(end)drag.current=null
  if(mode==='局部塑形'){
   if(!end){
    show(g.before)
    const ctx=canvas.current!.getContext('2d')!
    ctx.save();ctx.strokeStyle='#168574';ctx.lineWidth=3
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.stroke()
    ctx.beginPath();ctx.arc(a,b,N*g.radius*Math.sqrt(original.w*original.h),0,2*Math.PI);ctx.stroke()
    ctx.restore()
    return
   }
   show(g.before)
   if(Math.hypot(x-a,y-b)<2)return
   try{
    const shaping=shapeLayer(original,pivotOf(original),[a,b],point,g.radius)
    change({...original,shaping},g.before,g.index)
    say(g.radius<reach/100?'已缩小笔刷，避开相邻分片。':'已调整当前片。')
   }catch(e){say((e as Error).message)}
   return
  }
  if(mode==='编辑走线'){
   const stitches=shiftStitch(original,pivotOf(original),focused,[a,b],point)
   const moved={...original,stitches}
   if(end){
    if(x!==a||y!==b)change(moved,g.before,g.index)
    else show(scene)
   }else show({...g.before,layers:g.before.layers.map((l,i)=>i===g.index?moved:l)})
   return
  }
  if(mode==='移动'){
   const moved={...original,x:original.x+x-a,y:original.y+y-b}
   if(end){
    if(x!==a||y!==b)change(moved,g.before,g.index)
    else show(scene)
   }else show({...g.before,layers:g.before.layers.map((l,i)=>i===g.index?moved:l)})
   return
  }
  const ctx=canvas.current!.getContext('2d')!
  ctx.beginPath();ctx.moveTo(...g.points.at(-2)!);ctx.lineTo(x,y)
  ctx.strokeStyle=mode==='剪开'?'#d33335':'#0d967d';ctx.lineWidth=mode==='擦除'||mode==='恢复'?18:3;ctx.stroke()
  if(!end)return
  try{
   const pivot=pivotOf(original)
   const points=g.points.map(p=>toLocal(original,pivot,p))
   if(mode==='走线'){
    if((original.stitches?.length??0)>=12)throw Error('每片最多 12 条走线。')
    if(!g.points.some(p=>hitLayer(original,p)))throw Error('请在选中的分片上走线。')
    const path=points.length<=2048?points:Array.from({length:2048},(_,i)=>points[Math.round(i*(points.length-1)/2047)])
    chooseLine(original.stitches?.length??0)
    change({...original,stitches:[...original.stitches??[],{points:path,color:thread,weight}]},g.before,g.index)
    return
   }
   const keep=(img:HTMLCanvasElement)=>replacePivot({...original,img},pivot,pivotOf({...original,img}))
   if(mode==='剪开'){
    if(Math.hypot(x-a,y-b)<10)throw Error('请划过所选区域。')
    if(scene.layers.length>=photoLimit)throw Error('最多保留十六块')
    const parts=splitMask(maskOf(original.img),N,points).map(m=>keep(masked(original.img,m).img))
    update({...g.before,layers:g.before.layers.flatMap((l,i)=>i===g.index?parts:[l])},g.before)
    say('已沿轨迹分开两侧，端点向画布边缘延伸。选择分片移动或缩放。');tool('移动')
   }else{
    const flat=blank(),c=flat.getContext('2d')!
    c.drawImage(original.img,0,0)
    c.globalCompositeOperation=mode==='擦除'?'destination-out':'source-over'
    c.lineWidth=18;c.lineCap=c.lineJoin='round'
    c.strokeStyle=mode==='恢复'?c.createPattern(source.current!,'no-repeat')!:'#000'
    c.beginPath();points.forEach(v=>c.lineTo(...v));c.stroke()
    change(keep(flat),g.before,g.index)
   }
  }catch(e){show(scene);say((e as Error).message)}
 }
 async function save(){
  wait(true)
  try{
   const projected=sculpted(scene.layers,scene.pulls)
   const out=render({...scene,layers:projected}),rings=jewel?[]:projected.map(l=>boundary(outlineMask(render({layers:[l],line:[]})),N,N,256))
   if(!maskOf(out).some(a=>a>=(jewel?128:32)))throw Error('主体为空，请调整去底强度。')
   async function png(c:HTMLCanvasElement){
    const blob=await new Promise<Blob|null>(done=>c.toBlob(done))
    if(!blob)throw Error('未能生成贴图')
    return new Uint8Array(await blob.arrayBuffer())
   }
   const encoded=new Map<HTMLCanvasElement,Promise<Uint8Array>>()
   const layers=await Promise.all(scene.layers.map(async({img,...transform})=>{
    if(!encoded.has(img))encoded.set(img,png(img))
    return {...transform,bytes:await encoded.get(img)!}
   }))
   const abort=pending.current=new AbortController()
   say('正在本机估计相对深度…')
   const photoDepth=await estimateDepth(out,abort.signal).catch(e=>{console.warn('Depth fallback',e);return undefined})
   if(abort.signal.aborted)return
   let rearBytes:Uint8Array|undefined
   const frontBytes=await png(out)
   if(!jewel){
    let image=rear
    if(prior&&previous?.rear){
     image=blank()
     image.getContext('2d')!.drawImage(await decode(previous.rear),0,0,N,N)
    }
    rearBytes=await png(image?registerBack({image:out},{image}):fabricCanvas(out))
   }
   abort.signal.throwIfAborted()
   pending.current=null
   await commit({photoExtent:!jewel&&resumed.current&&kind===previous?.kind?previous.photoExtent:undefined,pulls:scene.pulls,replaceJewel,wearAs:jewel?wearAs:undefined,photoFit:jewel?undefined:kind,rearBytes,estimatedBack:!jewel&&!rear&&!prior||undefined,photoDepth,file:file.current!,bytes:frontBytes,layers,line:scene.line,rings,jewel,usage:usage as Transfer['usage']})
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 return <div className="orbit">{sheer&&layer&&<Sheer img={layer.img} close={()=>removeGround(false)} apply={img=>{
  change({...layer,img});removeGround(false);say('薄纱已应用到本片，可退一步恢复。背照需单独检查。')
 }}/>}<canvas ref={canvas} width={N} height={N} style={{display:sheer||taking||picking?'none':undefined,touchAction:'none',background:'repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0/24px 24px',cursor:'crosshair'}}
 onPointerDown={e=>{if(!layer||sculptPreview||busy||drag.current||!e.isPrimary||e.button!==0)return
  if(mode==='编辑走线'&&!current)return
  if(mode==='点背景'){strip(threshold,pos(e));return}
  const point=pos(e)
  if(mode==='局部塑形'&&!hitLayer(layer,point)){say('请从当前分片的可见像素开始拖动。');return}
  if(mode==='色组取样'){
   const [x,y]=toLocal(layer,pivotOf(layer),point)
   const data=layer.img.getContext('2d')!.getImageData(Math.floor(x),Math.floor(y),1,1).data
   if(data[3]<32){say('请点选当前分片上的颜色。');return}
   addDye('#'+Array.from(data.subarray(0,3)).map(c=>c.toString(16).padStart(2,'0')).join(''))
   return
  }
  if(mode==='同色拆件'){
   const [x,y]=toLocal(layer,pivotOf(layer),point)
   try{separate(similarRegion(layer.img.getContext('2d')!.getImageData(0,0,N,N),x,y,tolerance))}
   catch(e){say((e as Error).message)}
   return
  }
  let index=selected
  if(mode==='移动'&&!hitLayer(layer,point)){
   if(solo)return
   index=-1
   for(let i=scene.layers.length-1;i>=0;i--)if(hitLayer(scene.layers[i],point)){index=i;break}
   if(index<0)return
   select(index)
  }
  let radius=reach/100
  if(mode==='局部塑形'&&protect&&scene.layers.length>1){
   const others=render({layers:scene.layers.filter((_,i)=>i!==index),line:[]})
   radius=safeRadius(layer,pivotOf(layer),point,radius,maskOf(others))
   if(radius<.005){say('起点与其他片重叠，请换个位置或取消保护拼接边。');return}
  }
  e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,index,before:scene,points:[point],radius}
 }} onPointerMove={e=>draw(e)} onPointerUp={e=>draw(e,true)} onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId){drag.current=null;show(scene)}}}/>
 {sheer?null:picking?<SegmentPhoto part={picking==='part'} source={picking==='part'?layer.img:source.current!} done={m=>{pick(undefined);if(m&&picking==='part')separate(m);else if(m){reset(m);say('已应用所选轮廓，可继续修整或剪开。')}}}/>:taking?<ItemCamera cancel={()=>shoot(undefined)} done={(f,m)=>{
  shoot(undefined)
  if(taking==='back')void addBack(f,m)
  else void load(f,false,m)
 }}/>:<fieldset disabled={busy} style={{maxHeight:'min(580px, 68vh)',overflow:'auto',border:0,minWidth:0}}>
 <button className="primary" onClick={()=>shoot('front')}>拍摄实物 · 开相机</button>
 <input aria-label="迁移原照"  type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value=''}}/>
 {jewel&&existing&&<button onClick={async()=>{const b=await (await fetch(existing)).blob();await load(new File([b],'工作台图样.png'),true,undefined,true)}}>继续编辑当前首饰</button>}
 {existing&&<button onClick={async()=>{const b=await (await fetch(existing)).blob();await load(new File([b],'工作台图样.png'),true)}}>{jewel?'以当前首饰为副本编辑':'继续编辑当前图样'}</button>}
 <p>{jewel?'用纯色背景近照，保留前表面与镂空。厚度为估算。':'支持穿着照自动分区。平铺照可点选背景。只采集可见正面。'}</p>
 {layer&&<>
 {jewel?<><label>试戴位置 <select aria-label="试戴位置" value={wearAs} onChange={e=>wear(e.target.value)}>{['自制首饰',...accessories].map(t=><option key={t}>{t}</option>)}</select></label>
 <p>{wearAs==='耳钉'||wearAs==='耳坠'?'请拍单只并居中取景。试戴时会复制至双耳。':'试戴位置仅控制相机跟随。保留原照造型。'}</p></>:<>
 <button className="primary" disabled={sculptPreview} onClick={()=>removeGround(true)}>薄纱去底 · 保留刺绣</button>
 <label>试穿部位 <select aria-label="试穿部位" value={kind} onChange={e=>fit(e.target.value as Kind)}><option value="upper">上装</option><option value="lower">下装</option><option value="overall">连衣裙</option></select></label>
 <details open={!!rear||prior}><summary>{rear||prior?'已配背照':'补充背面 · 未提供时推测布纹'}</summary>
 <button onClick={()=>shoot('back')}>拍摄背面</button>
 <select aria-label="背照提取" value={method} onChange={e=>methodOf(e.target.value)}>{['商品图','穿搭照','透明图'].map(t=><option key={t}>{t}</option>)}</select>
 <input aria-label="迁移背照" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void addBack(f);e.target.value=''}}/>
 {(rear||prior)&&<><img width="96" alt="背照预览" src={rear?.toDataURL()??previous?.rear}/><button onClick={()=>{back(undefined);keepPrior(false)}}>移除背照</button></>}
 <p>背照与正面需同款同姿态。按行对齐可见布纹，缺失区域参考正面。</p></details></>}
 {!!scene.pulls?.length&&<><p>保留了 {scene.pulls.length} 笔工作台塑形。编辑原片后，提交时按画布位置重新应用。</p>
 <button onClick={()=>previewSculpt(!sculptPreview)}>{sculptPreview?'回到原片编辑':'预览塑形结果'}</button>
 <button onClick={()=>{previewSculpt(false);update({...scene,pulls:undefined})}}>移除塑形</button></>}
 <fieldset disabled={sculptPreview} style={{border:0,padding:0,minWidth:0}}>
 <button onClick={()=>pick('subject')}>点选主体 · SAM 2.1</button>
 <button onClick={()=>strip(threshold)}>按边缘去底</button><button onClick={()=>reset(maskOf(source.current!))}>恢复原图</button>
 <label>去底阈值<input type="range" min="1" max="160" value={threshold} onChange={e=>level(+e.target.value)} onPointerUp={e=>strip(+e.currentTarget.value,seed.current)}/></label>
 {!jewel&&<label><input type="checkbox" checked={fill} onChange={e=>enableFill(e.target.checked)}/>拆件时估算底布 · 仅限内部选区</label>}
 <button disabled={scene.layers.length>=photoLimit} onClick={()=>pick('part')}>拆出部件 · SAM 2.1</button>
 <details className="dyeGroups"><summary>分色改款 · {layer.dyes?.length??0} 组</summary>
 <p>点选原片颜色，统一替换分散的同色花纹。调整色差范围可保留邻近颜色，原片始终保留。</p>
 <button onClick={()=>{try{extract({...photoPalette(layer.img.getContext('2d')!.getImageData(0,0,N,N)),img:layer.img})}catch(e){say((e as Error).message)}}}>自动提取色组</button>
 <button className={mode==='色组取样'?'sel':''} aria-pressed={mode==='色组取样'} onClick={()=>tool(mode==='色组取样'?'移动':'色组取样')}>{mode==='色组取样'?'结束取样':'画面点取色组'}</button>
 {palette?.img===layer.img&&<div>{palette.colors.map(hex=><button key={hex} title={hex} aria-label={'添加色组 '+hex} style={{background:hex,width:32,height:32,padding:0,border:'1px solid #0002'}} onClick={()=>addDye(hex)}/>)}</div>}
 {!!layer.dyes?.length&&(layer.tint||layer.gradient)&&<button onClick={()=>change({...layer,tint:undefined,gradient:undefined})}>整片染色中 · 切回分色</button>}
 {layer.dyes?.map((d,i)=>{
  const patch=(v:Partial<typeof d>)=>change({...layer,tint:undefined,gradient:undefined,dyes:layer.dyes!.map((group,j)=>i===j?{...group,...v}:group)})
  return <div key={d.from} style={{padding:'8px 0',borderBottom:'1px solid #dedcd8'}}>
   <div style={{display:'flex',alignItems:'center',gap:8}}>
   <span style={{width:25,height:25,borderRadius:20,background:d.from,border:'1px solid #0002'}}/>{d.from} →
   <input aria-label={'色组目标色 '+(i+1)} type="color" value={d.to} onChange={e=>patch({to:e.target.value})}/>
   <button aria-label={'删除色组 '+(i+1)} onClick={()=>change({...layer,dyes:layer.dyes!.filter((_,j)=>j!==i)})}>×</button></div>
   <label>色差范围 {d.radius}<input type="range" min={5} max={160} aria-label={'色组范围 '+(i+1)} value={d.radius} onPointerDown={()=>slider.current=scene} onLostPointerCapture={()=>slider.current=null} onChange={e=>patch({radius:+e.target.value})}/></label>
  </div>
 })}
 </details>
 <button disabled={scene.layers.length>=photoLimit} onClick={()=>separate()}>自动拆分独立轮廓</button>
 {!jewel&&kind==='upper'&&<details><summary>按上装轮廓拆袖</summary>
 <p>先去底。适合正面平铺、下摆和双袖轮廓清楚的照片。结果为可修改的图像分片，实际袖窿需另行量取。</p>
 <label>衣身宽度修正 {widthBias}%<input aria-label="衣身宽度修正" type="range" min="-24" max="24" value={widthBias} onChange={e=>measure(+e.target.value)}/></label>
 <button disabled={scene.layers.length>photoLimit-2} onClick={()=>separate(undefined,true)}>拆出衣身和双袖</button></details>}
 <button className={mode==='同色拆件'?'sel':''} disabled={scene.layers.length>=photoLimit} onClick={()=>tool('同色拆件')}>同色拆件</button>
 {mode==='同色拆件'&&<label>点选相连色块 · 色差容限 {tolerance}<input aria-label="色差容限" type="range" min="1" max="128" value={tolerance} onChange={e=>range(+e.target.value)}/></label>}
 {['移动','点背景','擦除','恢复','剪开','走线','局部塑形'].map(t=><button key={t} className={mode===t?'sel':''} onClick={()=>tool(t)}>{t}</button>)}
 {mode==='局部塑形'&&<div>
 {scene.layers.length>1&&<label><input type="checkbox" checked={protect} onChange={e=>setProtect(e.target.checked)}/>保护拼接边 · 遇到相邻片缩小笔刷</label>}
 <label>笔刷半径 <input aria-label="局部塑形半径" type="range" min="4" max="32" value={reach} onChange={e=>setReach(+e.target.value)}/> {reach}%</label>
 <p>从本片拖动，松开变形。圆圈示意影响范围，走线随面料移动。半径按原图宽度计算。</p>
 <button disabled={!layer.shaping?.length} onClick={()=>change({...layer,shaping:layer.shaping?.slice(0,-1)})}>移除本片末笔 · {layer.shaping?.length??0}/24</button>
 <button disabled={!layer.shaping?.length} onClick={()=>change({...layer,shaping:undefined})}>清除本片塑形</button>
 </div>}
 <button className={mode==='编辑走线'?'sel':''} disabled={!current} onClick={()=>tool('编辑走线')}>编辑走线</button>
 {scene.layers.length>1&&<button aria-pressed={solo} className={solo?'sel':''} onClick={()=>isolateLayer(!solo)}>{solo?'显示全部分片':'只看当前片'}</button>}
 {solo&&<p>当前为单片预览，迁移时保留全部分片。</p>}
 {mode==='编辑走线'&&current&&<div>
 <label>选择走线 <select aria-label="选择走线" value={focused} onChange={e=>chooseLine(+e.target.value)}>
 {lines.map((s,i)=><option key={i} value={i}>第 {i+1} 条 · {s.color} · {s.weight}px</option>)}</select></label>
 <label>修改线色 <input aria-label="修改线色" type="color" value={current.color} onChange={e=>styleStitch({color:e.target.value})}/></label>
 <label>修改线宽 <input aria-label="修改线宽" type="range" min="1" max="10" value={current.weight} onPointerDown={()=>slider.current=scene} onLostPointerCapture={()=>slider.current=null} onChange={e=>styleStitch({weight:+e.target.value})}/>{current.weight}</label>
 <button disabled={lines.length>=12} onClick={()=>{
  change({...layer,stitches:[...lines,{...current,points:current.points.map(([x,y]):XY=>[x,y+10])}]})
  chooseLine(lines.length)
 }}>复制走线</button>
 <button onClick={()=>{change({...layer,stitches:lines.filter((_,i)=>i!==focused)});if(lines.length===1)tool('走线')}}>删除所选走线</button>
 <p>拖动画布移动所选走线。超出分片的部分自动裁掉。切回“走线”可继续画。</p>
 </div>}
 <p>移动时可直接拖选图中分片，重叠处优先当前片。走线跟随选中片，重新去底会重置分片。</p>
 {mode==='走线'&&<div><label>线色 <input aria-label="线色" type="color" value={thread} onChange={e=>threadColor(e.target.value)}/></label>
 <label>线宽 <input aria-label="线宽" type="range" min="1" max="10" value={weight} onChange={e=>thickness(+e.target.value)}/> {weight}</label>
 <button disabled={!layer.stitches?.length} onClick={()=>change({...layer,stitches:layer.stitches?.slice(0,-1)})}>移除末条走线 · {layer.stitches?.length??0}/12</button>
 {!!scene.line.length&&<button onClick={()=>update({...scene,line:[]})}>清除旧版画布走线</button>}</div>}
 {scene.layers.map((piece,i)=><button key={i} className={i===selected?'sel':''} onClick={()=>{select(i);chooseLine(0);if(mode==='编辑走线'&&!piece.stitches?.length)tool('走线')}}>分片 {i+1} {piece.name}</button>)}
 {layer.estimatedFill&&<p>含估算底布 · 颜色由相邻区域补出</p>}
 {!jewel&&<div><label>分片面料 <select aria-label="分片面料" value={layer.weave??''} onChange={e=>change({...layer,weave:(e.target.value||undefined) as Layer['weave']})}>
 <option value="">跟随整件</option>{clothLibrary.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
 </select></label>
 {layer.weave&&<small>确认后在三维工作台按分片轮廓模拟织纹与光泽。颜色和报价保持原值。</small>}</div>}
 <label>部件名称 <input value={layer.name??''} maxLength={32} placeholder={jewel?'如主石、吊坠':'如衣领、左袖'} onChange={e=>change({...layer,name:e.target.value})}/></label>
 <div className="photoAdjust" onPointerDown={e=>{if((e.target as HTMLInputElement).type==='range')slider.current=scene}} onPointerUp={()=>slider.current=null} onPointerCancel={()=>slider.current=null} onLostPointerCapture={()=>slider.current=null}>
 {layer.cuff&&<>
 <small>保持肩部位置，单独调整袖口。整片旋转可能使袖山离开衣身。</small>
 <label>袖口横移<input aria-label="袖口横移" type="range" min="-50" max="50" value={layer.cuff.swing} onChange={e=>change({...layer,cuff:{...layer.cuff!,swing:+e.target.value}})}/><output>{layer.cuff.swing}%</output></label>
 <label>下袖长度<input aria-label="下袖长度" type="range" min="55" max="155" value={layer.cuff.length} onChange={e=>change({...layer,cuff:{...layer.cuff!,length:+e.target.value}})}/><output>{layer.cuff.length}%</output></label>
 </>}
 {(['w','h','angle'] as const).map((k,i)=>{
  const title=['宽','高','旋转'][i],value=k==='angle'?layer.angle??0:Math.round(layer[k]*100)
  return <label key={k}>{title}<input type="range" aria-label={'分片'+title} min={i===2?-180:25} max={i===2?180:170} value={value} onChange={e=>{
   const v=+e.target.value
   change(k==='angle'?{...layer,angle:v}:resizeLayer(layer,pivotOf(layer),i===0?v/100:layer.w,i===1?v/100:layer.h))
  }}/><output>{value}{i===2?'°':'%'}</output></label>
 })}
 </div>
 <button className={layer.mirror?'sel':''} aria-pressed={!!layer.mirror} onClick={()=>change({...layer,mirror:!layer.mirror})}>左右镜像</button>
 <button disabled={scene.layers.length>=photoLimit} onClick={()=>reorder(selected+1,true)}>复制分片</button>
 <button disabled={selected===scene.layers.length-1} onClick={()=>reorder(selected+1)}>上移一层</button>
 <button disabled={!selected} onClick={()=>reorder(selected-1)}>下移一层</button>
 <details><summary>分片取色与渐变</summary>
 <button onClick={()=>{
  try{extract({...photoPalette(layer.img.getContext('2d')!.getImageData(0,0,N,N)),img:layer.img})}
  catch(e){say((e as Error).message)}
 }}>分析原片配色</button>
 {palette?.img===layer.img&&<><div>{palette.colors.map(hex=><button key={hex} title={hex} aria-label={'取色 '+hex} style={{background:hex,width:29,height:29}} onClick={()=>change({...layer,tint:hex,gradient:undefined})}/>)}</div>
 {palette.gradient?<button onClick={()=>change({...layer,gradient:palette.gradient,tint:undefined})}>采用估计渐变 {palette.gradient.angle}°</button>:<small>没有明显的线性颜色变化</small>}
 <p>光照和阴影会影响估计。方向按原片向右为 0°，顺时针为正。</p></>}
 {!layer.gradient?<button onClick={()=>change({...layer,tint:undefined,gradient:{from:layer.tint??'#305788',to:'#f2cfac',angle:90}})}>新建渐变</button>:<>
 {(['from','to'] as const).map((k,i)=><label key={k}>{i?'终点色':'起点色'}<input type="color" value={layer.gradient![k]} onChange={e=>change({...layer,gradient:{...layer.gradient!,[k]:e.target.value}})}/></label>)}
 <label>渐变方向 {layer.gradient.angle}°<input aria-label="渐变方向" type="range" min="-180" max="180" value={layer.gradient.angle} onChange={e=>change({...layer,gradient:{...layer.gradient!,angle:+e.target.value}})}/></label></>}
 </details>
 <label>分片染色 <input aria-label="分片染色" type="color" value={layer.tint??'#707d91'} onChange={e=>change({...layer,tint:e.target.value,gradient:undefined})}/></label>
 <button disabled={!layer.tint&&!layer.gradient&&!layer.dyes?.length} onClick={()=>change({...layer,tint:undefined,gradient:undefined,dyes:undefined})}>还原色彩</button>
 <button onClick={()=>change({...layer,x:0,y:0,w:1,h:1,angle:0,mirror:false,cuff:layer.cuff&&{...layer.cuff,swing:0,length:100}})}>复位分片</button>
 <button disabled={scene.layers.length===1} onClick={()=>{update({...scene,layers:scene.layers.filter((_,i)=>i!==selected)});select(0)}}>删除分片</button>
 <button disabled={!undo.length} onClick={()=>step(false)}>退一步</button>
 <button disabled={!redo.length} onClick={()=>step(true)}>进一步</button>
 </fieldset><p>最多 {photoLimit} 片。拆件保留原片的变换与走线。超出画布的部分不显示。</p>
 {replaceJewel&&<p>更新当前首饰，保留位置与叠加部件。原实测宽度失效，局部涂层请重新核对。可一次撤销。</p>}
 <p>{guest?'常规编辑留在浏览器。点选分割经同意后发往本站 AI 服务器。':'照片在本机处理。'}保存和导出工程包含原照及被遮挡区域，分享前请检查隐私。</p>
 <select aria-label="迁移用途"  value={usage} onChange={e=>permit(e.target.value)}><option value="">确认使用授权</option><option value="personal">个人使用</option><option value="commercial">商业使用</option></select>
 <button className="primary" disabled={!usage} onClick={()=>void save()}>{replaceJewel?'确认更新当前首饰':'确认迁移至工作台'}</button></>}
 <p role="status">{note}</p></fieldset>}</div>
}
