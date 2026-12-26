import {ImageSegmenter} from '../../vendor/pose/vision_bundle.mjs'
import {vision,model} from './LiveTry'
import type {Part} from '../modules/garments'
import {uid} from '../modules/garments'

type XY=[number,number]
export async function findCloth(image:HTMLImageElement):Promise<XY[]>{
 const seg=await ImageSegmenter.createFromOptions(vision(),{baseOptions:await model('segment.tflite'),runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false})
 try{
  const thumb=document.createElement('canvas')
  const w=thumb.width=360,h=thumb.height=Math.max(16,Math.min(640,Math.round(360*image.height/image.width)))
  thumb.getContext('2d')!.drawImage(image,0,0,w,h)
  const result=seg.segment(thumb)
  try{
   const mask=result.categoryMask!,data=mask.getAsUint8Array(),cols=mask.width,rows=mask.height
   const label=seg.getLabels().indexOf('clothes')
   const dp=new Uint16Array(cols*rows)
   let best=0,bx=0,by=0
   for(let y=1;y<rows;y++)for(let x=1;x<cols;x++){
    const i=y*cols+x
    if(data[i]!==label)continue
    dp[i]=1+Math.min(dp[i-1],dp[i-cols],dp[i-cols-1])
    if(dp[i]>best){best=dp[i];bx=x;by=y}
   }
   if(best<Math.min(rows,cols)*.08)throw Error('未找到连续衣料区域，请手动取样。')
   const l=(bx-best*.9)/cols,r=(bx-best*.1)/cols,t=(by-best*.9)/rows,b=(by-best*.1)/rows
   return [[l,t],[r,t],[r,b],[l,b]]
  }finally{result.close()}
 }finally{seg.close()}
}

// Sample the outer silhouette of a single isolated subject in polar order.
export function tracePiece(canvas:HTMLCanvasElement):NonNullable<Part['pieces']>[number]{
 const w=canvas.width,h=canvas.height,d=canvas.getContext('2d')!.getImageData(0,0,w,h).data
 let n=0,cx=0,cy=0,r=0,g=0,b=0,l=w,t=h,right=0,bottom=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4
  if(d[i+3]<140)continue
  n++;cx+=x;cy+=y;r+=d[i];g+=d[i+1];b+=d[i+2]
  l=Math.min(l,x);t=Math.min(t,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
 }
 if(n<64||n>w*h*.98)throw Error('请先取背景或擦除背景，只保留一个主体。')
 cx/=n;cy/=n
 const size=Math.max(right-l,bottom-t),points:XY[]=[]
 for(let j=0;j<72;j++){
  const a=2*Math.PI*j/72
  for(let radius=size;radius>0;radius-=Math.max(1,size/600)){
   const x=Math.round(cx+radius*Math.cos(a)),y=Math.round(cy+radius*Math.sin(a))
   if(x<0||x>=w||y<0||y>=h||d[4*(y*w+x)+3]<140)continue
   points.push([(x-(l+right)/2)*82/size,(y-(t+bottom)/2)*82/size]);break
  }
 }
 if(points.length<30)throw Error('主体轮廓不完整，请调整蒙版。')
 return {id:uid(),points,material:'金属',profile:'圆弧',gloss:78,shadow:42,color:'#'+[r,g,b].map(x=>Math.round(x/n).toString(16).padStart(2,'0')).join('')}
}
