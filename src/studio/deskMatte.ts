// Fixed viewpoint. Estimate the auto-exposure change from the outer border,
// so that a small lighting shift does not turn the whole desk into foreground.
export function deskMatte(frame:ImageData,desk:ImageData,tolerance:number){
 const {width:w,height:h,data:a}=frame,b=desk.data
 if(w!==desk.width||h!==desk.height)throw Error('取景范围已变，请重新采集空背景。')
 const samples:number[][]=[[],[],[]]
 for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
  if(y>=h*.06&&y<h*.94&&x>=w*.06&&x<w*.94)continue
  const i=(y*w+x)*4
  for(let k=0;k<3;k++)samples[k].push(a[i+k]-b[i+k])
 }
 const [r,g,blue]=samples.map(row=>Math.max(-40,Math.min(40,row.sort((m,n)=>m-n)[row.length>>1])))
 const mask=new Uint8ClampedArray(w*h)
 const edge=Math.max(6,tolerance*.42)
 for(let j=0,i=0;j<mask.length;j++,i+=4){
  const d=Math.sqrt((a[i]-b[i]-r)**2+(a[i+1]-b[i+1]-g)**2+(a[i+2]-b[i+2]-blue)**2)
  const t=Math.max(0,Math.min(1,(d-tolerance)/edge))
  mask[j]=a[i+3]*t*t*(3-2*t)
 }
 // Remove isolated sensor speckles without closing a chain's holes.
 for(let y=1;y<h-1;y++)for(let i=y*w+1;i<y*w+w-1;i++){
  if(mask[i]&&!mask[i-1]&&!mask[i+1]&&!mask[i-w]&&!mask[i+w]&&
    !mask[i-w-1]&&!mask[i-w+1]&&!mask[i+w-1]&&!mask[i+w+1])mask[i]=0
 }
 return mask
}
