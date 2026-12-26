// Shared 3:4 frame. The odd extra padding pixel goes to the left/top as
// in FitDiT. Keep the exact inner rectangle for lossless coordinate reversal.
export function fitFrame(w:number,h:number){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>30000000)throw Error('试穿画幅无效')
 const ratio=Math.min(768/w,1024/h)
 const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio))
 const x=Math.ceil((768-width)/2),y=Math.ceil((1024-height)/2)
 return {x,y,width,height}
}
export function fitCanvas(src:HTMLCanvasElement,mask=false){
 const c=document.createElement('canvas');c.width=768;c.height=1024
 const ctx=c.getContext('2d')!,{x,y,width,height}=fitFrame(src.width,src.height)
 ctx.fillStyle=mask?'black':'white';ctx.fillRect(0,0,768,1024)
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(src,x,y,width,height)
 return c
}
export function maskCanvas(mask:HTMLCanvasElement,binary:boolean){
 const c=fitCanvas(mask,true),g=c.getContext('2d')!,frame=g.getImageData(0,0,768,1024)
 const a=frame.data
 for(let j=0;j<a.length;j+=4){
  const value=a[j]
  if(!binary)a[j+3]=value
  a[j]=a[j+1]=a[j+2]=binary&&value>0?255:0
 }
 g.putImageData(frame,0,0)
 return c
}
