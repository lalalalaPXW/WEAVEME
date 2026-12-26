// A local colour selection must not cross holes or protected embroidery.
// Rebuild it from the seed on undo instead of keeping an image per action.
export type VeilFill={seed:number,tolerance:number}
export function fillGround(mask:Int8Array,src:ImageData,{seed,tolerance}:VeilFill){
 const {width:w,height:h,data}=src,n=w*h
 if(seed<0||seed>=n||data[seed*4+3]<25||mask[seed]<0)return 0
 const visited=new Uint8Array(n),q=new Uint32Array(n)
 const [r,g,b]=data.subarray(4*seed,4*seed+3)
 let head=0,tail=0
 function visit(i:number){
  if(visited[i])return
  visited[i]=1
  const j=i*4
  if(data[j+3]<25||mask[i]<0)return
  const d2=((data[j]-r)**2+2*(data[j+1]-g)**2+(data[j+2]-b)**2)/4
  if(d2>tolerance*tolerance)return
  const strength=Math.min(1,4*(1-Math.sqrt(d2)/tolerance))
  mask[i]=Math.max(mask[i],Math.round(strength*100))
  q[tail++]=i
 }
 visit(seed)
 while(head<tail){
  const i=q[head++]
  if(i%w)visit(i-1)
  if(i%w<w-1)visit(i+1)
  if(i>=w)visit(i-w)
  if(i+w<n)visit(i+w)
 }
 return tail
}
