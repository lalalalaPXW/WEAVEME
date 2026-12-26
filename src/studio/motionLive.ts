import type {NormalizedLandmark} from '../../vendor/pose/vision_bundle.mjs'
import {outfitEars,earOptions} from './outfitEars'
import {acceptSample} from './clipTools'
import {collarBox,collarInsert,type Insert} from './collarInsert'
import {recolor} from './Fibre'
import {liveEdges} from './liveEdges'
import {alignUpper} from './alignUpper'
import {euro} from '../modules/surface'
import {tracker,segmentation,occlude} from './LiveTry'
import {motionFitter,garmentRegion,type OutfitSlot} from './motionFit'
import {surface,readImage} from './TryImage'
import {decode,photo} from './media'

export type ClipFrame={raw:HTMLCanvasElement,look:HTMLCanvasElement,layer?:ImageData,time:number}
type Slot='A'|'B'
export type Options={slots:Record<Slot,OutfitSlot>,active:Slot,mode:'single'|'pair'|'original'|'layers',split:number,lining?:string,edges:boolean,insert?:Insert}
export type Playback={source:'camera'|'file'|'photo'|'',paused:boolean,time:number,duration:number,sampled?:number,ended?:boolean}
export const stopped:Playback={source:'',paused:true,time:0,duration:0}
const stopTracks=(stream:MediaStream|null)=>stream?.getTracks().forEach(t=>t.stop())
type Fitter=ReturnType<typeof motionFitter>
type Inset={frame:number,color:string,count:number,x:number,y:number,ctx:CanvasRenderingContext2D}
type Frame={inset?:Inset,ears?:{id:string,paint:ReturnType<typeof outfitEars>},edge?:CanvasRenderingContext2D,layer:CanvasRenderingContext2D,fitter:Fitter,slot:OutfitSlot,frame:number}

