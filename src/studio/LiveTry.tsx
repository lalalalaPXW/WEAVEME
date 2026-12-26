import {digits,defaultPlacement,fingerFit,ringGesture} from './fingerFit'
import {clothTransfer} from './clothTransfer'
import {liveEdges,shoulderMask,refineOcclusion} from './liveEdges'
import {shirtFrame} from './shirtFrame'
import {alignUpper,type Placement} from './alignUpper'
import {cutHands} from './handOcclusion'
import {matteStream,reuseCloth} from './matte'
import {recolor} from './Fibre'
import {Movie} from './Movie'
import {prepareStudio} from './MaterialFactory'
import {hand,orbitGesture} from './gestures'
import {coatChart,fitCoat} from './coatFit'
import {cameraScene} from './CameraScene'
import {useEffect,useRef,useState,type RefObject} from 'react'
import {ImageSegmenter,HandLandmarker,PoseLandmarker,type NormalizedLandmark} from '../../vendor/pose/vision_bundle.mjs'
import type {Project} from '../contracts'
import {euro,fitPose,fitScreenshot,renderer} from '../modules/surface'
import {download} from './media'

const assets=(globalThis as {poseAssets?:Record<string,string>}).poseAssets
const bytes=(name:string)=>Uint8Array.from(atob(assets![name]),s=>s.charCodeAt(0))
const urls=new Map<string,string>()
function resource(name:string,type:string){
 if(!assets)return './pose/'+name
 if(!urls.has(name))urls.set(name,URL.createObjectURL(new Blob([bytes(name)],{type})))
 return urls.get(name)!
}
export const vision=()=>({
 wasmLoaderPath:resource('vision_wasm_internal.js','text/javascript'),
 wasmBinaryPath:resource('vision_wasm_internal.wasm','application/wasm')
})
export async function model(name:string){
 return {modelAssetBuffer:assets?bytes(name):new Uint8Array(await (await fetch('./pose/'+name)).arrayBuffer())}
}
export async function tracker(){
 await prepareStudio()
 return PoseLandmarker.createFromOptions(vision(),{baseOptions:await model('pose.task'),runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.48,minTrackingConfidence:.5})
}
export async function handTracker(){
 return HandLandmarker.createFromOptions(vision(),{baseOptions:await model('hand.task'),runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.43,minHandPresenceConfidence:.44,minTrackingConfidence:.45})
}
export async function segmentation(){
 return ImageSegmenter.createFromOptions(vision(),{baseOptions:await model('segment.tflite'),runningMode:'VIDEO',outputCategoryMask:true,outputConfidenceMasks:false})
}
type Matte=NonNullable<ReturnType<ReturnType<typeof matteStream>['read']>>
export function occlude(prediction:Matte,video:HTMLCanvasElement,mask:HTMLCanvasElement,arm:HTMLCanvasElement,mix:HTMLCanvasElement,pose:NormalizedLandmark[],surface:CanvasRenderingContext2D,transfer:number,tracked:NormalizedLandmark[][],trim:boolean,reference?:ImageData,reach:number|readonly [number,number]=1){
  const {width:w,height:h,labels:data,left,right}=prediction
  if(mask.width!==w||mask.height!==h){
   mask.width=arm.width=mix.width=w;mask.height=arm.height=mix.height=h
  }
  const area=arm.getContext('2d',{willReadFrequently:true})!
  area.clearRect(0,0,w,h)
  area.lineCap='round';area.lineWidth=Math.max(8,Math.abs(pose[11].x-pose[12].x)*w*.33)
  for(const i of [13,14]){
   if(i===13?!left:!right)continue
   const a=pose[i],b=pose[i+2],c=pose[i+4]
   if(Math.max(a.visibility,b.visibility)<.36||Math.min(a.z,b.z)>(pose[11].z+pose[12].z)*.5+.03)continue
   // A long sleeve covers the forearm. Start the rounded mask just
   // beyond its cuff, accounting for the round cap radius.
   const length=Math.hypot((b.x-a.x)*w,(b.y-a.y)*h)
   const sleeveReach=typeof reach==='number'?reach:reach[i-13]
   const start=sleeveReach>1?Math.min(1.38,sleeveReach-1+area.lineWidth*.46/Math.max(1,length)):0
   area.beginPath();area.moveTo((a.x+(b.x-a.x)*start)*w,(a.y+(b.y-a.y)*start)*h)
   if(start<1)area.lineTo(b.x*w,b.y*h)
   if(c.visibility>.35)area.lineTo(c.x*w,c.y*h)
   area.stroke()
   const palm=tracked.find(m=>Math.hypot(m[0].x-b.x,m[0].y-b.y)<.07)
   if(palm){
    area.save()
    area.lineWidth=Math.max(5,Math.hypot((palm[5].x-palm[17].x)*w,(palm[5].y-palm[17].y)*h)*.36)
    area.beginPath()
    for(const n of [0,1,5,9,13,17])area.lineTo(palm[n].x*w,palm[n].y*h)
    area.closePath();area.fill()
    for(const start of [1,5,9,13,17]){
     area.moveTo(palm[start].x*w,palm[start].y*h)
     for(let n=start+1;n<=start+3;n++)area.lineTo(palm[n].x*w,palm[n].y*h)
    }
    area.stroke();area.restore()
   }
  }
  const pixels=area.getImageData(0,0,w,h)
  if(transfer>0){
   // Extract local contrast only inside the original garment. No camera RGB is baked into the texture.
   area.drawImage(video,0,0,w,h)
   const src=area.getImageData(0,0,w,h)
   area.filter='blur('+Math.max(3,w*.016)+'px)'
   area.drawImage(video,0,0,w,h);area.filter='none'
   const avg=area.getImageData(0,0,w,h).data
   const d=src.data
   // Measure clothing only. Limit contrast so deep shadows and prints
   // cannot stamp their colors onto the new cloth.
   const histogram=new Uint32Array(256)
   let samples=0
   for(let i=0;i<data.length;i+=3)if(data[i]===4){
    const k=i*4
    histogram[(avg[k]+2*avg[k+1]+avg[k+2])>>2]++;samples++
   }
   let middle=0,below=0
   while(middle<255&&(below+=histogram[middle])<samples*.55)middle++
   for(let i=0;i<data.length;i++){
    const k=i*4
    if(data[i]!==4){d[k+3]=0;continue}
    const y=d[k]+2*d[k+1]+d[k+2],base=avg[k]+2*avg[k+1]+avg[k+2]
    const delta=(y-base)/(base+110)
    const shade=Math.max(-.3,Math.min(.12,(base*.25-middle)/(middle+36)))
    d[k]=d[k+1]=d[k+2]=123+(65*Math.tanh(delta*2.35)+65*shade)*Math.max(0,1-Math.abs(delta)*2)
    d[k+3]=255
   }
   area.putImageData(src,0,0)
   // Preserve the destination alpha without two full-size GPU readbacks.
   const g=mix.getContext('2d')!
   g.globalCompositeOperation='copy';g.drawImage(surface.canvas,0,0,w,h)
   g.globalCompositeOperation='soft-light';g.drawImage(arm,0,0)
   // Soft light alone leaves near-white fabric completely unshaded.
   g.globalCompositeOperation='multiply';g.globalAlpha=.20;g.drawImage(arm,0,0);g.globalAlpha=1
   surface.save();surface.globalCompositeOperation='source-atop';surface.globalAlpha=transfer
   surface.drawImage(mix,0,0,surface.canvas.width,surface.canvas.height)
   surface.restore()
  }
  for(let i=0;i<data.length;i++){
   const k=i*4+3
   pixels.data[k]=data[i]===1||data[i]===3||(data[i]===2&&pixels.data[k])?255:0
  }
  const guided=reference&&reference.width===w&&reference.height===h
  if(guided)refineOcclusion(pixels.data,reference.data,w,h)
  if(trim)shoulderMask(prediction,pose,pixels)
  mask.getContext('2d')!.putImageData(pixels,0,0)
  surface.save()
  // Feather a contact shadow into existing cloth only.
  const span=Math.abs(pose[11].x-pose[12].x)*surface.canvas.width
  if(!trim&&span>45){
   surface.globalCompositeOperation='source-atop'
   surface.globalAlpha=.19
   surface.filter='blur('+Math.min(9,span*.019)+'px)'
   surface.drawImage(mask,0,span*.011,surface.canvas.width,surface.canvas.height)
   surface.globalAlpha=1
  }
  surface.filter=guided&&!trim?'blur(.6px)':'blur(1.4px)';surface.globalCompositeOperation='destination-out'
  surface.drawImage(mask,0,0,surface.canvas.width,surface.canvas.height);surface.restore()
}
export function LiveTry({video,p,images,fabric}:{fabric:ImageData[],video:RefObject<HTMLVideoElement|null>,p:Project,images:ImageData[]}){
 const canvas=useRef<HTMLCanvasElement>(null),ease=useRef<HTMLInputElement>(null),length=useRef<HTMLInputElement>(null)
 const [tint,setTint]=useState(false),tintRef=useRef(false)
 const transfer=useRef<HTMLInputElement>(null)
 const [compare,split]=useState(false),divider=useRef<HTMLInputElement>(null)
 const sleeve=useRef<HTMLInputElement>(null),cuff=useRef<HTMLInputElement>(null)
 const upper=p.template.photoFit==='upper'||!p.template.traced&&['cut0','cut1','cut3','cut4','cut5','cut7','cut10','cut11'].includes(p.template.id)
 const [conform,setConform]=useState(false),conformRef=useRef(false)
 const [extend,setExtend]=useState(false),extendRef=useRef(false)
 const exact=useRef(false),[synchronous,setSynchronous]=useState(false)
 const offset=useRef({x:0,y:0})
 const [positioning,position]=useState(false)
 const [lightweight,setLightweight]=useState(false),skip=useRef(false)
 const [alignment,describe]=useState(''),[previousFit,remember]=useState<Placement>()
 const requestFit=useRef(0),autoPlace=useRef(false)
 const horizontal=useRef<HTMLInputElement>(null),vertical=useRef<HTMLInputElement>(null)
 function setFit(fit:Placement){
  offset.current={x:fit.x,y:fit.y}
  if(horizontal.current)horizontal.current.value=String(Math.round(fit.x*100))
  if(vertical.current)vertical.current.value=String(Math.round(fit.y*100))
  if(ease.current)ease.current.value=String(fit.ease)
 }
 function cancelFit(){
  requestFit.current=0;autoPlace.current=false;describe('')
 }
 const control=useRef({yaw:0,pitch:0,zoom:1}),[useHand,toggle]=useState(false)
 const rings=p.parts.filter(t=>t.kind==='brooch'&&t.visible&&t.label==='戒指')
 const ring=rings.length>0
 const [closeUp,focusRing]=useState(false),near=useRef(false)
 const selectedRing=useRef(rings[0]?.id)
 const bodyPlacement=useRef({...defaultPlacement})
 function switchFocus(){
  cancelFit();position(false);toggle(false);wear(false);enable(false);notify('')
  control.current={yaw:0,pitch:0,zoom:1}
  near.current=!near.current
  focusRing(near.current)
  if(near.current){
   bodyPlacement.current=placement.current
   chooseFinger(placement.current.digit)
  }else tune(bodyPlacement.current)
 }
 const [finger,wear]=useState(false),fingerMode=useRef(false)
 const [freeHand,setFree]=useState(false),gestures=useRef(false),grab=useRef(ringGesture())
 const placement=useRef({...defaultPlacement})
 const [tuning,adjust]=useState({...defaultPlacement})
 const perFinger=useRef(new Map<string,typeof defaultPlacement>())
 function chooseFinger(id:number){
  const right=id>=5,digit=id%5
  const saved=perFinger.current.get(String(id+(near.current?10:0)))
  tune(saved??{...defaultPlacement,right,digit})
 }
 function tune(values:Partial<typeof defaultPlacement>){
  placement.current={...placement.current,...values}
  const {right,digit}=placement.current
  perFinger.current.set(String((near.current?10:right?5:0)+digit),placement.current)
  adjust(placement.current)
 }
 const [rate,measure]=useState('')
 const userQuality=useRef(false),recording=useRef(false),[autoFast,notice]=useState(false)
 const fast=useRef(false),[quick,quality]=useState(false)
 const hands=useRef<HandLandmarker|null>(null)
 const [handMessage,notify]=useState('')
 useEffect(()=>{
  fingerMode.current=finger
  grab.current=ringGesture();gestures.current=false;setFree(false)
  if(!useHand&&!finger&&!closeUp)return
  let active=true
  notify('加载手部追踪…')
  handTracker().then(m=>{
   if(!active){m.close();return}
   hands.current=m;notify(closeUp?'请仅将一只手伸到镜头前，手背朝向镜头。':finger?'请伸直选中的手指并让手腕入镜，大小为估算。':'捏合旋转，双手调距离，张掌横挥切换视角。旋离正面后显示重建衣物。')
  }).catch(()=>{if(active)notify('手部模型不可用，可关闭后重试。')})
  return ()=>{active=false;hands.current?.close();hands.current=null;notify('')}
 },[useHand,finger,closeUp])
 const [status,tell]=useState('正在启动本机姿态识别…'),[ready,enable]=useState(false)
 useEffect(()=>{
  const v=video.current!,c=canvas.current!,ctx=c.getContext('2d')!
  setFit({x:0,y:0,ease:100});remember(undefined);describe('')
  autoPlace.current=p.template.photoFit==='upper'&&p.template.photoExtent===undefined
  requestFit.current=0
  const before=document.createElement('canvas')
  const cloth=document.createElement('canvas'),sample=document.createElement('canvas')
  sample.width=32;sample.height=24
  const light=sample.getContext('2d',{willReadFrequently:true})!
  let scene:ReturnType<typeof cameraScene>|undefined
  let running=true,id=0,previous=-1,pose:PoseLandmarker|undefined,draw:ReturnType<typeof renderer>|undefined
  const reduced=document.createElement('canvas')
  const small=document.createElement('canvas')
  const smallCtx=small.getContext('2d',{willReadFrequently:true})!
  let compact=false,slow=0
  const mask=document.createElement('canvas'),arm=document.createElement('canvas')
  let filter=euro(),handFilter=euro(),handCount=0
  const mix=document.createElement('canvas')
  const startMatte=()=>matteStream(async()=>{
   const {wasmLoaderPath,wasmBinaryPath}=vision()
   const offline=assets?{
    loader:await (await fetch(wasmLoaderPath)).blob(),
    binary:await (await fetch(wasmBinaryPath)).blob()
   }:undefined
   return {...await model('segment.tflite'),offline,wasm:{
    wasmLoaderPath:new URL(wasmLoaderPath,location.href).href,
    wasmBinaryPath:new URL(wasmBinaryPath,location.href).href
   }}
  },segmentation,exact.current)
  let seg=(near.current||skip.current)?undefined:startMatte(),sameFrame=exact.current
  const silhouette=document.createElement('canvas')
  const outline=silhouette.getContext('2d',{willReadFrequently:true})!
  let maskTime=-1,tracked:NormalizedLandmark[][]=[]
  let last:NormalizedLandmark[]=[]
  let waiting=''
  const fitShirt=shirtFrame(),edges=liveEdges(),transferCloth=clothTransfer(reason=>{waiting=reason})
  let underlay:ImageData|undefined
  let held:{at:number,maskTime:number,key:string,video:ImageData,pixels:ImageData}|undefined
  const tee=!p.template.traced&&(p.template.id==='cut0'||p.template.id==='cut3')
  let orbit=orbitGesture()
  let frames=0,since=0,cost=0,lastTime=0
  let median=0
  let angle=0,zoom=1,pitch=0
  const byVideo=typeof v.requestVideoFrameCallback==='function'
  function next(){
   id=byVideo?v.requestVideoFrameCallback(frame):requestAnimationFrame(frame)
  }
  function frame(){
   if(!running)return
   next()
   try{paintFrame()}catch(e){
    console.warn(e)
    pose?.close();pose=undefined
    scene?.dispose();scene=undefined
    tell('合成暂停，显示相机原画面。可重启相机恢复。');enable(false)
   }
  }
  function detectHands(input:HTMLVideoElement|HTMLCanvasElement,now:number){
   const detected=hands.current!.detectForVideo(input,now)
   const ordered=detected.landmarks.map((marks,i)=>({marks,world:detected.worldLandmarks[i]})).sort((a,b)=>a.marks[0].x-b.marks[0].x)
   if(handCount!==ordered.length){handFilter=euro();handCount=ordered.length}
   const filtered=ordered.map(({marks},i)=>marks.map((p,n)=>{
    const key=200+i*100+n*3
    return {...p,x:handFilter(key,p.x,now),y:handFilter(key+1,p.y,now),z:handFilter(key+2,p.z,now)}
   }))
   return {ordered,filtered}
  }
  function paintFrame(){
   if(!v.videoWidth||v.readyState<2||(!byVideo&&v.currentTime===previous))return
   previous=v.currentTime
   c.dataset.conform='off'
   if(!conformRef.current||tintRef.current||near.current||skip.current)held=undefined
   const started=performance.now()
   if(requestFit.current&&started>requestFit.current){
    requestFit.current=0;describe('未取得有效选区，请回正并露出双肩后重试。')
   }
   const pause=skip.current||near.current
   if(sameFrame!==exact.current||(pause&&seg)||(!pause&&!seg)){
    sameFrame=exact.current
    seg?.close();seg=pause?undefined:startMatte();maskTime=-1;measure('')
    frames=0;cost=0;since=0
   }else if(!sameFrame&&seg?.mode==='同步'){
    sameFrame=exact.current=true;setSynchronous(true)
   }
   if(started-lastTime>500){filter=euro();handFilter=euro();orbit=orbitGesture();grab.current=ringGesture()}
   lastTime=started
   const scale=Math.min(1,(fast.current?480:900)/Math.max(v.videoWidth,v.videoHeight))
   const w=Math.round(v.videoWidth*scale),h=Math.round(v.videoHeight*scale)
   if(!pose&&!near.current){
    if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    ctx.drawImage(v,0,0,w,h);return
   }
   if(!draw||w!==c.width||h!==c.height||compact!==fast.current){
    compact=fast.current;frames=0;cost=0;since=0;measure('')
    reduced.width=w;reduced.height=h
    const ratio=Math.min(1,(compact?288:480)/Math.max(w,h))
    small.width=Math.round(w*ratio);small.height=Math.round(h*ratio)
    seg?.clear()
    c.width=cloth.width=w;c.height=cloth.height=h
    draw=renderer(cloth,p,images,undefined,true)
    scene?.dispose()
    try{scene=cameraScene(p,fabric,w,h,compact)}catch(e){console.warn(e);scene=undefined}
   }
   ctx.drawImage(v,0,0,w,h)
   const compareAt=divider.current?.valueAsNumber
   if(compareAt!==undefined){
    if(before.width!==w||before.height!==h){before.width=w;before.height=h}
    before.getContext('2d')!.drawImage(c,0,0)
   }
   try{
    if(compact)reduced.getContext('2d')!.drawImage(c,0,0)
    const input=compact?reduced:v
    if(near.current){
     let visible=false
     if(!scene)tell('戒指近景需要三维预览，可退出近景继续试穿。')
     else if(!hands.current)tell('单手近景 · 等待手部追踪')
     else try{
      const {filtered}=detectHands(input,performance.now())
      light.drawImage(c,0,0,32,24)
      const frame=scene.drawRing(filtered,placement.current,selectedRing.current,light.getImageData(0,0,32,24))
      if(frame){
       ctx.drawImage(frame,0,0);visible=true
       tell('单手近景 · '+digits[placement.current.digit]+'跟随 · 大小为视觉估计')
       notify('仅显示当前戒指，位置与大小只用于本次试戴。')
      }else{
       tell('单手近景 · 戒指已隐藏')
       notify(filtered.length>1?'请只保留一只手。':'请伸直所选手指，让手腕和手背完整入镜。')
      }
     }catch(e){
      console.warn(e);tell('近景跟踪中断，退出后可重新进入。');notify('')
     }
     enable(visible)
    }else{
     const result=pose?.detectForVideo(input,performance.now())
     if(result){
      const now=performance.now()
      last=(result.landmarks[0]??[]).map((v,i)=>({...v,x:filter(i*3,v.x,now),y:filter(i*3+1,v.y,now),z:filter(i*3+2,v.z,now)}))
      result.close()
      tracked=[]
      let fingers:NormalizedLandmark[][]|undefined=fingerMode.current?[]:undefined
      let candidate:typeof defaultPlacement|undefined
      if(hands.current){
       try{
        const {ordered,filtered}=detectHands(input,now)
        tracked=filtered
        if(fingerMode.current){
         fingers=filtered
         if(gestures.current){
          const base=placement.current
          let free
          if(last.length>16&&filtered.length===2&&scene&&Math.abs(angle)<.2&&Math.abs(pitch)<.2&&Math.abs(zoom-1)<.05){
           const own=last[base.right?16:15],other=last[base.right?15:16]
           const span=w*Math.hypot(last[11].x-last[12].x,(last[11].z-last[12].z)*.75)
           const fit=fingerFit(filtered,own,w,h,span,base,other)
           if(fit&&other.visibility>.55){
            const i=fit.hand===filtered[0]?1:0,m=filtered[i]
            const distance=(wrist:NormalizedLandmark)=>Math.hypot((m[0].x-wrist.x)*w,(m[0].y-wrist.y)*h)
            if(distance(other)<.22*span&&distance(own)>distance(other)+.1*span)free=hand(m,ordered[i].world,w/h)
           }
          }
          const change=grab.current(base,now,free)
          if(change?.commit)tune(change.placement)
          else candidate=change?.placement
         }
        }
        else{
         const marks=filtered.map((m,i)=>hand(m,ordered[i].world,w/h))
         const view=control.current
         orbit(marks,view,now)
         const action=marks.length===2?'双手缩放':marks[0]?.spread?'张掌转动':marks[0]?.pinch<.33?'捏合旋转':'张掌移动或捏合旋转'
         notify(!scene?'二维预览 · 环视需要三维支持':!marks.length?'等待手掌 · 张掌移动或捏合旋转':action+' · '+Math.round(view.yaw*180/Math.PI)%360+'° · '+Math.round(view.zoom*100)+'%')
        }
       }catch{toggle(false);wear(false)}
      }else orbit=orbitGesture()
      const response=hands.current&&!fingerMode.current ? .65 : .3
      angle+=response*(control.current.yaw-angle)
      pitch+=response*(control.current.pitch-pitch)
      zoom+=response*(control.current.zoom-zoom)
      const blend=Math.min(1,Math.max(0,(Math.acos(Math.cos(angle)*Math.cos(pitch))-.38)/.26,Math.abs(zoom-1)*6))
      let project=fitCoat(p.template,last,w,h,Number(ease.current!.value)/100,Number(length.current!.value)/100,offset.current,Number(sleeve.current?.value??100)/100,Number(cuff.current?.value??100)/100)??(p.template.photoFit?fitScreenshot(last,w,h,p.template,Number(ease.current!.value)/100,Number(length.current!.value)/100,offset.current):fitPose(last,w,h,p.template.id,Number(ease.current!.value)/100,Number(length.current!.value)/100,Number(sleeve.current?.value??100)/100,Number(cuff.current?.value??100)/100))
      let matte:Matte|undefined,reference:ImageData|undefined
      if(project&&seg&&(tintRef.current||!scene||blend<.3)){
       smallCtx.drawImage(c,0,0,small.width,small.height)
       if((conformRef.current&&upper&&!tintRef.current)||(!compact&&seg.mode==='并行'))reference=smallCtx.getImageData(0,0,small.width,small.height)
       matte=seg.read(small,last,started,reference)
      }else seg?.clear()
      maskTime=matte?.time??-1
      if(tee&&project&&!tintRef.current){
       const adjusted=fitShirt(last,matte,now,w,h)
       if(adjusted!==last)project=fitPose(adjusted,w,h,p.template.id,Number(ease.current!.value)/100,Number(length.current!.value)/100,Number(sleeve.current?.value??100)/100,Number(cuff.current?.value??100)/100)??project
      }
      if(tintRef.current){
       if(!project){enable(false);tell('请让双肩完整入镜')}
       else if(!matte){enable(false);tell(seg?.mode==='不可用'?'衣物分割不可用，可切回实体试穿':'等待对齐的衣物选区')}
       else{
        const frame=ctx.getImageData(0,0,w,h)
        const hip=Math.min(last[23].visibility,last[24].visibility)>.45?(last[23].y+last[24].y)*.5:1
        const color=p.parts.find(t=>t.kind==='fabric')!.color
        median=recolor(frame,matte.labels,matte.width,matte.height,color,hip,median)
        if(median)ctx.putImageData(frame,0,0)
        tell(median?'原衣试色 · '+color+' · 保留原衣版型和明暗，仅模拟主色':'未检测到连续衣物区域')
        enable(!!median)
       }
      }else if(project){

       // Low-frequency camera luminance modulates the cloth without copying scene colors.
       light.drawImage(c,0,0,32,24)
       const surface=cloth.getContext('2d')!
       if(scene){
        try{
         const where=candidate??placement.current,label=(where.right?'右手':'左手')+digits[where.digit]
         const frame=scene.draw(project,last,now,light.getImageData(0,0,32,24),angle,zoom,pitch,false,fingers,where,Number(sleeve.current?.value??100)/100)
         if(fingers&&hands.current)notify(scene.fingerVisible?label+'跟随 · 指围估算'+(candidate?' · 预演 '+Math.round(where.scale*100)+'% · 松开应用':''):'请回正并让'+label+'和手腕入镜 · 戒指已隐藏')
         surface.clearRect(0,0,w,h);surface.drawImage(frame,0,0)
        }catch(e){console.warn(e);scene.dispose();scene=undefined}
       }
       if(!scene){
        draw(0,0,1,project)
        if(fingers)notify('二维模式仅显示衣片位置，无法跟随手指')
       }
       if(!scene){
       surface.save()
       surface.globalCompositeOperation='source-atop'
       surface.globalAlpha=.16
       surface.filter='grayscale(1) contrast(1.2)'
       surface.drawImage(sample,0,0,w,h)
       surface.restore()
       }
       if(scene&&blend>0){
        ctx.save();ctx.fillStyle='#eae7e2';ctx.globalAlpha=blend;ctx.fillRect(0,0,w,h);ctx.restore()
       }
       let filled=false
       if(matte&&upper&&extendRef.current&&(!scene||blend===0)&&!requestFit.current&&!autoPlace.current){
        const {width:mw,height:mh}=matte
        if(silhouette.width!==mw||silhouette.height!==mh){silhouette.width=mw;silhouette.height=mh}
        if(!underlay||underlay.width!==mw||underlay.height!==mh)underlay=outline.createImageData(mw,mh)
        outline.globalCompositeOperation='copy'
        outline.drawImage(cloth,0,0,mw,mh)
        const frame=outline.getImageData(0,0,mw,mh)
        if(edges(matte,frame,last,underlay)>0){
         outline.putImageData(underlay,0,0)
         surface.save();surface.globalCompositeOperation='destination-over'
         surface.drawImage(silhouette,0,0,w,h);surface.restore()
         filled=true
        }
       }
       if((requestFit.current||autoPlace.current)&&matte&&p.template.photoFit==='upper'&&(!scene||blend===0)){
        const automatic=autoPlace.current
        requestFit.current=0;autoPlace.current=false
        silhouette.width=matte.width;silhouette.height=matte.height
        outline.drawImage(cloth,0,0,matte.width,matte.height)
        const previous={...offset.current,ease:+ease.current!.value}
        const proposal=alignUpper(matte,outline.getImageData(0,0,matte.width,matte.height).data,last,previous)
        if(!proposal)describe('请正面站立，保持双肩和上衣清晰可见。')
        else if(proposal===previous)describe('当前对位已接近原衣轮廓。')
        else{
         remember(previous);setFit(proposal)
         if(automatic)position(true)
         describe('已按上身选区调整，松量 '+proposal.ease+'%。仅作视觉对位。')
        }
       }
       const fitting=upper&&conformRef.current&&!skip.current&&(!scene||blend===0)
       waiting=seg?.mode==='不可用'?'衣物分割不可用':'等待衣物分割'
       let fitted=false
       const key=fitting?[offset.current.x,offset.current.y,ease.current?.value,length.current?.value,sleeve.current?.value,cuff.current?.value,transfer.current?.value,angle,pitch,zoom].join('/'):''
       if(!fitting)held=undefined
       if(fitting&&matte&&reference){
        const {width:mw,height:mh}=matte
        if(silhouette.width!==mw||silhouette.height!==mh){silhouette.width=mw;silhouette.height=mh}
        if(!underlay||underlay.width!==mw||underlay.height!==mh)underlay=outline.createImageData(mw,mh)
        outline.globalCompositeOperation='copy'
        outline.drawImage(cloth,0,0,mw,mh)
        fitted=transferCloth(matte,outline.getImageData(0,0,mw,mh),reference,last,underlay,Number(transfer.current?.value??50)/100)
        if(fitted){
         // Swap buffers so a failed transfer never overwrites the last valid result.
         const spare=held?.pixels
         held={at:started,maskTime,key,video:reference,pixels:underlay}
         underlay=spare
        }
       }
       const steady=!fitted&&held&&reference&&reuseCloth(held,started,key,reference)
       if(held&&(fitted||steady)){
        outline.putImageData(held.pixels,0,0)
        surface.save();surface.globalCompositeOperation='copy'
        surface.drawImage(silhouette,0,0,w,h);surface.restore()
        fitted=true
       }else held=undefined
       c.dataset.conform=steady?'steady':fitted?'active':fitting?waiting:'off'
       if(matte&&!fitted)occlude(matte,small,mask,arm,mix,last,surface,(1-blend)*Number(transfer.current?.value??0)/100,tracked,filled,reference,project.sleeveReach)
       const palm=(!scene||blend<.3)&&cutHands(surface,last,tracked)
       if(scene)try{scene.drawLimbs(surface)}catch(e){console.warn(e);scene.dispose();scene=undefined}
       ctx.save()
       if(scene&&!compact&&blend<.15){
        ctx.shadowOffsetY=h*.006;ctx.shadowBlur=Math.max(2,h*.012);ctx.shadowColor='rgba(32,22,18,.26)'
       }
       ctx.drawImage(cloth,0,0);ctx.restore()
       tell((scene&&blend>.3?'重建衣物环视 · ':'正在跟随 · ')+(scene?'实体 · ':'兼容 · ')+(steady?'原衣轮廓 · 短时沿用 · ':fitted?'原衣轮廓 · 纹样估计 · ':fitting?waiting+' · ':filled?'边缘估补 · ':'')+(scene&&blend>.3?'':matte?'前景遮挡 · ':palm?'手部近似遮挡 · ':!seg?'轻量跟随 · ':'基础模式 · ')+(last[11].x>last[12].x?'正面':'背面')+(Math.min(last[23].visibility,last[24].visibility)<.32?' · 下摆位置为估算':''));enable(true)
      }else{held=undefined;filter=euro();handFilter=euro();orbit=orbitGesture();if(fingers)notify('未定位人体 · 戒指已隐藏');tell('请后退，让双肩和髋部入镜，下装需露出双脚');enable(false)}
     }
    }
    // Reuse the exact captured frame including during inference delays.
    if(compareAt!==undefined){
     const x=Math.round(w*compareAt/100)
     ctx.drawImage(before,0,0,x,h,0,0,x,h)
     ctx.save();ctx.fillStyle='#fff';ctx.shadowColor='#0009';ctx.shadowBlur=3
     ctx.fillRect(x-1,0,2,h);ctx.restore()
    }
    const end=performance.now()
    if(!since||started-since>3500){since=started;frames=0;cost=0}
    frames++;cost+=end-started
    if(end-since>=1500){
     // Ignore one-off model startup costs and keep recording dimensions stable.
     slow=!compact&&!document.hidden&&!recording.current&&!userQuality.current&&cost/frames>95&&frames*1000/(end-since)<10?slow+1:0
     if(slow>=2){fast.current=true;quality(true);notice(true);slow=0}
     measure((frames*1000/(end-since)).toFixed(1)+' 帧/秒 · 平均处理 '+Math.round(cost/frames)+' ms · 分割'+(seg?.mode??'暂停')+(maskTime>=0?' · 遮罩帧龄 '+Math.round(end-maskTime)+' ms':''))
     since=end;frames=0;cost=0
    }
   }catch(e){console.error(e);measure('');pose?.close();pose=undefined;tell('跟踪中断，请关闭相机后重试。');enable(false)}
  }
  next()
  tracker().then(model=>{if(!running){model.close();return}pose=model;if(!near.current)tell('请面向镜头')}).catch(e=>{console.error(e);if(running)tell('姿态模型未启动，请使用新版 Edge 或 Chrome。')})
  return ()=>{running=false;if(byVideo)v.cancelVideoFrameCallback(id);else cancelAnimationFrame(id);pose?.close();seg?.close();scene?.dispose()}
 },[video,p,images,fabric,upper])
 return <div className="liveTry"><canvas ref={canvas} style={{touchAction:'none',cursor:'grab'}} onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){control.current.yaw+=e.movementX*.013;control.current.pitch=Math.max(-1.2,Math.min(1.2,control.current.pitch+e.movementY*.01))}}}/><div role="status">{status}</div>
 {compare&&<div className="fitSplit"><span>原画面</span><input aria-label="试穿对比分界" ref={divider} type="range" min="5" max="95" defaultValue="50"/><span>试穿</span><small>保存和录制将包含对比</small></div>}
 <div style={{fontSize:12}}>{autoFast?'已自动切换流畅模式 · ':''}{handMessage}　{rate}</div>
 {positioning&&!tint&&p.template.photoFit==='upper'&&<div className="fitAssist">
 <button disabled={lightweight} title="正面入镜后，用原衣选区估计松量和位置" onClick={()=>{
  control.current={yaw:0,pitch:0,zoom:1}
  autoPlace.current=false;requestFit.current=performance.now()+4500;describe('正在比对原衣轮廓…')
 }}>按原衣对位</button>
 {previousFit&&<button onClick={()=>{cancelFit();setFit(previousFit);remember(undefined)}}>撤回对位</button>}
 <small role="status">{lightweight?'退出轻量跟随后可按原衣对位。':alignment||'正面入镜，自动调整松量与位置。'}</small></div>}
 {(finger||closeUp)&&<div className="fingerTune" style={{fontSize:12}}>
 <select aria-label="试戴手指" value={tuning.digit+(tuning.right?5:0)} onChange={e=>chooseFinger(+e.target.value)}>
 {(closeUp?['']:['左手','右手']).flatMap((s,i)=>digits.map((d,j)=><option key={s+d} value={i*5+j}>{s+d}</option>))}</select>
 <span>本次按指分别记忆 · 视觉估计</span><label>戒圈大小<input type="range" min="65" max="150" value={Math.round(tuning.scale*100)} onChange={e=>tune({scale:+e.target.value/100})}/>{Math.round(tuning.scale*100)}%</label>
 <label>指根位置<input type="range" min="15" max="85" value={Math.round(tuning.position*100)} onChange={e=>tune({position:+e.target.value/100})}/></label>
 <button onClick={()=>tune({scale:1,position:.38})}>复位试戴</button>
 {closeUp&&rings.length>1&&<select aria-label="近景戒指" defaultValue={selectedRing.current} onChange={e=>{selectedRing.current=e.target.value}}>{rings.map((part,i)=><option key={part.id} value={part.id}>戒指 {i+1} · {part.color}</option>)}</select>}
 {!closeUp&&<button aria-pressed={freeHand} className={freeHand?'sel':''} onClick={()=>{grab.current=ringGesture();gestures.current=!freeHand;setFree(!freeHand)}}>另一只手调戒圈</button>}
 {freeHand&&<span> 双腕入镜，空手先松开再捏合。上下调大小，左右调位置，松开应用，丢手取消。</span>}</div>}
 {p.template.photoFit&&positioning&&!tint&&<div className="alignPhoto" key="photo-offset">
 {(['x','y'] as const).map(axis=><label key={axis}>{axis==='x'?'左右':'上下'}<input ref={axis==='x'?horizontal:vertical} aria-label={axis==='x'?'衣物左右位置':'衣物上下位置'} type="range" min="-35" max="35" defaultValue={Math.round(offset.current[axis]*100)} onChange={e=>{cancelFit();offset.current[axis]=+e.target.value/100}}/></label>)}
 <button onClick={()=>{cancelFit();remember(undefined);setFit({x:0,y:0,ease:100});position(false)}}>复位衣物</button>
 <small>仅用于本次试穿</small></div>}
 <div><button aria-pressed={compare} className={compare?'sel':''} onClick={()=>split(!compare)}>{compare?'结束对比':'同帧对比'}</button>{ring&&!tint&&<button className={closeUp?'sel':''} aria-pressed={closeUp} onClick={switchFocus}>{closeUp?'退出戒指近景':'戒指近景'}</button>}
 <div style={{display:closeUp?'none':'contents'}}>{p.template.photoFit&&!tint&&<button className={positioning?'sel':''} aria-pressed={positioning} onClick={()=>{cancelFit();position(!positioning)}}>{positioning?'收起对位':'衣物对位'}</button>}
 {upper&&!tint&&<button disabled={lightweight} className={conform&&!lightweight?'sel':''} aria-pressed={conform&&!lightweight} title="按当前上衣的轮廓和明暗试纹样，邻近布色补边。透明、镂空款请用实体试穿。" onClick={()=>{
  control.current={yaw:0,pitch:0,zoom:1}
  extendRef.current=false;setExtend(false);conformRef.current=!conform;setConform(!conform)
 }}>贴合原衣试纹样</button>}
 {upper&&!tint&&<button disabled={lightweight} className={extend&&!lightweight?'sel':''} aria-pressed={extend&&!lightweight} title="正面跟随时，用邻近布色补齐露出的原衣边缘。透明、镂空或短款建议关闭。" onClick={()=>{conformRef.current=false;setConform(false);extendRef.current=!extend;setExtend(!extend)}}>补齐原衣边缘</button>}
 <button disabled={lightweight} className={tint?'sel':''} onClick={()=>{cancelFit();tintRef.current=!tint;setTint(!tint);toggle(false);wear(false)}}>{tint?'返回实体试穿':'原衣试色'}</button>
 {ring&&<button disabled={tint} className={finger?'sel':''} onClick={()=>{toggle(false);wear(!finger);control.current={yaw:0,zoom:1,pitch:0}}}>{finger?'关闭手指跟随':'食指跟随'}</button>}
 <button disabled={tint} onClick={()=>{wear(false);toggle(!useHand)}}>{useHand?'关手势':'手势环视'}</button><button onClick={()=>{control.current={yaw:0,zoom:1,pitch:0}}}>回正</button><label>松量<input disabled={tint} ref={ease} onChange={cancelFit} type="range" min="75" max="140" defaultValue="100"/></label>
 {(coatChart(p.template)||!p.template.traced&&!p.template.assembly&&!['cut2','cut8','cut9'].includes(p.template.id))&&<>
 <label>袖长<input disabled={tint} ref={sleeve} aria-label="试穿袖长" type="range" min="68" max="150" defaultValue="100"/></label>
 <label>袖口<input disabled={tint} ref={cuff} aria-label="试穿袖口" type="range" min="72" max="135" defaultValue="100"/></label>
 <button disabled={tint} onClick={()=>{sleeve.current!.value='100';cuff.current!.value='100'}}>复位衣袖</button></>}
 <label>衣长<input disabled={tint} ref={length} type="range" min="70" max="135" defaultValue="100"/></label>
 <label title="按原衣局部亮度增强褶皱，原衣有图案时建议设为零">原衣明暗<input disabled={tint} ref={transfer} type="range" min="0" max="100" defaultValue="50"/></label></div>
 <button className={quick?'sel':''} aria-pressed={quick} title="低帧率时降低画布分辨率，关闭三维阴影。录制时请勿切换。" onClick={()=>{if(recording.current)return;userQuality.current=true;notice(false);fast.current=!quick;quality(!quick)}}>{quick?'恢复精细画面':'切换流畅模式'}</button>
 {!closeUp&&<><button disabled={tint} className={lightweight?'sel':''} aria-pressed={lightweight} title="暂停前景分割以减轻负载。开启手势或手指跟随后，按可见手部关节估算遮挡。" onClick={()=>{
  cancelFit();skip.current=!lightweight;setLightweight(!lightweight)
  exact.current=false;setSynchronous(false)
 }}>{lightweight?'退出轻量跟随':'轻量跟随'}</button>
 <button disabled={lightweight} className={synchronous?'sel':''} aria-pressed={synchronous} title="手臂移动时遮挡滞后、原衣试色不稳定，可改为同帧计算，画面帧率会降低。" onClick={()=>{exact.current=!synchronous;setSynchronous(!synchronous)}}>{synchronous?'恢复并行分割':'逐帧遮挡'}</button></>}
 <Movie canvas={canvas} name="试穿" recording={recording}/>
 <button disabled={!ready} onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,'实时试穿.png')})}>保存当前画面</button></div></div>
}
