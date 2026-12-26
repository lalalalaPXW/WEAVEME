import {fabricCanvas} from './BackFabric'
import {PoseLandmarker,ImageSegmenter} from '../../vendor/pose/vision_bundle.mjs'
import {model,vision} from './LiveTry'
import {isolate,boundary} from './photoShape'
import {estimateDepth} from './Depth'
import {fitScreenshot,renderer,garmentMesh,type Projection} from '../modules/surface'
import {cameraScene} from './CameraScene'
import {prepareStudio} from './MaterialFactory'
import {decode,dataURL} from './media'
import type {Project} from '../contracts'

export type Kind=NonNullable<Project['template']['photoFit']>
export type TryShot={photo:HTMLCanvasElement,garment?:Blob,kind:Kind}
export function surface(w=960,h=w){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 return canvas.getContext('2d',{willReadFrequently:true})!
}
export async function readImage(file:File){
 if(file.size>20*1024*1024)throw Error('图片请控制在 20 MB 以内')
 const image=await decode(dataURL(new Uint8Array(await file.arrayBuffer())))
 const scale=Math.min(1,1600/Math.max(image.width,image.height))
 const dst=surface(Math.round(image.width*scale),Math.round(image.height*scale))
 dst.drawImage(image,0,0,dst.canvas.width,dst.canvas.height)
 return dst.canvas
}
export async function garment(src:HTMLCanvasElement){
 const N=src.width
 const seg=await ImageSegmenter.createFromOptions(vision(),{baseOptions:await model('segment.tflite'),runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false})
 try{
  const result=seg.segment(src)
  try{
   const mask=result.categoryMask!,labels=mask.getAsUint8Array(),clothes=seg.getLabels().indexOf('clothes')
   const a=new Uint8ClampedArray(N*N)
   let count=0
   for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if(labels[Math.floor(y*mask.height/N)*mask.width+Math.floor(x*mask.width/N)]===clothes){a[y*N+x]=255;count++}
   }
   if(count<N*N*.024)throw Error()
   return a
  }finally{result.close()}
 }finally{seg.close()}
}
export async function cutProduct(image:HTMLCanvasElement,method:string,signal:AbortSignal,withDepth=true){
 const n=960,ctx=surface(),scale=n/Math.max(image.width,image.height)*.934
 const w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 ctx.drawImage(image,(n-w)>>1,(n-h)>>1,w,h)
 const area=ctx.getImageData(0,0,n,n),src=image.getContext('2d')!.getImageData(0,0,image.width,image.height)
 const mask=new Uint8ClampedArray(n*n)
 if(method==='穿搭照'){
  mask.set(await garment(ctx.canvas))
 }else{
  if(method==='商品图'){
   const matte=isolate(src,19)
   for(let i=0;i<matte.length;i++)src.data[4*i+3]=matte[i]
   const isolated=surface(image.width,image.height)
   isolated.putImageData(src,0,0)
   ctx.clearRect(0,0,n,n);ctx.drawImage(isolated.canvas,(n-w)>>1,(n-h)>>1,w,h)
  }
  const d=ctx.getImageData(0,0,n,n).data
  for(let i=0;i<mask.length;i++)mask[i]=d[4*i+3]
 }
 const ring=boundary(mask,n,n)
 for(let i=0;i<mask.length;i++)area.data[i*4+3]=Math.min(mask[i],area.data[i*4+3])
 ctx.putImageData(area,0,0)
 // Discard detached shop labels and UI outside the selected island.
 ctx.globalCompositeOperation='destination-in'
 ctx.beginPath();ring.forEach(([x,y])=>ctx.lineTo(x*n,y*n));ctx.closePath();ctx.fill()
 ctx.globalCompositeOperation='source-over'
 const x=ring.map(a=>a[0]),y=ring.map(a=>a[1])
 const left=Math.min(...x),top=Math.min(...y),width=Math.max(...x)-left,height=Math.max(...y)-top
 const size=.91/Math.max(width,height)
 const output=surface()
 output.drawImage(ctx.canvas,left*n,top*n,n*width,n*height,n*(1-size*width)/2,n*(1-size*height)/2,n*size*width,n*size*height)
 const points=ring.map(([u,v]):[number,number]=>[.5+(u-left-width/2)*size,.5+(v-top-height/2)*size])
 signal.throwIfAborted()
 const depth=withDepth?await estimateDepth(output.canvas,signal).catch(()=>undefined):undefined
 signal.throwIfAborted()
 return {image:output.canvas,thumb:output.canvas.toDataURL(),points,depth}
}
export async function detectPerson(photo:HTMLCanvasElement){
 const w=photo.width,h=photo.height
 const detector=await PoseLandmarker.createFromOptions(vision(),{baseOptions:await model('pose.task'),runningMode:'IMAGE',numPoses:1,minPoseDetectionConfidence:.38})
 const landmarks=(()=>{try{return detector.detect(photo).landmarks[0]}finally{detector.close()}})()
 if(!landmarks||landmarks[11].visibility<.32||landmarks[12].visibility<.32)throw Error('没看清双肩。请用单人正面照，露出肩和腰。')
 const mask=surface(w,h),clothes=surface(w,h)
 let segmented=false,body:HTMLCanvasElement|undefined
 try{
  const seg=await ImageSegmenter.createFromOptions(vision(),{baseOptions:await model('segment.tflite'),runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false})
  try{
   const result=seg.segment(photo)
   try{
    const labels=result.categoryMask!,values=labels.getAsUint8Array()
    const arms=surface(w,h)
    arms.lineCap='round';arms.lineWidth=Math.max(9,Math.abs(landmarks[11].x-landmarks[12].x)*w*.34)
    for(const i of [13,14]){
     arms.beginPath()
     for(const k of [i,i+2,i+4])arms.lineTo(landmarks[k].x*w,landmarks[k].y*h)
     arms.stroke()
    }
    const data=arms.getImageData(0,0,w,h),cloth=clothes.createImageData(w,h),silhouette=surface(w,h),pixels=silhouette.createImageData(w,h)
    let coverage=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const label=values[Math.floor(y*labels.height/h)*labels.width+Math.floor(x*labels.width/w)]
     const j=(x+y*w)*4+3
     data.data[j]=label===1||label===3||label===2&&data.data[j]?255:0
     cloth.data[j]=label===4||label===5?255:0
     if(cloth.data[j])coverage++
     if(label===2||cloth.data[j])pixels.data[j]=255
    }
    const span=Math.abs(landmarks[11].x-landmarks[12].x)*w
    if(coverage>.16*span*span){silhouette.putImageData(pixels,0,0);body=silhouette.canvas}
    mask.putImageData(data,0,0);clothes.putImageData(cloth,0,0);segmented=true
   }finally{result.close()}
  }finally{seg.close()}
 }catch(e){console.warn(e)}
 const light=surface(32,24);light.drawImage(photo,0,0,32,24)
 return {photo,body,url:photo.toDataURL(),mask:mask.canvas,clothes:clothes.canvas,landmarks,segmented,light:light.getImageData(0,0,32,24)}
}
export type Product=Awaited<ReturnType<typeof cutProduct>>
export type Person=Awaited<ReturnType<typeof detectPerson>>
export type Adjust={width:number,length:number,x:number,y:number}
export async function fitImage(p:Project,item:Product,who:Person,kind:Kind,rear?:HTMLCanvasElement,fillBack=true){
 await prepareStudio()
 const {photo,landmarks,mask,light}=who,w=photo.width,h=photo.height
 const project={...p,parts:[],template:{...p.template,assembly:undefined,panelRoles:undefined,traced:true,sections:[item.points],photoDepth:item.depth,photoFit:kind}}
 const front=item.image.getContext('2d')!.getImageData(0,0,960,960),back=surface()
 if(rear)back.drawImage(rear,0,0)
 else if(fillBack)back.drawImage(fabricCanvas(item.image),0,0)
 else{back.scale(-1,1);back.drawImage(item.image,-960,0)}
 const images=[front,back.getImageData(0,0,960,960)]
 let scene:ReturnType<typeof cameraScene>|undefined
 try{scene=cameraScene(project,images,w,h)}catch(e){console.warn(e)}
 const layer=surface(w,h),cpu=surface(w,h)
 const samples=garmentMesh(project).points
 // Keep the fitted volume centered in the frame, independent of the person's
 // camera position. The unseen surface uses reflected UVs, not a second photo.
 function orbit(projection:Projection,degrees:number):Projection{
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  const point={x:0,y:0,z:0},lo={x:Infinity,y:Infinity,z:Infinity},hi={x:-Infinity,y:-Infinity,z:-Infinity}
  for(const v of samples){
   projection(v,point)
   for(const k of ['x','y','z'] as const){lo[k]=Math.min(lo[k],point[k]);hi[k]=Math.max(hi[k],point[k])}
  }
  const zoom=.89*Math.min(w/Math.hypot(hi.x-lo.x,hi.z-lo.z),h/(hi.y-lo.y))
  return (v,out)=>{
   projection(v,out)
   const x=out.x-(hi.x+lo.x)/2,z=out.z-(hi.z+lo.z)/2
   out.x=w/2+zoom*(c*x+s*z)
   out.z=zoom*(c*z-s*x)
   out.y=h/2+zoom*(out.y-(hi.y+lo.y)/2)
  }
 }
 let draw:ReturnType<typeof renderer>|undefined
 return {dispose:()=>scene?.dispose(),render(target:HTMLCanvasElement,adj:Adjust,angle?:number){
  const projection=fitScreenshot(landmarks,w,h,project.template,adj.width/100,adj.length/100)
  if(!projection)throw Error('无法对齐。下装需要清晰的髋部和双腿。')
  const orbiting=angle!==undefined
  const projectFit=orbiting?orbit(projection,angle):projection
  const x=orbiting?0:adj.x*w/100,y=orbiting?0:adj.y*h/100
  layer.clearRect(0,0,w,h)
  if(scene)try{layer.drawImage(scene.draw(projectFit,landmarks,0,light,0,1,0,orbiting),x,y)}catch{scene.dispose();scene=undefined}
  if(!scene){
   draw??=renderer(cpu.canvas,project,images)
   draw(0,0,1,projectFit)
   layer.drawImage(cpu.canvas,x,y)
  }
  if(!orbiting){layer.save();layer.globalCompositeOperation='destination-out';layer.filter='blur(1.6px)';layer.drawImage(mask,0,0);layer.restore()}
  target.width=w;target.height=h
  const ctx=target.getContext('2d')!
  if(orbiting){ctx.fillStyle="#f5f2ed";ctx.fillRect(0,0,w,h)}else ctx.drawImage(photo,0,0)
  ctx.shadowColor='#21150f47';ctx.shadowOffsetY=w*.005;ctx.shadowBlur=w*.008
  ctx.drawImage(layer.canvas,0,0)
  return {layer:layer.canvas,physical:!!scene}
 }}
}

