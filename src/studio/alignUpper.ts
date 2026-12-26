import {photoShoulders} from '../modules/surface'

type Pose=Parameters<typeof photoShoulders>[0]
type Segmentation={width:number,height:number,labels:Uint8Array}
export type Placement={x:number,y:number,ease:number}

// Fit a single front-facing view, keeping the camera frame and pose unchanged.
// Use area overlap rather than the bounding box: ties, stray cuffs and missing
// rows must not pull the entire garment to one side. Never synthesize pixels.
export function alignUpper(mask:Segmentation,rgba:Uint8ClampedArray,pose:Pose,current:Placement){
 const {width:w,height:h,labels}=mask
 const frame=photoShoulders(pose,w,h)
 if(!frame||rgba.length!==w*h*4||labels.length!==w*h)return
 const {sx,sy,width:span,dx,dz}=frame
 if(dx<.12*w||Math.abs(dz)>.55*dx||Math.min(pose[11].visibility,pose[12].visibility)<.55)return
 const left=Math.max(0,Math.round(sx-.91*span)),right=Math.min(w,Math.round(sx+.91*span))
 const top=Math.max(0,Math.round(sy-.37*span)),bottom=Math.min(h,Math.round(sy+.92*span))
 if(left>sx-.52*span||right<sx+.52*span||bottom<sy+.36*span)return
 // Per-row integrals allow testing a candidate by its horizontal runs.
 const sums=new Int32Array(h*(w+1))
 let target=0,first=0,second=0
 for(let y=top;y<bottom;y++){
  const start=y*(w+1)
  for(let x=left;x<right;x++){
   const category=labels[y*w+x]
   if(category===4){
    target++
    if(y>=sy&&y<sy+.46*span){
     if(x<sx)first++;else second++
    }
   }
   // Penalize background spill and strongly protect face and hair.
   sums[start+x+1]=sums[start+x]+(category===4?10:category===1||category===3?-28:category===2?-4:-5)
  }
 }
 if(target<span*span*.25||Math.min(first,second)<span*span*.055)return
 const runs:number[]=[]
 const step=Math.max(1,Math.floor(span/64))
 const center=sx+current.x*span
 let occupied=0
 for(let y=Math.max(0,Math.floor(top-.22*span));y<Math.min(h,bottom+.22*span);y+=step){
  for(let x=0;x<w;){
   if(rgba[(y*w+x)*4+3]<128){x++;continue}
   const a=x
   while(x<w&&rgba[(y*w+x)*4+3]>=128)x++
   if(x-a<2)continue
   runs.push(y,a-center,x-center)
   occupied+=x-a
  }
 }
 if(occupied*step<span*span*.18)return
 function score({x,y,ease}:Placement){
  const move=Math.round((y-current.y)*span),scale=ease/current.ease,cx=sx+x*span
  let total=0
  for(let i=0;i<runs.length;i+=3){
   const row=runs[i]+move
   if(row<top||row>=bottom)continue
   const a=Math.max(left,Math.round(cx+runs[i+1]*scale))
   const b=Math.min(right,Math.round(cx+runs[i+2]*scale))
   if(a>=b)continue
   const offset=row*(w+1)
   total+=sums[offset+b]-sums[offset+a]
  }
  const change=Math.hypot(x-current.x,y-current.y)
  return total*step/(10*target)-.13*change-.085*Math.abs(scale-1)
 }
 const initial=score(current)
 let best=initial,placement=current
 function search(base:Placement,range:number,stride:number,delta:number){
  for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++)for(let k=-range;k<=range;k++){
   const x=Math.round(base.x*100+i*stride)/100,y=Math.round(base.y*100+j*stride)/100
   const ease=base.ease+k*delta
   if(Math.abs(x)>.35||Math.abs(y)>.35||Math.abs(x-current.x)>.2||Math.abs(y-current.y)>.2||
    ease<75||ease>140||Math.abs(ease-current.ease)>32)continue
   const candidate={x,y,ease},value=score(candidate)
   if(value>best){best=value;placement=candidate}
  }
 }
 search(current,5,4,6)
 search(placement,3,1,1)
 if(best<.28)return
 return best-initial>.012?placement:current
}
