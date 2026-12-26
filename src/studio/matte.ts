import {moveForearm} from './forearm'
import MatteWorker from './matteWorker?worker&inline'
import type {ImageSegmenter,NormalizedLandmark} from '../../vendor/pose/vision_bundle.mjs'

type Pose=Pick<NormalizedLandmark,'x'|'y'|'visibility'|'z'>[]
type Mask={width:number,height:number,labels:Uint8Array}
type Sample={time:number,pose:Pose,reference?:ImageData}
type Prediction=Mask&Sample

const maxLag=520
// Count completed inferences once, at the first frame able to consume them.
// Never keep a stale mask just to make the overlay appear active.
export function maskDeadline(){
 let late=0
 return (age:number)=>{
  late=age>maxLag?late+1:0
  return late>=4
 }
}

// Reproject a recent prediction only if the torso is still facing the same
// way. Suppress old arm and hair masks independently when those joints move.
// Between two slow worker replies a static image can outlive the moving
// mask deadline. Compare to the actual worker input, never the last replay.
export function sameCapture(before:ImageData,after:ImageData){
 if(before.width!==after.width||before.height!==after.height)return false
 const a=before.data,b=after.data,w=before.width
 let samples=0,total=0,large=0
 for(let y=1;y<before.height;y+=3)for(let x=1;x<w;x+=3){
  const k=(y*w+x)*4
  const d=Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]))
  if(d>55)return false
  if(d>22)large++
  total+=d;samples++
 }
 return samples>=100&&large<=samples*.001&&total<5*samples
}
export function reuseCloth(previous:{at:number,maskTime:number,key:string,video:ImageData},time:number,key:string,current:ImageData){
 return previous.key===key&&time>=previous.at&&time-previous.at<=260&&time-previous.maskTime<=860&&sameCapture(previous.video,current)
}
export function registerMask(frame:Prediction,pose:Pose,time:number,current?:ImageData){
 const prev=frame.pose
 const age=time-frame.time
 if(age<0||age>860||prev.length<17||pose.length<17)return
 // Reuse the mask in camera coordinates if the image has not moved.
 // Low-confidence wrists outside the frame and inferred depth can jump
 // even for identical pixels. Never warp a still silhouette on that basis.
 if(current&&frame.reference&&sameCapture(frame.reference,current)){
  const steady=[0,11,12,13,14,15,16].every(i=>{
   const a=prev[i],b=pose[i]
   return (i>12&&Math.max(a.visibility,b.visibility)<.34)||
    Math.hypot(a.x-b.x,a.y-b.y)<.012
  })
  if(steady){
   // The fast whole-frame check samples every third pixel. A moving finger
   // can fall between those samples even with a steady wrist.
   const old=frame.reference.data,fresh=current.data
   let clean:Uint8Array|undefined
   for(let i=0;i<frame.labels.length;i++){
    const id=frame.labels[i]
    if(id<1||id>3)continue
    const k=i*4
    if(Math.max(Math.abs(old[k]-fresh[k]),Math.abs(old[k+1]-fresh[k+1]),Math.abs(old[k+2]-fresh[k+2]))>70){
     clean??=frame.labels.slice()
     clean[i]=0
    }
   }
   return {...frame,labels:clean??frame.labels,left:true,right:true}
  }
 }
 if(age>maxLag)return
 const span=pose[11].x-pose[12].x,prior=prev[11].x-prev[12].x
 if(span*prior<=0||Math.abs(span-prior)>.045||Math.abs(pose[11].z-pose[12].z-prev[11].z+prev[12].z)>.17)return
 const dx=(pose[11].x+pose[12].x-prev[11].x-prev[12].x)/2
 const dy=(pose[11].y+pose[12].y-prev[11].y-prev[12].y)/2
 if(!(Math.hypot(dx,dy)<.09))return
 const {width:w,height:h,labels}=frame
 // Fit a similarity transform in camera pixels, including roll and modest
 // changes in scale. Never reuse an old silhouette through a large turn.
 const sx=prior*w,sy=(prev[11].y-prev[12].y)*h
 const tx=span*w,ty=(pose[11].y-pose[12].y)*h
 const norm=sx*sx+sy*sy
 const a=(tx*sx+ty*sy)/norm,b=(ty*sx-tx*sy)/norm,scale=a*a+b*b
 if(!Number.isFinite(scale)||scale<.72||scale>1.35||Math.abs(b)>.28||a<=0)return
 const cx=(prev[11].x+prev[12].x)*w/2,cy=(prev[11].y+prev[12].y)*h/2
 const px=cx+dx*w,py=cy+dy*h
 function near(i:number){
  const before=prev[i],after=pose[i]
  const x=before.x*w-cx,y=before.y*h-cy
  return before.visibility>=.34&&after.visibility>=.34&&
   Math.hypot((after.x*w-px-a*x+b*y)/w,(after.y*h-py-b*x-a*y)/h)<.046
 }
 // A silhouette can be several frames older than the body landmarks.
 // Reuse foreground samples only when the new camera pixels still agree.
 const before=frame.reference,after=current
 const confirmed=before&&after&&before.width===w&&after.width===w&&before.height===h&&after.height===h?
  (from:number,to:number)=>{
   const i=4*from,j=4*to
   const r=before.data[i]-after.data[j],g=before.data[i+1]-after.data[j+1],b=before.data[i+2]-after.data[j+2]
   return Math.abs(r+2*g+b)<280&&Math.max(r,g,b)-Math.min(r,g,b)<60
  }:undefined
 const head=near(0)
 const nose=prev[0],now=pose[0]
 const hx=Math.round((now.x-nose.x)*w),hy=Math.round((now.y-nose.y)*h)
 const shiftHead=!head&&confirmed&&Math.min(nose.visibility,now.visibility)>.65&&age<350&&
  Math.hypot(hx,hy)<Math.sqrt(norm)*.45&&Math.abs(nose.z-now.z)<.15
 const u=Math.round(dx*w),v=Math.round(dy*h)
 const armNear=(i:number)=>{
  if(!near(i))return false
  if(!confirmed)return true
  const prior=prev[i],joint=pose[i],x=prior.x*w-cx,y=prior.y*h-cy
  return Math.hypot(joint.x*w-px-a*x+b*y,joint.y*h-py-b*x-a*y)<Math.max(2,Math.sqrt(norm)*.045)
 }
 const left=armNear(13)&&armNear(15),right=armNear(14)&&armNear(16)
 // When one arm moves, preserve only skin near the other forearm.
 // Otherwise the moving arm is copied twice, once with the torso and
 // once with its own rotation from moveForearm.
 const start=prev[left?13:14],end=prev[left?15:16]
 const ax=start.x*w,ay=start.y*h,ex=end.x*w-ax,ey=end.y*h-ay
 const len2=Math.max(1,ex*ex+ey*ey),radius2=norm*.20*.20
 function keepSkin(x:number,y:number){
  if(left===right)return left
  const rx=x-ax,ry=y-ay
  const t=Math.max(0,Math.min(1,(rx*ex+ry*ey)/len2))
  return (rx-t*ex)**2+(ry-t*ey)**2<=radius2
 }
 const warp=Math.abs(a-1)+Math.abs(b)>.006
 if(!confirmed&&!warp&&!u&&!v&&head&&left&&right)return {...frame,left,right}
 const moved=new Uint8Array(labels.length)
 function finish(){
  if(shiftHead)for(let y=Math.max(0,-hy);y<Math.min(h,h-hy);y++)for(let x=Math.max(0,-hx);x<Math.min(w,w-hx);x++){
   const from=y*w+x,to=from+hy*w+hx,category=labels[from]
   if((category===1||category===3)&&confirmed!(from,to))moved[to]=category
  }
  return {...frame,labels:moved,
   left:left||moveForearm(frame,prev,pose,13,moved,confirmed),
   right:right||moveForearm(frame,prev,pose,14,moved,confirmed)}
 }
 if(warp){
  const c=a/scale,s=b/scale
  for(let y=0;y<h;y++){
   let x0=cx-px*c+(y-py)*s,y0=cy+px*s+(y-py)*c
   for(let x=0;x<w;x++,x0+=c,y0-=s){
    const i=Math.round(x0),j=Math.round(y0)
    if(i<0||j<0||i>=w||j>=h)continue
    const category=labels[j*w+i]
    if(!head&&(category===1||category===3)||category===2&&!keepSkin(i,j))continue
    if(confirmed&&category>=1&&category<=3&&!confirmed(j*w+i,y*w+x))continue
    moved[y*w+x]=category
   }
  }
  return finish()
 }
 for(let y=Math.max(0,-v);y<Math.min(h,h-v);y++){
  for(let x=Math.max(0,-u);x<Math.min(w,w-u);x++){
   const k=y*w+x,category=labels[k]
   if(!head&&(category===1||category===3)||category===2&&!keepSkin(x,y))continue
   if(confirmed&&category>=1&&category<=3&&!confirmed(k,k+u+v*w))continue
   moved[k+u+v*w]=category
  }
 }
 return finish()
}

