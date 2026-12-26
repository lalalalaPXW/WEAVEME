import type {Project} from '../contracts'
import {dyeGroups} from './dyeGroups'
import {inverse,stroke,warp} from './reshape'
import type {XY} from './photoShape'

type Stored=NonNullable<Project['assets'][number]['photoLayers']>[number]
type Placement=Omit<Stored,'image'>
export type Layer=Placement & {img:HTMLCanvasElement}

// x,y retain the original unrotated image origin, including transparent margins.
export function layerMatrix(l:Placement,[cx,cy]:XY):[number,number,number,number,number,number]{
 const angle=(l.angle??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),w=l.mirror?-l.w:l.w
 const a=c*w,b=s*w,d=c*l.h,e=-s*l.h
 return [a,b,e,d,l.x+(l.w-a)*cx-e*cy,l.y+(l.h-d)*cy-b*cx]
}
export function resizeLayer<T extends Placement>(l:T,[cx,cy]:XY,w:number,h:number):T{
 return {...l,w,h,x:l.x+(l.w-w)*cx,y:l.y+(l.h-h)*cy}
}

// Each edit creates a new source canvas. Cached bounds and masks belong to that source.
const info=new WeakMap<HTMLCanvasElement,{pivot:XY,pixels:ImageData,tintKey?:string,dyed?:HTMLCanvasElement}>()
function source(img:HTMLCanvasElement){
 const cached=info.get(img)
 if(cached)return cached
 const {width:w,height:h}=img,pixels=img.getContext('2d')!.getImageData(0,0,w,h)
 let left=w,right=-1,top=h,bottom=-1
 for(let i=0;i<w*h;i++)if(pixels.data[i*4+3]>=32){
  const x=i%w,y=Math.floor(i/w)
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 const pivot:XY=[(left+right+1)/2,(top+bottom+1)/2]
 info.set(img,{pivot,pixels})
 return info.get(img)!
}
export const pivotOf=(l:Layer)=>source(l.img).pivot
type Cuff=NonNullable<Placement['cuff']>
export function sweep(c:Cuff,y:number){
 const span=c.end-c.joint
 const t=Math.max(0,Math.min(1,(y-c.joint)/span))
 return span*c.swing*.01*t*t*(2-t)
}
function unplace(l:Placement,pivot:XY,[x,y]:XY):XY{
 const [a,b,c,d,e,f]=layerMatrix(l,pivot),det=a*d-b*c
 const u=((x-e)*d-(y-f)*c)/det,v=((y-f)*a-(x-e)*b)/det
 if(!l.cuff||v<=l.cuff.joint)return [u,v]
 const row=l.cuff.joint+(v-l.cuff.joint)*100/l.cuff.length
 return [u-sweep(l.cuff,row),row]
}

export function toLocal(l:Placement,pivot:XY,point:XY):XY{
 const [x,y]=unplace(l,pivot,point)
 if(!l.shaping?.length)return [x,y]
 const [a,b]=inverse(x/960,y/960,l.shaping)
 return [a*960,b*960]
}

// Stop a local brush before the nearest neighbouring piece. Sample in
// unbent coordinates so the stored radius is stable after a cuff adjustment.
export function safeRadius(l:Placement,pivot:XY,start:XY,radius:number,others:Uint8ClampedArray){
 const [cx,cy]=unplace(l,pivot,start)
 const [a,b,c,d,e,f]=layerMatrix(l,pivot)
 const extent=radius*960
 let limit=extent*extent
 for(let y=Math.max(0,Math.floor(cy-extent));y<=Math.min(959,cy+extent);y++){
  const bend=l.cuff?sweep(l.cuff,y):0
  const v=l.cuff&&y>l.cuff.joint?l.cuff.joint+(y-l.cuff.joint)*l.cuff.length/100:y
  for(let x=Math.max(0,Math.floor(cx-extent));x<=Math.min(959,cx+extent);x++){
   const distance=(x-cx)**2+(y-cy)**2
   if(distance>limit)continue
   const u=x+bend
   const i=Math.floor(a*u+c*v+e),j=Math.floor(b*u+d*v+f)
   if(i>=0&&i<960&&j>=0&&j<960&&others[j*960+i]>32)limit=distance
  }
 }
 return limit<extent*extent?Math.max(0,(Math.sqrt(limit)-3)/960):radius
}

// Store a local stroke after the preceding strokes but before the cuff and
// outer transform. Later edits still pick pixels from the original source.
export function shapeLayer(l:Placement,pivot:XY,start:XY,end:XY,radius:number){
 const pulls=l.shaping??[]
 if(radius<.005)throw Error('太靠近重叠区域，请换个起点或取消保护拼接边。')
 if(pulls.length>=24)throw Error('本片已有 24 笔局部塑形，请先移除一笔。')
 const [x,y]=unplace(l,pivot,start),[u,v]=unplace(l,pivot,end)
 if(x<0||y<0||x>=960||y>=960)throw Error('请从分片画布内开始塑形。')
 return [...pulls,stroke(x/960,y/960,(u-x)/960,(v-y)/960,radius)]
}

// Points are stored on the unbent source. Invert both endpoints of a
// drag so that a mirrored, rotated or extended sleeve keeps its own axes.
export function shiftStitch(l:Placement,pivot:XY,index:number,from:XY,to:XY){
 const [a,b]=toLocal(l,pivot,from),[u,v]=toLocal(l,pivot,to)
 return l.stitches?.map((s,i)=>i!==index?s:{...s,points:s.points.map(([x,y]):XY=>[x+u-a,y+v-b])})
}

// Cropping or painting changes the pivot. Keep the same image-to-canvas mapping.
export function replacePivot<T extends Placement>(l:T,oldPivot:XY,newPivot:XY):T{
 const old=layerMatrix(l,oldPivot),next=layerMatrix(l,newPivot)
 return {...l,x:l.x+old[4]-next[4],y:l.y+old[5]-next[5]}
}
export function hitLayer(l:Layer,point:XY){
 const [x,y]=toLocal(l,pivotOf(l),point)
 const u=Math.floor(x),v=Math.floor(y)
 const {width:w,height:h}=l.img
 return u>=0&&v>=0&&u<w&&v<h&&source(l.img).pixels.data[4*(v*w+u)+3]>=32
}

function tinted(l:Layer){
 const ramp=l.gradient
 const groups=l.dyes?.length&&!l.tint&&!ramp?l.dyes:undefined
 if(!l.tint&&!ramp&&!groups)return l.img
 const key=groups?JSON.stringify(groups):ramp?JSON.stringify(ramp):l.tint
 const entry=source(l.img)
 if(entry.tintKey===key&&entry.dyed)return entry.dyed
 const {pixels}=entry,layer=document.createElement('canvas')
 layer.width=pixels.width;layer.height=pixels.height
 const ctx=layer.getContext('2d')!,frame=ctx.createImageData(layer.width,layer.height)
 if(groups){
  dyeGroups(pixels.data,frame.data,groups)
  ctx.putImageData(frame,0,0)
  entry.tintKey=key;entry.dyed=layer
  return layer
 }
 const parse=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
 const rgb=parse(ramp?.from??l.tint!),end=ramp?parse(ramp.to):rgb
 const angle=(ramp?.angle??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 const project=(i:number)=>c*(i%pixels.width)+s*Math.floor(i/pixels.width)
 let lo=Infinity,hi=-Infinity
 const src=pixels.data,out=frame.data
 let sum=0,count=0
 for(let i=0;i<src.length;i+=4){
  sum+=(src[i]+src[i+1]*2+src[i+2])*.25*src[i+3]
  count+=src[i+3]
  if(ramp&&src[i+3]>=32){const t=project(i/4);lo=Math.min(lo,t);hi=Math.max(hi,t)}
 }
 const mid=sum/(count||1)
 for(let i=0;i<src.length;i+=4){
  if(!src[i+3])continue
  const y=(src[i]+2*src[i+1]+src[i+2])*.25
  const t=ramp&&hi>lo?Math.min(1,Math.max(0,(project(i/4)-lo)/(hi-lo))):0
  for(let k=0;k<3;k++){
   const base=rgb[k]+(end[k]-rgb[k])*t
   out[i+k]=y<mid?base*(y+12)/(mid+12):base+(255-base)*(y-mid)/(275-mid)
  }
  out[i+3]=src[i+3]
 }
 ctx.putImageData(frame,0,0)
 entry.tintKey=key;entry.dyed=layer
 return layer
}
const sewn=new WeakMap<Layer,HTMLCanvasElement>()
function artwork(l:Layer){
 if(!l.stitches?.length)return tinted(l)
 const cached=sewn.get(l)
 if(cached)return cached
 const c=document.createElement('canvas')
 c.width=l.img.width;c.height=l.img.height
 const ctx=c.getContext('2d')!
 ctx.drawImage(tinted(l),0,0)
 ctx.globalCompositeOperation='source-atop'
 ctx.lineCap=ctx.lineJoin='round'
 for(const {points,color,weight} of l.stitches){
  ctx.beginPath();points.forEach(([x,y])=>ctx.lineTo(x,y))
  ctx.setLineDash([]);ctx.lineWidth=weight+2;ctx.strokeStyle='#26140666';ctx.stroke()
  ctx.setLineDash([weight*3,weight*2]);ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke()
 }
 sewn.set(l,c)
 return c
}
const warped=new WeakMap<Layer,HTMLCanvasElement>()
function surface(l:Layer){
 if(!l.shaping?.length)return artwork(l)
 const cached=warped.get(l)
 if(cached)return cached
 const result=warp(artwork(l),l.shaping)
 warped.set(l,result)
 return result
}
const shaped=new WeakMap<Layer,HTMLCanvasElement>()
// Sample each row from the original artwork, including the local stitches.
// Pad the result before the outer affine transform to retain off-canvas pixels.
function bent(l:Layer,cuff:Cuff){
 const cached=shaped.get(l)
 if(cached)return cached
 const src=surface(l),out=document.createElement('canvas')
 const pad=Math.ceil((cuff.end-cuff.joint)*Math.abs(cuff.swing)*.01)
 const scale=cuff.length/100
 out.width=src.width+pad*2;out.height=Math.ceil(cuff.joint+(src.height-cuff.joint)*scale)
 const g=out.getContext('2d')!
 g.drawImage(src,0,0,src.width,cuff.joint,pad,0,src.width,cuff.joint)
 for(let y=cuff.joint;y<out.height;y++){
  const row=cuff.joint+(y+.5-cuff.joint)/scale
  g.drawImage(src,0,row-.5,src.width,1,pad+sweep(cuff,row),y,src.width,1)
 }
 shaped.set(l,out)
 return out
}
export function drawLayer(ctx:CanvasRenderingContext2D,l:Layer){
 ctx.save()
 ctx.transform(...layerMatrix(l,pivotOf(l)))
 const img=l.cuff&&(l.cuff.swing||l.cuff.length!==100)?bent(l,l.cuff):surface(l)
 ctx.drawImage(img,(l.img.width-img.width)/2,0)
 ctx.restore()
}