// Correspondence along horizontal scanlines preserves back logos in camera
// orientation. Fill gaps from the mirrored front where no rear sample exists.
export function registerBack(front:Pick<Product,"image">,back:Pick<Product,"image">){
 const n=front.image.width
 const pixels=(item:Pick<Product,"image">)=>item.image.getContext('2d')!.getImageData(0,0,n,n).data
 const a=pixels(front),b=pixels(back),ctx=surface(n),out=ctx.createImageData(n,n)
 function ranges(data:Uint8ClampedArray){
  const rows:number[][]=[]
  let top=n,bottom=0
  for(let y=0;y<n;y++){
   let l=n,r=-1
   for(let x=0;x<n;x++)if(data[4*(y*n+x)+3]>64){l=Math.min(l,x);r=x}
   if(r>=l){top=Math.min(top,y);bottom=y}
   rows.push([l,r])
  }
  return {rows,top,bottom}
 }
 const f=ranges(a),g=ranges(b)
 for(let y=f.top;y<=f.bottom;y++){
  const [l,r]=f.rows[y]
  const row=g.top+Math.round((y-f.top)*(g.bottom-g.top)/Math.max(1,f.bottom-f.top))
  const [start,end]=g.rows[row]
  for(let x=l;x<=r;x++){
   const u=start+Math.round((r-x)*(end-start)/Math.max(1,r-l))
   const i=(y*n+x)*4,k=(y*n+n-1-x)*4,j=(row*n+u)*4
   const known=start<=end&&b[j+3]>80
   for(let c=0;c<3;c++)out.data[k+c]=known?b[j+c]:a[i+c]
   out.data[k+3]=a[i+3]
  }
 }
 ctx.putImageData(out,0,0)
 return ctx.canvas
}