export type MatteSetup={offline?:{loader:Blob,binary:Blob},modelAssetBuffer:Uint8Array,wasm:{wasmLoaderPath:string,wasmBinaryPath:string}}
type Source=HTMLCanvasElement|HTMLVideoElement
export function matteStream(setup:()=>Promise<MatteSetup>,fallback:()=>Promise<ImageSegmenter>,sameFrame=false){
 let worker:Worker|undefined,local:ImageSegmenter|undefined,closed=false,ready=false,failed=false
 const overdue=maskDeadline()
 let loadingLocal=false
 let latest:Prediction|undefined,request:Sample|undefined,timeout:ReturnType<typeof setTimeout>|undefined
 function clear(){
  latest=undefined
  if(request)request.pose=[]
 }
 function stop(){
  clearTimeout(timeout);worker?.terminate();worker=undefined
  ready=false;request=undefined;clear()
 }
 function serial(){
  if(closed||failed)return
  failed=true;loadingLocal=true;stop()
  void fallback().then(m=>{if(closed)m.close();else local=m}).catch(()=>{}).finally(()=>{loadingLocal=false})
 }
 async function start(){
  if(sameFrame||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined')return serial()
  try{
   const options=await setup()
   if(closed)return
   worker=new MatteWorker()
   worker.onerror=e=>{e.preventDefault();serial()}
   worker.onmessageerror=serial
   worker.onmessage=({data})=>{
    if(closed||!worker)return
    clearTimeout(timeout)
    if(data.error){console.warn('matte fallback',data.error);serial();return}
    if(data.ready){ready=true;return}
    if(request?.pose.length)latest={...data,...request}
    request=undefined
   }
   timeout=setTimeout(serial,18000)
   worker.postMessage(options,[options.modelAssetBuffer.buffer])
  }catch{serial()}
 }
 void start()
 return {
  get mode(){return local?'同步':ready?'并行':failed&&!loadingLocal?'不可用':'加载中'},
  clear,
  close(){closed=true;stop();local?.close();local=undefined},
  read(input:Source,pose:Pose,time:number,current?:ImageData){
   if(closed)return
   if(local){
    try{
     const result=local.segmentForVideo(input,time)
     try{
      const m=result.categoryMask
      if(m)return {labels:m.getAsUint8Array().slice(),width:m.width,height:m.height,time,left:true,right:true}
     }finally{result.close()}
    }catch{local.close();local=undefined}
    return
   }
   // At most one bitmap in flight. No backlog, even if inference stalls.
   if(ready&&worker&&!request){
    if(latest&&overdue(time-latest.time)){serial();return}
    request={pose,time,reference:current}
    const pending=request
    timeout=setTimeout(serial,3500)
    void createImageBitmap(input).then(bitmap=>{
     if(!worker||request!==pending){bitmap.close();return}
     try{worker.postMessage({bitmap,time},[bitmap])}
     catch{bitmap.close();serial()}
    }).catch(serial)
   }
   return latest&&registerMask(latest,pose,time,current)
  }
 }
}
