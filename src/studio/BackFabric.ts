// A local appearance estimate, not a measurement of the hidden surface.
// Keep the mirrored alpha boundary and side folds. In the central band where
// front fastenings usually occur, blend two neighbouring fabric strips.
export function fabricBack(src:Uint8ClampedArray,w:number,h:number){
 const dst=new Uint8ClampedArray(src.length)
 let left=w,right=0
 for(let k=0;k<w*h;k++)if(src[4*k+3]>100){
  left=Math.min(left,k%w);right=Math.max(right,k%w)
 }
 const center=(left+right)/2,band=(right-left)*.106
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const at=(x:number)=>(w*y+x)*4
  const i=at(x),j=at(w-1-x)
  for(let c=0;c<4;c++)dst[j+c]=src[i+c]
  if(!src[i+3]||Math.abs(x-center)>=band)continue
  const t=(x-center+band)/(2*band),ease=t*t*(3-2*t)
  const a=at(Math.round(center-band*(1+.27*t)))
  const b=at(Math.round(center+band*(1+.27*(1-t))))
  if(src[a+3]<180||src[b+3]<180)continue
  const cloth=at(Math.round(center+(Math.sin(5.3*t+y*.013)>.1?1:-1)*band*(1.04+.54*t)))
  for(let c=0;c<3;c++){
   const grain=src[cloth+3]>180?src[cloth+c]-(src[cloth+c-4]+src[cloth+c+4])/2:0
   dst[j+c]=src[a+c]*(1-ease)+src[b+c]*ease+Math.max(-6,Math.min(6,grain))*4*ease*(1-ease)
  }
 }
 return dst
}
export function fabricCanvas(image:HTMLCanvasElement){
 const {width:w,height:h}=image,canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const data=image.getContext('2d')!.getImageData(0,0,w,h)
 data.data.set(fabricBack(data.data,w,h))
 canvas.getContext('2d')!.putImageData(data,0,0)
 return canvas
}
