import type {XY} from './photoShape'

// Screen coordinates in the unit square. The displacement derivative stays below 1.
export type Pull=[number,number,number,number,number]
export function stroke(x:number,y:number,dx:number,dy:number,r:number):Pull{
 const k=Math.min(1,r*.48/(Math.hypot(dx,dy)||1))
 return [x,y,dx*k,dy*k,r]
}
export function weight(x:number,y:number,p:Pull){
 const d=((x-p[0])**2+(y-p[1])**2)/(p[4]*p[4])
 return d>=1?0:(1-d)**2
}
export function shifted(x:number,y:number,p:Pull):XY{
 const k=weight(x,y,p)
 return [x+p[2]*k,y+p[3]*k]
}

// Invert the whole stack before sampling. Never sample a previously resampled surface.
export function inverse(x:number,y:number,stack:Pull[]):XY{
 for(let i=stack.length-1;i>=0;i--){
  const p=stack[i]
  let k=weight(x,y,p)
  if(k===0)continue
  let lo=0,hi=1
  for(let j=0;j<13;j++){
   if(k<weight(x-p[2]*k,y-p[3]*k,p))lo=k
   else hi=k
   k=(lo+hi)*.5
  }
  x-=p[2]*k;y-=p[3]*k
 }
 return [x,y]
}
export function warp(input:HTMLCanvasElement,stack:Pull[]){
 const n=input.width,c=document.createElement('canvas')
 c.width=c.height=n
 const src=input.getContext('2d')!.getImageData(0,0,n,n)
 const ctx=c.getContext('2d')!,out=ctx.createImageData(n,n)
 out.data.set(src.data)
 // Outside the union of the brush disks every inverse is the identity.
 const bounds=(d:0|1)=>{
  const low=Math.min(...stack.map(p=>p[d]-p[4])),high=Math.max(...stack.map(p=>p[d]+p[4]))
  return [Math.max(0,Math.floor(low*n)),Math.min(n,Math.ceil(high*n))]
 }
 const [left,right]=bounds(0),[top,bottom]=bounds(1)
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
  const u=(x+.5)/n,v=(y+.5)/n
  const [a,b]=inverse(u,v,stack)
  if(a===u&&b===v)continue
  const sx=a*n-.5,sy=b*n-.5,i=Math.floor(sx),j=Math.floor(sy),k=(y*n+x)*4
  let alpha=0,r=0,g=0,blue=0
  for(let row=j;row<=j+1;row++)for(let col=i;col<=i+1;col++){
   if(row<0||col<0||row>=n||col>=n)continue
   const q=(row*n+col)*4,w=src.data[q+3]*(1-Math.abs(sx-col))*(1-Math.abs(sy-row))
   alpha+=w;r+=src.data[q]*w;g+=src.data[q+1]*w;blue+=src.data[q+2]*w
  }
  out.data[k+3]=alpha
  out.data[k]=r/(alpha||1);out.data[k+1]=g/(alpha||1);out.data[k+2]=blue/(alpha||1)
 }
 ctx.putImageData(out,0,0)
 return c
}
