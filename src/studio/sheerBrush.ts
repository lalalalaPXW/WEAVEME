export type BrushMode='去残底'|'保留绣线'|'恢复自动'
export type VeilStroke={mode:BrushMode,r:number,points:[number,number][]}

// The brush stores a signed mix, not source pixels. Negative restores
// original thread, positive forces the neutral ground, zero keeps detection.
export function paintVeil(mask:Int8Array,w:number,h:number,stroke:VeilStroke,i:number){
 const [x,y]=stroke.points[i],r=stroke.r
 const [u,v]=stroke.points[Math.max(0,i-1)]
 const dx=x-u,dy=y-v,denom=dx*dx+dy*dy||1
 const target=stroke.mode==='去残底'?100:stroke.mode==='保留绣线'?-100:0
 const left=Math.max(0,Math.floor(Math.min(u,x)-r)),top=Math.max(0,Math.floor(Math.min(v,y)-r))
 const right=Math.min(w,Math.ceil(Math.max(u,x)+r)),bottom=Math.min(h,Math.ceil(Math.max(v,y)+r))
 for(let j=top;j<bottom;j++)for(let k=left;k<right;k++){
  const f=Math.max(0,Math.min(1,((k-u)*dx+(j-v)*dy)/denom))
  const dist=Math.hypot(k-u-f*dx,j-v-f*dy)
  if(dist>=r)continue
  const a=Math.min(1,(1-dist/r)*4),idx=j*w+k
  mask[idx]=Math.round(mask[idx]*(1-a)+target*a)
 }
 return {left,top,right,bottom}
}
export function mixVeil(output:ImageData,src:ImageData,auto:ImageData,mask:Int8Array,alpha:number,box={left:0,top:0,right:src.width,bottom:src.height},ground=[229,228,222]){
 for(let y=box.top;y<box.bottom;y++)for(let x=box.left;x<box.right;x++){
  const i=y*src.width+x,k=4*i,m=mask[i]/100,t=Math.abs(m)
  if(!t||!src.data[k+3]){
   for(let c=0;c<4;c++)output.data[k+c]=auto.data[k+c]
   continue
  }
  for(let c=0;c<4;c++){
   const color=m<0?src.data[k+c]:c===3?src.data[k+c]*alpha:ground[c]
   output.data[k+c]=(1-t)*auto.data[k+c]+t*color
  }
 }
}
