// Adapted from bling-tryon digital-mirror/usePortraitStream.ts, MIT.
// Crop the composed output, never acquire a second device or upload frames.
export function portraitRect(w:number,h:number,offset=.5){
 const aspect=9/16
 const width=Math.max(1,Math.round(Math.min(w,h*aspect)))
 const height=Math.max(1,Math.round(Math.min(h,w/aspect)))
 return {x:Math.round((w-width)*offset),y:Math.round((h-height)/2),width,height}
}
export function portraitStream(src:HTMLCanvasElement,offset:number){
 const out=document.createElement('canvas')
 out.width=720;out.height=1280
 const ctx=out.getContext('2d')
 if(!ctx)throw Error('没有可用的录制画布')
 const render=()=>{
  if(!src.width||!src.height)return
  const {x,y,width,height}=portraitRect(src.width,src.height,offset)
  ctx.drawImage(src,x,y,width,height,0,0,out.width,out.height)
 }
 render()
 const stream=out.captureStream(20)
 const timer=setInterval(render,50)
 return {stream,stop:()=>clearInterval(timer)}
}