export function motionLive(canvas:HTMLCanvasElement,status:(text:string)=>void,playback:(state:Playback)=>void){
 const video=document.createElement('video')
 video.muted=true;video.playsInline=true;video.loop=true;video.preload='auto'
 const byVideo=typeof video.requestVideoFrameCallback==='function'
 let presented=false,callback:number|undefined,shownTime=0
 function stopVideo(){
  if(callback!==undefined)video.cancelVideoFrameCallback(callback)
  presented=false;callback=undefined
 }
 function waitVideo(){
  if(callback!==undefined||dead||state.paused||source!==video)return
  if(!byVideo){schedule();return}
  const id=serial
  callback=video.requestVideoFrameCallback((now,metadata)=>{
   if(id!==serial)return
   callback=undefined
   if(state.paused)return
   presented=true;shownTime=metadata.mediaTime
   // One pose estimate per presented frame even if several controls changed.
   if(!raf)tick(now)
  })
 }
 const ctx=canvas.getContext('2d')!,sample=surface(32,24),small=surface(256,256)
 const grow=liveEdges()
 let reference:ImageData|undefined,edgePixels:ImageData|undefined
 const mask=surface().canvas,arm=surface().canvas,mix=surface().canvas
 let source:HTMLCanvasElement|HTMLImageElement|HTMLVideoElement|undefined
 let capture=surface(1,1),stream:MediaStream|null=null,url='',serial=0,raf=0
 let config:Options,pose:Awaited<ReturnType<typeof tracker>>|undefined,segment:Awaited<ReturnType<typeof segmentation>>|undefined
 let dead=false,loading=false,problem='',state=stopped,filter=euro(),message=''
 let exposure=0,lastTime=-1,stamp=0,frame=0,dirty=false,reset=false
 let joints:NormalizedLandmark[]=[],labels:Uint8Array<ArrayBuffer>|undefined
 let watch:((pose:NormalizedLandmark[],now:number)=>void)|undefined
 let collect=false,limit=12,clip:ClipFrame[]=[]
 const fittings:Partial<Record<Slot,Frame>>={}
 function notify(text:string){if(text!==message){status(text);message=text}}
 function clearFit(key:Slot){fittings[key]?.fitter.dispose();delete fittings[key]}
 function clear(){
  serial++;collect=false;clip=[];delete canvas.dataset.clip;stopVideo();cancelAnimationFrame(raf);raf=0
  video.onloadeddata=video.onerror=video.onseeked=video.onended=null
  video.loop=true;video.playbackRate=1
  stopTracks(stream);stream=null;video.pause();video.srcObject=null
  if(url){video.removeAttribute('src');video.load();URL.revokeObjectURL(url);url=''}
  source=undefined;exposure=0;joints=[];labels=undefined;reference=undefined;lastTime=-1
  clearFit('A');clearFit('B')
  capture=surface(1,1)
  canvas.width=canvas.height=1
  delete canvas.dataset.fit;delete canvas.dataset.ears;delete canvas.dataset.insert
  state=stopped
  if(!dead){playback(state);notify('选择照片、视频或镜头开始试衣')}
 }
 function schedule(){
  if(dead||!source||raf)return
  raf=requestAnimationFrame(tick)
 }
 async function prepare(){
  if(pose||dead||loading)return
  loading=true;problem=''
  try{
   const result=await tracker()
   if(dead){result.close();return}
   pose=result
   const seg=await segmentation().catch(()=>undefined)
   if(dead){seg?.close();return}
   segment=seg
   reset=true
  }catch{problem='本地姿态模型未能启动，请重新选择人物素材'}
  finally{loading=false;dirty=true;schedule()}
 }
 // A slow inference or a paused decoder must not change the damping of
 // a recorded movement. The tracker itself still needs a monotone clock.
 const frameTime=()=>state.source==='file'?lastTime*1000:stamp
 function detect(now:number,w:number,h:number){
  ctx.clearRect(0,0,w,h);ctx.drawImage(capture.canvas,0,0)
  joints=[];labels=undefined;reference=undefined;frame++
  canvas.dataset.frame=String(frame)
  delete canvas.dataset.fit;delete canvas.dataset.ears;delete canvas.dataset.insert
  if(!pose||loading)return
  stamp=Math.max(stamp+1,Math.floor(now))
  const result=pose.detectForVideo(capture.canvas,stamp)
  try{
   const time=frameTime()
   joints=(result.landmarks[0]??[]).map((p,i)=>({...p,x:filter(i*3,p.x,time),y:filter(i*3+1,p.y,time),z:filter(i*3+2,p.z,time)}))
  }finally{result.close()}
  if(!joints.length){
   filter=euro();exposure=0
   for(const cache of Object.values(fittings))if(cache)delete cache.ears
   return
  }
  sample.drawImage(capture.canvas,0,0,32,24)
  if(segment){
   const sw=Math.max(1,Math.round(320*w/Math.max(w,h))),sh=Math.max(1,Math.round(320*h/Math.max(w,h)))
   if(small.canvas.width!==sw||small.canvas.height!==sh){small.canvas.width=sw;small.canvas.height=sh}
   small.drawImage(capture.canvas,0,0,sw,sh)
   try{
    const result=segment.segmentForVideo(small.canvas,stamp)
    try{
     const category=result.categoryMask
     if(category&&category.width===sw&&category.height===sh)labels=category.getAsUint8Array().slice()
    }finally{result.close()}
   }catch{segment.close();segment=undefined}
  }
 }
 function accessories(k:Slot,g:CanvasRenderingContext2D){
  const {look,ears}=config.slots[k],cache=fittings[k]
  if(!ears||look?.type!=='design'||!cache)return 0
  const part=earOptions(look.project.parts).find(p=>p.id===ears.id)
  if(!part)return 0
  if(cache.ears?.id!==ears.id)cache.ears={id:ears.id,paint:outfitEars(part)}
  const mask=labels?{labels,width:small.canvas.width,height:small.canvas.height}:undefined
  return cache.ears.paint(g,joints,ears,frameTime(),mask)
 }
 function lining(k:Slot,g:CanvasRenderingContext2D){
  const f=fittings[k],look=f?.slot.look,mode=config.insert??'auto'
  if(!f||!look||!labels||mode==='off'||garmentRegion(look)==='lower')return 0
  if(config.mode==='layers'&&k==='B'&&config.slots.A.look&&garmentRegion(config.slots.A.look)!=='lower')return 0
  const coat=look.type==='design'?look.project.template.couture:undefined
  if(mode==='auto'&&(!coat||config.lining))return 0
  const color=mode==='dark'?'#252632':mode==='ivory'?'#efe5d0':coat!.base
  if(f.inset?.frame!==frame||f.inset.color!==color){
   const box=collarBox(canvas.width,canvas.height,joints)
   if(!box)return 0
   const {x0,y0,width,height}=box
   const ctx=f.inset?.ctx??surface(width,height)
   if(ctx.canvas.width!==width)ctx.canvas.width=width
   if(ctx.canvas.height!==height)ctx.canvas.height=height
   const projected=f.layer.getImageData(x0,y0,width,height)
   const inset=ctx.createImageData(width,height)
   const count=collarInsert(box,{labels,width:small.canvas.width,height:small.canvas.height},projected.data,inset.data,color,capture.getImageData(x0,y0,width,height).data)
   ctx.putImageData(inset,0,0)
   f.inset={frame,color,count,x:x0,y:y0,ctx}
  }
  const {x,y,ctx,count}=f.inset
  if(count)g.drawImage(ctx.canvas,x,y)
  return count
 }
 function draw(now:number){
  const {width:w,height:h}=canvas
  ctx.clearRect(0,0,w,h);ctx.drawImage(capture.canvas,0,0)
  delete canvas.dataset.fit;delete canvas.dataset.ears;delete canvas.dataset.insert
  if(loading||!pose){notify(problem||'正在本机载入姿态与遮挡模型…');return}
  if(!joints.length){notify('未找到人物，请让肩部和腰部进入画面');return}
  const {active,mode,slots,split}=config
  const keys:Slot[]=mode==='pair'||mode==='layers'?['A','B']:[active]
  const light=sample.getImageData(0,0,32,24)
  const modes:string[]=[]
  // Both sides use the same captured pixels, timestamps, landmarks and mask.
  // Never reuse a previously fitted frame after a tracking failure.
  for(const k of keys){
   const slot=slots[k]
   if(!slot.look){notify('正在准备款式 '+k);return}
   let cache=fittings[k]
   if(!cache)cache=fittings[k]={fitter:motionFitter(slot.look,w,h,state.source==='photo'),slot,frame:-1,layer:surface(w,h)}
   if(cache.frame!==frame||cache.slot.tune!==slot.tune){
    const image=cache.fitter.draw(joints,slot.tune,light,now)
    if(!image){notify('请正对画面，露出双肩和胯部');return}
    const g=cache.layer
    g.clearRect(0,0,w,h);g.drawImage(image,0,0,w,h)
    if(labels){
     const {width,height}=small.canvas
     reference??=small.getImageData(0,0,width,height)
     occlude({labels,width,height,time:stamp,left:true,right:true},small.canvas,mask,arm,mix,joints,g,0,[],false,reference,'sleeveReach' in cache.fitter?cache.fitter.sleeveReach:undefined)
    }
    if(cache.inset)cache.inset.frame=-1
    cache.frame=frame
    if(cache.edge)cache.edge.canvas.dataset.ready=''
   }
   cache.slot=slot
   if(config.edges&&labels&&cache.edge?.canvas.dataset.ready!=='1'){
    const {width,height}=small.canvas
    const edge=cache.edge??=surface(width,height)
    edge.globalCompositeOperation='copy'
    edge.drawImage(cache.layer.canvas,0,0,width,height)
    if(!edgePixels||edgePixels.width!==width||edgePixels.height!==height)edgePixels=edge.createImageData(width,height)
    grow({width,height,labels},edge.getImageData(0,0,width,height),joints,edgePixels,garmentRegion(slot.look))
    edge.putImageData(edgePixels,0,0)
    edge.canvas.dataset.ready='1'
   }
   modes.push(k+' '+cache.fitter.mode)
  }
  const divider=w*split/100
  let count=0,inserted=0
  if(config.lining&&labels){
   const hip=Math.min(joints[23].visibility,joints[24].visibility)>.45?(joints[23].y+joints[24].y)*.5:1
   const base=capture.getImageData(0,0,w,h)
   exposure=recolor(base,labels,small.canvas.width,small.canvas.height,config.lining,hip,exposure)
   const x=mode==='original'?Math.round(divider):0
   ctx.putImageData(base,0,0,x,0,w-x,h)
  }
  for(const k of keys){
   ctx.save()
   if(mode==='pair'||mode==='original'){
    ctx.beginPath()
    if(mode==='pair'&&k==='A')ctx.rect(0,0,divider,h)
    else ctx.rect(divider,0,w-divider,h)
    ctx.clip()
   }
   const fitted=fittings[k]!
   inserted+=lining(k,ctx)
   if(config.edges&&labels&&fitted.edge&&!(mode==='layers'&&k==='B'&&garmentRegion(slots.A.look!)===garmentRegion(slots.B.look!))){
    ctx.drawImage(fitted.edge.canvas,0,0,w,h)
   }
   ctx.drawImage(fitted.layer.canvas,0,0)
   if(mode!=='layers')count+=accessories(k,ctx)
   ctx.restore()
  }
  if(mode==='pair'||mode==='original'){
   ctx.fillStyle='#ffffffed'
   ctx.fillRect(Math.round(divider)-1,0,2,h)
  }
  if(mode==='layers')count=accessories(slots.B.ears?'B':'A',ctx)
  if(keys.some(k=>slots[k].ears))canvas.dataset.ears=String(count)
  canvas.dataset.insert=String(inserted)
  canvas.dataset.fit=modes.join(mode==='layers'?' + ':' / ')
  canvas.dataset.mask=labels?'on':'off'
  notify(modes.join(' · ')+'  /  '+(labels?'手臂遮挡':'基础跟随')+(canvas.dataset.ears?(count?' · 耳坠 '+count:' · 耳位不清或被挡'):'')+(state.paused?'  /  定格':'  /  跟随中'))
 }
 function retainFrame(time:number){
  if(acceptSample(clip.at(-1)?.time,time,!!canvas.dataset.fit)){
   const scale=Math.min(1,640/Math.max(canvas.width,canvas.height))
   const copy=(image:HTMLCanvasElement)=>{
    const out=surface(Math.round(canvas.width*scale),Math.round(canvas.height*scale))
    out.drawImage(image,0,0,out.canvas.width,out.canvas.height)
    return out.canvas
   }
   // Keep the true garment coverage for filling sleeve gaps in a single look.
   const cloth=config.mode==='single'?fittings[config.active]?.layer.canvas:undefined
   const layer=cloth?copy(cloth):undefined
   clip.push({raw:copy(capture.canvas),look:copy(canvas),layer:layer?.getContext('2d')?.getImageData(0,0,layer.width,layer.height),time})
   canvas.dataset.clip=String(clip.length)
   state={...state,sampled:clip.length,time}
   if(clip.length===limit){pause();return true}
   playback(state)
  }
  return false
 }
 function tick(now:number){
  raf=0
  if(!source||dead)return
  try{
   const movie=source===video
   if(movie&&(video.seeking||video.readyState<2)){waitVideo();return}
   const time=movie?(presented&&state.source==='file'?shownTime:video.currentTime):0
   const next=reset||lastTime<0||movie&&!state.paused&&(byVideo?presented:time!==lastTime)
   presented=false
   // Let the decoder advance between samples. Holding the video clock
   // during synchronous pose, mask and garment work avoids losing the
   // rest of a short file when a single inference takes hundreds of ms.
   const sampling=next&&collect&&state.source==='file'&&!state.paused&&!state.ended&&clip.length<limit
   // Initial model setup and the first shader compilation can easily
   // outlast a short movie. Release its clock only after showing frame one.
   const opening=state.source==='file'&&lastTime<0&&!state.paused
   if(opening&&loading)return
   if(sampling||opening)video.pause()
   if(next){
    if(reset||time<lastTime){
     filter=euro()
     // Recreate the garment dynamics too. A seek can move forward by
     // less than the simulation timeout, yet refer to an unrelated pose.
     clearFit('A');clearFit('B')
    }
    reset=false;lastTime=time
    const w=canvas.width,h=canvas.height
    capture.globalCompositeOperation='copy';capture.drawImage(source,0,0,w,h)
    detect(now,w,h)
    if(!state.paused&&state.source==='camera')watch?.(joints,stamp)
    if(movie&&state.source==='file'&&Math.abs(state.time-time)>.09){
     state={...state,time,duration:Number.isFinite(video.duration)?video.duration:state.duration};playback(state)
    }
   }
   if(next||dirty)draw(frameTime())
   if(sampling){
    if(retainFrame(time))return
    if(video.ended){finish();return}
    resume()
   }else if(opening)resume()
   dirty=false
  }catch(e){
   delete canvas.dataset.fit;delete canvas.dataset.ears;delete canvas.dataset.insert
   notify(e instanceof Error?e.message:'试衣暂不可用，请换款')
   if(!state.paused)pause()
   return
  }
  waitVideo()
 }
 function begin(input:NonNullable<typeof source>,kind:Playback['source']){
  const w=input instanceof HTMLVideoElement?input.videoWidth:input.width,h=input instanceof HTMLVideoElement?input.videoHeight:input.height
  if(!w||!h){clear();notify('画面读取失败，请换一个文件');return}
  const scale=Math.min(1,960/Math.max(w,h))
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
  capture=surface(canvas.width,canvas.height)
  source=input;reset=true
  state={source:kind,time:0,paused:kind==='photo',duration:kind==='file'&&Number.isFinite(video.duration)?video.duration:0}
  playback(state);void prepare();schedule()
 }
 async function change(input:File|'camera'|'sample'){
  clear()
  const id=serial
  notify(input==='camera'?'等待镜头授权…':'正在读取本机素材…')
  try{
   if(input==='sample'||input!=='camera'&&input.type.startsWith('image/')){
    const image=input==='sample'?await decode(photo('wear')):await readImage(input)
    if(id===serial)begin(image,'photo')
    return
   }
   const kind=input==='camera'?'camera':'file'
   if(input==='camera'){
    const live=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:720},height:{ideal:960}}})
    if(id!==serial){stopTracks(live);return}
    stream=live
    for(const t of live.getTracks())t.onended=()=>{if(id===serial)clear()}
   }else{
    if(!input.type.startsWith('video/'))throw Error('请选择视频或人物照片')
    url=URL.createObjectURL(input)
   }
   video.onloadeddata=()=>{
    if(id!==serial||source===video)return
    if(kind==='file')video.pause()
    begin(video,kind)
   }
   video.onerror=()=>{if(id===serial){clear();notify('视频无法解码，请改用浏览器支持的 MP4 或 WebM')}}
   video.onseeked=()=>{if(id===serial){reset=true;schedule()}}
   video.onended=()=>{if(id===serial&&collect)finish()}
   if(stream)video.srcObject=stream
   else video.src=url
   await video.play()
  }catch(e){
   if(e instanceof DOMException&&e.name==='AbortError'&&(collect||state.paused||source===video&&video.paused))return
   if(id!==serial)return
   clear();notify(input==='camera'?'未获得镜头画面，可改用本地文件':e instanceof Error?e.message:'素材读取失败')
  }
 }
 function resume(){
  const id=serial
  void video.play().catch(e=>{
   if(id!==serial||state.paused||e.name==='AbortError')return
   stopVideo();state={...state,paused:true};playback(state);notify('视频未能继续播放，请重试')
  })
 }
 function finish(){
  stopVideo();video.pause()
  state={...state,paused:true,ended:true,sampled:clip.length}
  playback(state);dirty=true;schedule()
 }
 function resetSamples(){
  clip=[];delete canvas.dataset.clip
  state={...state,sampled:collect?0:undefined,ended:false}
  playback(state)
 }
 function startSamples(value:boolean,count=12,restart=false){
  if(state.source!=='file')return
  limit=count===24?24:12;collect=value
  video.loop=!value
  // Give the decoder a larger window to present each frame on busy devices.
  // The stored timestamps and export cadence still come from the source.
  video.playbackRate=value ? .5 : 1
  resetSamples()
  if(!value)return
  if(restart||video.ended){
   stopVideo();video.pause();video.currentTime=0;reset=true
  }else if(!reset&&!dirty&&!video.seeking&&lastTime>=0){
   // Start at the frame the user can actually see, even when paused.
   retainFrame(lastTime)
  }
  if(state.paused){
   state={...state,paused:false}
   playback(state)
   if(!reset)resume()
  }
  schedule()
 }
 function pause(){
  if(!state.source||state.source==='photo')return
  state={...state,paused:!state.paused}
  if(state.paused){stopVideo();video.pause()}
  else{
   if(collect&&(state.ended||clip.length>=limit))startSamples(false)
   resume()
  }
  dirty=true;playback(state);schedule()
 }
 window.addEventListener('pagehide',clear)
 return {change,pause,clear,
  collect:startSamples,
  clip(){
   if(state.source!=='file'||clip.length<2)throw Error('请先播放一小段肩腰清晰的视频，收集至少两帧')
   if(!state.paused)pause()
   return clip.slice()
  },
  observe(callback?:typeof watch){watch=callback},
  seek(time:number){if(state.source==='file'){if(collect)resetSamples();if(!state.paused)pause();video.currentTime=time;state={...state,time};playback(state)}},
  freeze(){
   if(!canvas.dataset.fit||!source||!joints.length||video.seeking)throw Error('请等衣物跟随稳定后再定格')
   const keys:Slot[]=config.mode==='layers'?['A','B']:[config.active]
   const {width:w,height:h}=canvas
   const photo=surface(w,h),layer=surface(w,h),preview=surface(w,h)
   photo.drawImage(capture.canvas,0,0)
   const regions=keys.map(k=>{
    const f=fittings[k]
    if(!f||f.frame!==frame||!f.slot.look||f.slot!==config.slots[k])throw Error('款式正在更新，请稍后重试')
    lining(k,layer)
    layer.drawImage(f.layer.canvas,0,0)
    return garmentRegion(f.slot.look)
   })
   if(!state.paused)pause()
   if(config.mode==='single'||config.mode==='layers')preview.drawImage(canvas,0,0)
   else{
    preview.drawImage(photo.canvas,0,0)
    const edge=fittings[config.active]?.edge
    if(config.edges&&labels&&edge)preview.drawImage(edge.canvas,0,0,w,h)
    preview.drawImage(layer.canvas,0,0)
    accessories(config.active,preview)
   }
   return {photo:photo.canvas,layer:layer.canvas,preview:preview.canvas,kind:regions.every(t=>t===regions[0])?regions[0]:'overall' as const,
    label:keys.map(k=>k+' · '+config.slots[k].look!.name).join(' + ')}
  },
  align(){
   const cache=fittings[config.active]
   if(!labels||!joints.length||cache?.frame!==frame)throw Error('请先让双肩和上身完整入镜')
   const {look,tune}=cache.slot
   if(look&&(look.type==='glb'?look.kind==='lower':look.project.template.photoFit==='lower'||['cut8','cut9'].includes(look.project.template.id)))throw Error('下装请用衣宽和上下滑杆对位')
   const {width:w,height:h}=small.canvas
   const outline=surface(w,h)
   outline.drawImage(cache.layer.canvas,0,0,w,h)
   const current={ease:tune.width,x:tune.x/100,y:tune.y/100}
   const next=alignUpper({width:w,height:h,labels},outline.getImageData(0,0,w,h).data,joints,current)
   if(!next)throw Error('上衣轮廓不够清晰，请正对镜头或手动调节')
   return {...tune,width:next.ease,x:Math.round(next.x*100),y:Math.round(next.y*100)}
  },
  configure(next:Options){
   for(const k of ['A','B'] as const)if(config?.slots[k].look!==next.slots[k].look)clearFit(k)
   if(collect)resetSamples()
   config=next;dirty=true;schedule()
  },
  close(){dead=true;clear();pose?.close();segment?.close();window.removeEventListener('pagehide',clear)}
 }
}
